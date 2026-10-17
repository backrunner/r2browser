use crate::storage::{MultipartUploadInfo, TaskData, TaskStats, TaskStatus, TaskStore, TaskType};
use crate::transfer_control::is_task_running;
use crate::transfer_control::{request_task_cancel, request_task_pause};
use crate::types::StorageError;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{State, Window};
use tracing::{debug, info};

/// Shared task store state
pub struct TaskStoreState(
    pub Mutex<TaskStore>,
    pub Mutex<HashMap<String, String>>,
    pub Mutex<bool>,
);

pub struct TransferRequest<'a> {
    pub session_id: &'a str,
    pub key: &'a str,
    pub local_path: &'a str,
    pub download: bool,
}

fn validate_transfer_request(task: &TaskData, request: &TransferRequest<'_>) -> Result<(), String> {
    let (local_path, remote_key, download) = match &task.task_type {
        TaskType::Upload {
            local_path,
            remote_key,
            ..
        } => (local_path, remote_key, false),
        TaskType::Download {
            local_path,
            remote_key,
        } => (local_path, remote_key, true),
    };
    if task.session_id != request.session_id
        || remote_key != request.key
        || local_path != request.local_path
        || download != request.download
    {
        return Err("Transfer parameters do not match the saved task.".into());
    }
    if !matches!(task.status, TaskStatus::Pending | TaskStatus::InProgress) {
        return Err("Task is not ready to transfer. Resume it first.".into());
    }
    Ok(())
}

impl TaskStoreState {
    pub fn require_owner(&self, task_id: &str, window: &str) -> Result<(), String> {
        self.claim_task(task_id, window).map(|_| ())
    }

    pub fn claim_task(&self, task_id: &str, window: &str) -> Result<bool, String> {
        let mut owners = self.1.lock().unwrap_or_else(|e| e.into_inner());
        claim_task_owner(&mut owners, task_id, window)
    }

    pub fn has_active_tasks(&self) -> bool {
        let windows: Vec<_> = self
            .1
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .values()
            .cloned()
            .collect();
        windows
            .iter()
            .any(|window| self.window_has_active_tasks(window))
    }

    pub fn window_has_active_tasks(&self, window: &str) -> bool {
        let ids: Vec<_> = self
            .1
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .iter()
            .filter(|(_, owner)| owner.as_str() == window)
            .map(|(id, _)| id.clone())
            .collect();
        let store = self.0.lock().unwrap_or_else(|e| e.into_inner());
        ids.iter().any(|id| {
            is_task_running(id)
                || match store.get_task(id) {
                    Ok(task) => matches!(task.status, TaskStatus::Pending | TaskStatus::InProgress),
                    Err(StorageError::ObjectNotFound(_)) => false,
                    // Preserve close/update protection when owned work is unreadable.
                    Err(_) => true,
                }
        })
    }

    pub fn begin_transfer(
        &self,
        task_id: &str,
        window: &str,
        request: TransferRequest<'_>,
    ) -> Result<crate::transfer_control::TaskTransferGuard, String> {
        let installation = self.2.lock().unwrap_or_else(|e| e.into_inner());
        if *installation {
            return Err("An application update is being installed.".into());
        }
        let store = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let task = store.get_task(task_id).map_err(|e| e.to_string())?;
        validate_transfer_request(&task, &request)?;
        self.require_owner(task_id, window)?;
        crate::transfer_control::TaskTransferGuard::begin(
            task_id,
            request.download.then_some(request.local_path),
        )
    }

    pub fn release_window(&self, window: &str) {
        self.1
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .retain(|_, owner| owner != window);
    }

    pub fn new() -> Result<Self, StorageError> {
        let task_store = TaskStore::new()?;
        Ok(TaskStoreState(
            Mutex::new(task_store),
            Mutex::new(HashMap::new()),
            Mutex::new(false),
        ))
    }
}

/// Create a new task
#[tauri::command]
pub async fn create_task(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    session_id: String,
    task_type: String,
    local_path: Option<String>,
    remote_key: String,
    content_type: Option<String>,
    total_size: u64,
) -> Result<TaskData, String> {
    let installation = task_store.2.lock().unwrap_or_else(|e| e.into_inner());
    if *installation {
        return Err(
            "An application update is being installed. Try again after it finishes.".into(),
        );
    }

    debug!("Creating task");

    let task_type_enum = match task_type.as_str() {
        "upload" => {
            let local_path = local_path.ok_or("Local path required for upload task")?;
            TaskType::Upload {
                local_path,
                remote_key,
                content_type,
            }
        }
        "download" => TaskType::Download {
            remote_key,
            local_path: local_path.ok_or("Local path required for download task")?,
        },
        _ => return Err("Invalid task type".to_string()),
    };

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    let task = store
        .create_task(session_id, task_type_enum, total_size)
        .map_err(|e| e.to_string())?;

    task_store.require_owner(&task.id, window.label())?;
    info!("Task created");
    Ok(task)
}

/// Get a task by ID
#[tauri::command]
pub async fn get_task(
    task_store: State<'_, TaskStoreState>,
    task_id: String,
) -> Result<TaskData, String> {
    debug!("Getting task");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store.get_task(&task_id).map_err(|e| e.to_string())
}

/// Get all tasks for a session
#[tauri::command]
pub async fn get_session_tasks(
    task_store: State<'_, TaskStoreState>,
    session_id: String,
) -> Result<Vec<TaskData>, String> {
    debug!("Getting tasks for session");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store
        .get_session_tasks(&session_id)
        .map_err(|e| e.to_string())
}

/// Get unfinished tasks for a session
#[tauri::command]
pub async fn get_unfinished_tasks(
    task_store: State<'_, TaskStoreState>,
    session_id: String,
) -> Result<Vec<TaskData>, String> {
    debug!("Getting unfinished tasks for session");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store
        .get_unfinished_tasks(&session_id)
        .map_err(|e| e.to_string())
}

/// Update task status
#[tauri::command]
pub async fn update_task_status(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
    status: String,
    error_message: Option<String>,
) -> Result<(), String> {
    task_store.require_owner(&task_id, window.label())?;
    debug!("Updating task status");

    let status_enum = match status.as_str() {
        "pending" => TaskStatus::Pending,
        "in_progress" => TaskStatus::InProgress,
        "paused" => TaskStatus::Paused,
        "completed" => TaskStatus::Completed,
        "failed" => TaskStatus::Failed,
        "cancelled" => TaskStatus::Cancelled,
        _ => return Err("Invalid task status".to_string()),
    };

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    let current = store.get_task(&task_id).map_err(|e| e.to_string())?;
    if matches!(current.status, TaskStatus::Paused | TaskStatus::Cancelled)
        && matches!(status_enum, TaskStatus::InProgress)
    {
        return Err("Task paused or cancelled".into());
    }
    if matches!(current.status, TaskStatus::Paused | TaskStatus::Cancelled)
        && matches!(status_enum, TaskStatus::Failed)
    {
        return Ok(());
    }

    store
        .update_task_status(&task_id, status_enum, error_message)
        .map_err(|e| e.to_string())
}

/// Update task progress
#[tauri::command]
pub async fn update_task_progress(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
    transferred_size: u64,
    total_size: Option<u64>,
) -> Result<(), String> {
    task_store.require_owner(&task_id, window.label())?;
    debug!("Updating task progress");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store
        .update_task_progress(&task_id, transferred_size, total_size)
        .map_err(|e| e.to_string())
}

/// Parameters for updating multipart upload info
#[derive(serde::Deserialize)]
pub struct MultipartUpdateParams {
    pub task_id: String,
    pub upload_id: String,
    pub bucket_name: String,
    pub key: String,
    pub part_number: i32,
    pub completed_parts: Vec<(i32, String, u64)>, // (part_number, etag, size)
    pub uploaded_size: u64,
    pub total_size: u64,
}

/// Update multipart upload info
#[tauri::command]
pub async fn update_multipart_info(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    params: MultipartUpdateParams,
) -> Result<(), String> {
    task_store.require_owner(&params.task_id, window.label())?;
    debug!("Updating multipart info for task");

    let completed_parts: Vec<crate::storage::PartInfo> = params
        .completed_parts
        .into_iter()
        .map(|(part_number, etag, size)| crate::storage::PartInfo {
            part_number,
            etag,
            size,
        })
        .collect();

    let multipart_info = MultipartUploadInfo {
        upload_id: params.upload_id,
        bucket_name: params.bucket_name,
        key: params.key,
        part_number: params.part_number,
        completed_parts,
        total_size: params.total_size,
        uploaded_size: params.uploaded_size,
    };

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store
        .update_multipart_info(&params.task_id, multipart_info)
        .map_err(|e| e.to_string())
}

/// Delete a task
#[tauri::command]
pub async fn delete_task(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
) -> Result<(), String> {
    // Share admission's lock so a task cannot start between the active check
    // and deletion of its persistent checkpoint.
    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    task_store.require_owner(&task_id, window.label())?;
    debug!("Deleting task");

    if is_task_running(&task_id) {
        return Err("Pause or cancel the task before deleting it.".into());
    }
    store.delete_task(&task_id).map_err(|e| e.to_string())?;
    task_store
        .1
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .remove(&task_id);
    Ok(())
}

/// Delete all tasks for a session
#[tauri::command]
pub async fn delete_session_tasks(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    session_id: String,
) -> Result<usize, String> {
    debug!("Deleting all tasks for session");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    let tasks = store
        .get_session_tasks(&session_id)
        .map_err(|e| e.to_string())?;
    let mut owners = task_store.1.lock().unwrap_or_else(|e| e.into_inner());
    ensure_tasks_deletable(&tasks, &owners, window.label())?;
    let count = store
        .delete_session_tasks(&session_id)
        .map_err(|e| e.to_string())?;
    for task in tasks {
        owners.remove(&task.id);
    }
    Ok(count)
}

/// Get task statistics
#[tauri::command]
pub async fn get_task_stats(
    task_store: State<'_, TaskStoreState>,
    session_id: Option<String>,
) -> Result<TaskStats, String> {
    debug!("Getting task statistics");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store
        .get_task_stats(session_id.as_deref())
        .map_err(|e| e.to_string())
}

/// Clean up old completed tasks
#[tauri::command]
pub async fn cleanup_old_tasks(
    task_store: State<'_, TaskStoreState>,
    days: i64,
) -> Result<usize, String> {
    debug!("Cleaning up tasks older than {} days", days);

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store.cleanup_old_tasks(days).map_err(|e| e.to_string())
}

/// Increment retry count for a task
#[tauri::command]
pub async fn increment_task_retry(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
) -> Result<bool, String> {
    task_store.require_owner(&task_id, window.label())?;
    debug!("Incrementing retry count for task");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store
        .increment_retry_count(&task_id)
        .map_err(|e| e.to_string())
}

/// Get tasks by status for a session
#[tauri::command]
pub async fn get_tasks_by_status(
    task_store: State<'_, TaskStoreState>,
    session_id: String,
    status: String,
) -> Result<Vec<TaskData>, String> {
    debug!("Getting tasks with status");

    let status_enum = match status.as_str() {
        "pending" => TaskStatus::Pending,
        "in_progress" => TaskStatus::InProgress,
        "paused" => TaskStatus::Paused,
        "completed" => TaskStatus::Completed,
        "failed" => TaskStatus::Failed,
        "cancelled" => TaskStatus::Cancelled,
        _ => return Err("Invalid task status".to_string()),
    };

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    store
        .get_tasks_by_status(&session_id, status_enum)
        .map_err(|e| e.to_string())
}

/// Check and recover unfinished tasks when connecting to a session
#[tauri::command]
pub async fn check_session_recovery(
    task_store: State<'_, TaskStoreState>,
    session_id: String,
) -> Result<serde_json::Value, String> {
    debug!("Checking session recovery");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());

    // Get all unfinished tasks
    let unfinished_tasks = store
        .get_unfinished_tasks(&session_id)
        .map_err(|e| e.to_string())?;

    // Get pending tasks specifically
    let pending_tasks = store
        .get_tasks_by_status(&session_id, TaskStatus::Pending)
        .map_err(|e| e.to_string())?;

    // Get in-progress tasks
    let in_progress_tasks = store
        .get_tasks_by_status(&session_id, TaskStatus::InProgress)
        .map_err(|e| e.to_string())?;

    // Get paused tasks
    let paused_tasks = store
        .get_tasks_by_status(&session_id, TaskStatus::Paused)
        .map_err(|e| e.to_string())?;

    let recovery_info = serde_json::json!({
        "session_id": session_id,
        "has_unfinished_tasks": !unfinished_tasks.is_empty(),
        "total_unfinished": unfinished_tasks.len(),
        "pending_tasks": pending_tasks.len(),
        "in_progress_tasks": in_progress_tasks.len(),
        "paused_tasks": paused_tasks.len(),
        "unfinished_uploads": unfinished_tasks.iter()
            .filter(|task| matches!(task.task_type, TaskType::Upload { .. }))
            .count(),
        "unfinished_downloads": unfinished_tasks.iter()
            .filter(|task| matches!(task.task_type, TaskType::Download { .. }))
            .count(),
        "resumable_multipart_uploads": unfinished_tasks.iter()
            .filter(|task| task.multipart_info.is_some())
            .count(),
        "tasks": unfinished_tasks
    });

    info!("Session recovery check completed");

    Ok(recovery_info)
}

/// Clean up orphaned remote uploads by comparing with local task store
#[tauri::command]
pub async fn check_orphaned_uploads(
    task_store: State<'_, TaskStoreState>,
    session_id: String,
    remote_multipart_uploads: Vec<serde_json::Value>,
) -> Result<serde_json::Value, String> {
    debug!("Checking for orphaned uploads in session");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());

    // Get all tasks with multipart upload info
    let tasks_with_multipart = store
        .get_session_tasks(&session_id)
        .map_err(|e| e.to_string())?
        .into_iter()
        .filter(|task| task.multipart_info.is_some())
        .collect::<Vec<_>>();

    let mut orphaned_uploads = Vec::new();
    let mut tracked_uploads = Vec::new();

    // Check each remote upload against local tasks
    let total_remote_uploads = remote_multipart_uploads.len();
    for remote_upload in &remote_multipart_uploads {
        let upload_id = remote_upload
            .get("upload_id")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        let key = remote_upload
            .get("key")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        // Check if this upload is tracked in our task store
        let is_tracked = tasks_with_multipart.iter().any(|task| {
            if let Some(ref multipart_info) = task.multipart_info {
                multipart_info.upload_id == upload_id && multipart_info.key == key
            } else {
                false
            }
        });

        if is_tracked {
            tracked_uploads.push(serde_json::json!({
                "upload_id": upload_id,
                "key": key,
                "status": "tracked"
            }));
        } else {
            orphaned_uploads.push(serde_json::json!({
                "upload_id": upload_id,
                "key": key,
                "status": "orphaned"
            }));
        }
    }

    let result = serde_json::json!({
        "session_id": session_id,
        "total_remote_uploads": total_remote_uploads,
        "tracked_uploads": tracked_uploads.len(),
        "orphaned_uploads": orphaned_uploads.len(),
        "orphaned_upload_list": orphaned_uploads,
        "tracked_upload_list": tracked_uploads
    });

    info!("Orphaned upload check completed");

    Ok(result)
}

/// Resume a paused or failed task
#[tauri::command]
pub async fn resume_task(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
) -> Result<(), String> {
    let installation = task_store.2.lock().unwrap_or_else(|e| e.into_inner());
    if *installation {
        return Err(
            "An application update is being installed. Try again after it finishes.".into(),
        );
    }

    task_store.require_owner(&task_id, window.label())?;
    debug!("Resuming task");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    let task = store.get_task(&task_id).map_err(|e| e.to_string())?;

    // Only allow resuming paused or failed tasks
    match task.status {
        TaskStatus::Paused | TaskStatus::Failed => {
            store
                .update_task_status(&task_id, TaskStatus::Pending, None)
                .map_err(|e| e.to_string())?;
            info!("Task resumed");
            Ok(())
        }
        _ => Err(format!(
            "Cannot resume task {} with status {:?}",
            task_id, task.status
        )),
    }
}

/// Pause an in-progress task
#[tauri::command]
pub async fn pause_task(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
) -> Result<(), String> {
    task_store.require_owner(&task_id, window.label())?;
    debug!("Pausing task");
    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    request_task_pause(&task_id);
    let task = store.get_task(&task_id).map_err(|e| e.to_string())?;

    // Only allow pausing in-progress or pending tasks
    match task.status {
        TaskStatus::InProgress | TaskStatus::Pending => {
            store
                .update_task_status(&task_id, TaskStatus::Paused, None)
                .map_err(|e| e.to_string())?;
            info!("Task paused");
            Ok(())
        }
        _ => Err(format!(
            "Cannot pause task {} with status {:?}",
            task_id, task.status
        )),
    }
}

/// Cancel a task
#[tauri::command]
pub async fn cancel_task(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
) -> Result<(), String> {
    task_store.require_owner(&task_id, window.label())?;
    debug!("Cancelling task");
    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    request_task_cancel(&task_id);
    store
        .update_task_status(
            &task_id,
            TaskStatus::Cancelled,
            Some("Cancelled by user".to_string()),
        )
        .map_err(|e| e.to_string())?;

    info!("Task cancelled");
    Ok(())
}

/// Initialize session with comprehensive task and upload checking
/// This should be called when user enters/connects to a session
#[tauri::command]
pub async fn initialize_session_tasks(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    session_id: String,
) -> Result<serde_json::Value, String> {
    debug!("Initializing session tasks");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());

    let tasks = store
        .get_unfinished_tasks(&session_id)
        .map_err(|e| e.to_string())?;
    let mut unfinished_tasks = Vec::new();
    for mut task in tasks {
        let Ok(new_owner) = task_store.claim_task(&task.id, window.label()) else {
            continue;
        };
        if new_owner
            && !is_task_running(&task.id)
            && matches!(task.status, TaskStatus::InProgress | TaskStatus::Pending)
        {
            // Records left by a previous process are resumable, not actively transferring.
            // Newly created tasks in this window are already present in its UI queue.
            store
                .update_task_status(&task.id, TaskStatus::Paused, None)
                .map_err(|e| e.to_string())?;
            task.status = TaskStatus::Paused;
        }
        unfinished_tasks.push(task);
    }

    // 2. Get all tasks with multipart upload info for this session
    let tasks_with_multipart = store
        .get_session_tasks(&session_id)
        .map_err(|e| e.to_string())?
        .into_iter()
        .filter(|task| task.multipart_info.is_some())
        .collect::<Vec<_>>();

    // Extract multipart upload info for comparison
    let local_multipart_uploads: Vec<_> = tasks_with_multipart
        .iter()
        .filter_map(|task| {
            task.multipart_info.as_ref().map(|info| {
                serde_json::json!({
                    "upload_id": info.upload_id,
                    "key": info.key,
                    "task_id": task.id,
                    "bucket_name": info.bucket_name
                })
            })
        })
        .collect();

    let initialization_result = serde_json::json!({
        "session_id": session_id,
        "unfinished_tasks": unfinished_tasks,
        "local_multipart_uploads": local_multipart_uploads,
        "requires_recovery_check": !unfinished_tasks.is_empty(),
        "requires_orphaned_check": !tasks_with_multipart.is_empty(),
        "total_unfinished": unfinished_tasks.len(),
        "total_local_multipart": local_multipart_uploads.len()
    });

    info!(
        unfinished_count = unfinished_tasks.len(),
        multipart_count = local_multipart_uploads.len(),
        "Initialized session tasks"
    );

    Ok(initialization_result)
}

/// Clean up orphaned remote uploads automatically
/// This compares remote multipart uploads with local tasks and aborts orphaned ones
#[tauri::command]
pub async fn cleanup_orphaned_uploads_automatically(
    task_store: State<'_, TaskStoreState>,
    session_id: String,
    remote_multipart_uploads: Vec<serde_json::Value>,
    auto_cleanup: bool,
) -> Result<serde_json::Value, String> {
    debug!("Checking for orphaned uploads in session");

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());

    // Get all tasks with multipart upload info for this session
    let tasks_with_multipart = store
        .get_session_tasks(&session_id)
        .map_err(|e| e.to_string())?
        .into_iter()
        .filter(|task| task.multipart_info.is_some())
        .collect::<Vec<_>>();

    let mut orphaned_uploads = Vec::new();
    let mut tracked_uploads = Vec::new();
    let total_remote_uploads = remote_multipart_uploads.len();

    // Check each remote upload against local tasks
    for remote_upload in &remote_multipart_uploads {
        let upload_id = remote_upload
            .get("upload_id")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        let key = remote_upload
            .get("key")
            .and_then(|v| v.as_str())
            .unwrap_or("");

        // Check if this upload is tracked in our task store
        let is_tracked = tasks_with_multipart.iter().any(|task| {
            if let Some(ref multipart_info) = task.multipart_info {
                multipart_info.upload_id == upload_id && multipart_info.key == key
            } else {
                false
            }
        });

        if is_tracked {
            tracked_uploads.push(serde_json::json!({
                "upload_id": upload_id,
                "key": key,
                "status": "tracked"
            }));
        } else {
            orphaned_uploads.push(serde_json::json!({
                "upload_id": upload_id,
                "key": key,
                "status": "orphaned",
                "initiated": remote_upload.get("initiated").cloned().unwrap_or_default(),
                "storage_class": remote_upload.get("storage_class").cloned().unwrap_or_default()
            }));
        }
    }

    let mut cleanup_results = Vec::new();

    // If auto_cleanup is enabled and we have orphaned uploads, clean them up
    if auto_cleanup && !orphaned_uploads.is_empty() {
        info!(
            count = orphaned_uploads.len(),
            "Selected uploads for cleanup"
        );

        // Note: We return the orphaned uploads for the frontend to handle the actual cleanup
        // since we need to make the abort_multipart_upload calls through the storage service
        // This function just identifies the orphaned uploads
        cleanup_results = orphaned_uploads.clone();
    }

    let result = serde_json::json!({
        "session_id": session_id,
        "total_remote_uploads": total_remote_uploads,
        "tracked_uploads": tracked_uploads.len(),
        "orphaned_uploads": orphaned_uploads.len(),
        "orphaned_upload_list": orphaned_uploads,
        "tracked_upload_list": tracked_uploads,
        "auto_cleanup_enabled": auto_cleanup,
        "uploads_to_cleanup": cleanup_results
    });

    info!("Orphaned upload check completed");

    Ok(result)
}

/// Atomically reserve a retry before the frontend changes state or installs listeners.
#[tauri::command]
pub async fn prepare_task_resume(
    window: Window,
    task_store: State<'_, TaskStoreState>,
    task_id: String,
) -> Result<TaskData, String> {
    let installation = task_store.2.lock().unwrap_or_else(|e| e.into_inner());
    if *installation {
        return Err(
            "An application update is being installed. Try again after it finishes.".into(),
        );
    }

    let store = task_store.0.lock().unwrap_or_else(|e| e.into_inner());
    task_store.require_owner(&task_id, window.label())?;
    let task = store.get_task(&task_id).map_err(|e| e.to_string())?;
    if is_task_running(&task_id) || !matches!(task.status, TaskStatus::Paused | TaskStatus::Failed)
    {
        return Err("This task is already running or cannot be resumed.".into());
    }
    store
        .update_task_status(&task_id, TaskStatus::InProgress, None)
        .map_err(|e| e.to_string())?;
    Ok(task)
}

fn ensure_tasks_deletable(
    tasks: &[TaskData],
    owners: &HashMap<String, String>,
    window: &str,
) -> Result<(), String> {
    for task in tasks {
        if owners.get(&task.id).is_some_and(|owner| owner != window) {
            return Err("A task belongs to another window.".into());
        }
        if is_task_running(&task.id)
            || matches!(task.status, TaskStatus::Pending | TaskStatus::InProgress)
        {
            return Err("Pause or cancel active tasks before deleting them.".into());
        }
    }
    Ok(())
}

fn claim_task_owner(
    owners: &mut HashMap<String, String>,
    task_id: &str,
    window: &str,
) -> Result<bool, String> {
    match owners.get(task_id) {
        Some(owner) if owner != window => Err("This task belongs to another window.".into()),
        Some(_) => Ok(false),
        None => {
            owners.insert(task_id.into(), window.into());
            Ok(true)
        }
    }
}

#[cfg(test)]
mod ownership_tests {
    use super::*;
    #[test]
    fn transfer_admission_checks_saved_target_status_owner_and_installation() -> anyhow::Result<()>
    {
        let directory = tempfile::tempdir()?;
        let store = TaskStore::for_test(directory.path().join("tasks.json"))?;
        let task = store.create_task(
            "synthetic".into(),
            TaskType::Download {
                remote_key: "object".into(),
                local_path: directory.path().join("download").to_string_lossy().into(),
            },
            10,
        )?;
        let TaskType::Download { local_path, .. } = &task.task_type else {
            unreachable!()
        };
        let state = TaskStoreState(
            Mutex::new(store),
            Mutex::new(HashMap::new()),
            Mutex::new(false),
        );
        let request = || TransferRequest {
            session_id: "synthetic",
            key: "object",
            local_path,
            download: true,
        };
        for invalid in [
            TransferRequest {
                session_id: "other",
                ..request()
            },
            TransferRequest {
                key: "other",
                ..request()
            },
            TransferRequest {
                local_path: "other",
                ..request()
            },
            TransferRequest {
                download: false,
                ..request()
            },
        ] {
            assert!(state.begin_transfer(&task.id, "main", invalid).is_err());
        }
        assert!(state.1.lock().unwrap_or_else(|e| e.into_inner()).is_empty());
        let running = state
            .begin_transfer(&task.id, "main", request())
            .map_err(anyhow::Error::msg)?;
        assert!(
            ensure_tasks_deletable(std::slice::from_ref(&task), &HashMap::new(), "main").is_err()
        );
        drop(running);
        assert!(state
            .begin_transfer(&task.id, "other-window", request())
            .is_err());
        *state.2.lock().unwrap_or_else(|e| e.into_inner()) = true;
        assert!(state.begin_transfer(&task.id, "main", request()).is_err());
        *state.2.lock().unwrap_or_else(|e| e.into_inner()) = false;
        for status in [
            TaskStatus::Paused,
            TaskStatus::Cancelled,
            TaskStatus::Completed,
            TaskStatus::Failed,
        ] {
            state
                .0
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .update_task_status(&task.id, status, None)?;
            assert!(state.begin_transfer(&task.id, "main", request()).is_err());
        }
        std::fs::write(directory.path().join("tasks.json"), b"{corrupt")?;
        assert!(state.window_has_active_tasks("main"));
        Ok(())
    }
    #[test]
    fn task_recovery_is_exclusive_until_owner_closes() -> Result<(), String> {
        let mut owners = HashMap::new();
        assert!(claim_task_owner(&mut owners, "task", "main")?);
        assert!(!claim_task_owner(&mut owners, "task", "main")?);
        assert!(claim_task_owner(&mut owners, "task", "manager-other").is_err());
        owners.retain(|_, owner| owner != "main");
        assert!(claim_task_owner(&mut owners, "task", "manager-other")?);
        Ok(())
    }
}
