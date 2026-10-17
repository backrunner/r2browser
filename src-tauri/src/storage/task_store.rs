use crate::storage::SecureStorage;
use crate::types::StorageError;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::result::Result as StdResult;
use tracing::{debug, info, warn};
use uuid::Uuid;

/// Task status enumeration
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum TaskStatus {
    Pending,
    InProgress,
    Paused,
    Completed,
    Failed,
    Cancelled,
}

/// Task type enumeration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskType {
    Upload {
        local_path: String,
        remote_key: String,
        content_type: Option<String>,
    },
    Download {
        remote_key: String,
        local_path: String,
    },
}

/// Multipart upload metadata for resumption
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MultipartUploadInfo {
    pub upload_id: String,
    pub bucket_name: String,
    pub key: String,
    pub part_number: i32,
    pub completed_parts: Vec<PartInfo>,
    pub total_size: u64,
    pub uploaded_size: u64,
}

/// Information about completed parts in multipart upload
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PartInfo {
    pub part_number: i32,
    pub etag: String,
    pub size: u64,
}

/// Persistent task data structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskData {
    pub id: String,
    pub session_id: String,
    pub task_type: TaskType,
    pub status: TaskStatus,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub progress: f64, // 0.0 to 100.0
    pub total_size: u64,
    pub transferred_size: u64,
    pub error_message: Option<String>,
    pub retry_count: u32,
    pub max_retries: u32,
    pub multipart_info: Option<MultipartUploadInfo>,
    #[serde(default)]
    pub download_etag: Option<String>,
    #[serde(default)]
    pub upload_modified_ns: Option<u64>,
}

/// Task statistics
#[derive(Debug, Serialize, Deserialize)]
pub struct TaskStats {
    pub total_tasks: usize,
    pub active_tasks: usize,
    pub completed_tasks: usize,
    pub failed_tasks: usize,
    pub pending_tasks: usize,
}

/// Store for managing persistent task data
pub struct TaskStore {
    secure_storage: SecureStorage,
}

impl TaskStore {
    #[cfg(test)]
    pub(crate) fn for_test(path: std::path::PathBuf) -> anyhow::Result<Self> {
        Ok(Self {
            secure_storage: SecureStorage::for_test(path)?,
        })
    }
    /// Create a new task store
    pub fn new() -> StdResult<Self, StorageError> {
        let secure_storage = SecureStorage::new()?;

        info!("TaskStore initialized with encrypted storage");
        Ok(Self { secure_storage })
    }

    /// Save or update a task
    pub fn save_task(&self, task: &TaskData) -> StdResult<(), StorageError> {
        debug!("Saving task");

        let mut updated_task = task.clone();
        updated_task.updated_at = Utc::now();

        // Use session-prefixed key to separate tasks by session
        let storage_key = format!("task_{}_{}", task.session_id, task.id);
        self.secure_storage.save(&storage_key, &updated_task)?;

        debug!("Task saved successfully");
        Ok(())
    }

    fn update_task_entry<R, F>(&self, task_id: &str, updater: F) -> StdResult<R, StorageError>
    where
        F: FnOnce(TaskData) -> StdResult<(TaskData, R), StorageError>,
    {
        let keys = self.secure_storage.list_keys()?;
        for key in keys {
            if let Some(suffix) = key.strip_prefix("task_") {
                if suffix.ends_with(&format!("_{}", task_id)) {
                    return self
                        .secure_storage
                        .update::<TaskData, _, _>(&key, |existing| {
                            let task = existing.ok_or_else(|| {
                                StorageError::OperationFailed(format!(
                                    "Task not found: {}",
                                    task_id
                                ))
                            })?;
                            if task.id != task_id {
                                return Err(StorageError::OperationFailed(format!(
                                    "Task not found: {}",
                                    task_id
                                )));
                            }

                            let (mut updated_task, result) = updater(task)?;
                            updated_task.updated_at = Utc::now();
                            Ok((Some(updated_task), result))
                        });
                }
            }
        }

        Err(StorageError::OperationFailed(format!(
            "Task not found: {}",
            task_id
        )))
    }

    /// Create a new task
    pub fn create_task(
        &self,
        session_id: String,
        task_type: TaskType,
        total_size: u64,
    ) -> StdResult<TaskData, StorageError> {
        let task_id = format!("task_{}", Uuid::new_v4());
        let now = Utc::now();

        let task = TaskData {
            id: task_id,
            session_id,
            task_type,
            status: TaskStatus::Pending,
            created_at: now,
            updated_at: now,
            started_at: None,
            completed_at: None,
            progress: 0.0,
            total_size,
            transferred_size: 0,
            error_message: None,
            retry_count: 0,
            max_retries: 3,
            multipart_info: None,
            download_etag: None,
            upload_modified_ns: None,
        };

        self.save_task(&task)?;

        info!("New task created");
        Ok(task)
    }

    /// Load a task by ID
    pub fn get_task(&self, task_id: &str) -> StdResult<TaskData, StorageError> {
        debug!("Loading task");

        // Since we don't know the session_id, we need to search through all keys
        let keys = self.secure_storage.list_keys()?;
        for key in keys {
            if let Some(suffix) = key.strip_prefix("task_") {
                if suffix.ends_with(&format!("_{}", task_id)) {
                    let task: TaskData = self.secure_storage.load(&key)?;
                    if task.id == task_id {
                        debug!("Task loaded");
                        return Ok(task);
                    }
                }
            }
        }

        Err(StorageError::ObjectNotFound(format!(
            "Task not found: {}",
            task_id
        )))
    }

    /// Get all tasks for a session
    pub fn get_session_tasks(&self, session_id: &str) -> StdResult<Vec<TaskData>, StorageError> {
        debug!("Loading tasks for session");

        let prefix = format!("task_{}_", session_id);
        let mut tasks: Vec<TaskData> = self
            .secure_storage
            .load_entries(|key| key.starts_with(&prefix))?;
        tasks.retain(|task| task.session_id == session_id);

        // Sort by created_at descending
        tasks.sort_by_key(|item| std::cmp::Reverse(item.created_at));

        debug!(count = tasks.len(), "Loaded session tasks");
        Ok(tasks)
    }

    /// Get tasks by status
    pub fn get_tasks_by_status(
        &self,
        session_id: &str,
        status: TaskStatus,
    ) -> StdResult<Vec<TaskData>, StorageError> {
        let all_tasks = self.get_session_tasks(session_id)?;
        let filtered_tasks: Vec<TaskData> = all_tasks
            .into_iter()
            .filter(|task| task.status == status)
            .collect();

        debug!(count = filtered_tasks.len(), "Found tasks by status");
        Ok(filtered_tasks)
    }

    /// Failed tasks remain recoverable after restarting the app.
    pub fn get_unfinished_tasks(&self, session_id: &str) -> StdResult<Vec<TaskData>, StorageError> {
        let all_tasks = self.get_session_tasks(session_id)?;
        let unfinished_tasks: Vec<TaskData> = all_tasks
            .into_iter()
            .filter(|task| {
                matches!(
                    task.status,
                    TaskStatus::Pending
                        | TaskStatus::InProgress
                        | TaskStatus::Paused
                        | TaskStatus::Failed
                )
            })
            .collect();

        debug!(count = unfinished_tasks.len(), "Found unfinished tasks");
        Ok(unfinished_tasks)
    }

    /// Update task status
    pub fn update_task_status(
        &self,
        task_id: &str,
        status: TaskStatus,
        error_message: Option<String>,
    ) -> StdResult<(), StorageError> {
        debug!("Updating task status");

        self.update_task_entry(task_id, |mut task| {
            task.status = status.clone();
            task.error_message = error_message;

            match status {
                TaskStatus::InProgress => {
                    if task.started_at.is_none() {
                        task.started_at = Some(Utc::now());
                    }
                }
                TaskStatus::Completed | TaskStatus::Failed | TaskStatus::Cancelled => {
                    task.completed_at = Some(Utc::now());
                }
                _ => {}
            }

            Ok((task, ()))
        })?;

        debug!("Task status updated");
        Ok(())
    }

    pub fn prepare_upload(
        &self,
        task_id: &str,
        total: u64,
        modified_ns: u64,
        resume: bool,
    ) -> StdResult<(), StorageError> {
        self.update_task_entry(task_id, |mut task| {
            if resume && (task.total_size != total || task.upload_modified_ns != Some(modified_ns)) {
                return Err(StorageError::OperationFailed("The local upload file changed or its original identity is unavailable. Restart the upload.".into()));
            }
            task.total_size = total;
            task.upload_modified_ns = Some(modified_ns);
            Ok((task, ()))
        })
    }

    pub fn prepare_download(
        &self,
        task_id: &str,
        etag: &str,
        total: u64,
        offset: u64,
    ) -> StdResult<(), StorageError> {
        self.update_task_entry(task_id, |mut task| {
            validate_download_resume(&task, etag, total, offset)?;
            task.download_etag = Some(etag.to_string());
            task.total_size = total;
            task.transferred_size = offset;
            task.progress = if total > 0 {
                offset as f64 * 100.0 / total as f64
            } else {
                0.0
            };
            Ok((task, ()))
        })
    }

    /// Update task progress
    pub fn update_task_progress(
        &self,
        task_id: &str,
        transferred_size: u64,
        total_size: Option<u64>,
    ) -> StdResult<(), StorageError> {
        let progress = self.update_task_entry(task_id, |mut task| {
            task.transferred_size = transferred_size;
            if let Some(total) = total_size {
                task.total_size = total;
            }

            task.progress = if task.total_size > 0 {
                (transferred_size as f64 / task.total_size as f64) * 100.0
            } else {
                0.0
            };

            let progress = task.progress;
            Ok((task, progress))
        })?;

        debug!(progress, "Task progress updated");
        Ok(())
    }

    /// Update multipart upload info
    pub fn update_multipart_info(
        &self,
        task_id: &str,
        multipart_info: MultipartUploadInfo,
    ) -> StdResult<(), StorageError> {
        debug!("Updating multipart info for task");

        self.update_task_entry(task_id, |mut task| {
            task.multipart_info = Some(multipart_info);
            Ok((task, ()))
        })?;

        debug!("Multipart info updated for task");
        Ok(())
    }

    /// Delete a task
    pub fn delete_task(&self, task_id: &str) -> StdResult<(), StorageError> {
        debug!("Deleting task");

        // Find the task key first
        let keys = self.secure_storage.list_keys()?;
        for key in keys {
            if let Some(suffix) = key.strip_prefix("task_") {
                if suffix.ends_with(&format!("_{}", task_id)) {
                    let task: TaskData = self.secure_storage.load(&key)?;
                    if task.id == task_id {
                        self.secure_storage.remove(&key)?;
                        info!("Task deleted successfully");
                        return Ok(());
                    }
                }
            }
        }

        Err(StorageError::OperationFailed(format!(
            "Task not found: {}",
            task_id
        )))
    }

    /// Delete all tasks for a session
    pub fn delete_session_tasks(&self, session_id: &str) -> StdResult<usize, StorageError> {
        debug!("Deleting all tasks for session");

        let tasks = self.get_session_tasks(session_id)?;
        let count = tasks.len();

        for task in tasks {
            self.delete_task(&task.id)?;
        }

        info!(count, "Deleted session tasks");
        Ok(count)
    }

    /// Delete completed tasks older than specified days
    pub fn cleanup_old_tasks(&self, days: i64) -> StdResult<usize, StorageError> {
        debug!("Cleaning up tasks older than {} days", days);

        let duration = chrono::Duration::try_days(days)
            .filter(|_| days >= 0)
            .ok_or_else(|| {
                StorageError::InvalidConfiguration("Invalid task retention period".into())
            })?;
        let cutoff_date = Utc::now().checked_sub_signed(duration).ok_or_else(|| {
            StorageError::InvalidConfiguration("Invalid task retention period".into())
        })?;
        let keys = self.secure_storage.list_keys()?;
        let mut deleted_count = 0;

        for key in keys {
            match self.secure_storage.load::<TaskData>(&key) {
                Ok(task)
                    if task.status == TaskStatus::Completed
                        && task.completed_at.unwrap_or(task.created_at) < cutoff_date =>
                {
                    if self.delete_task(&task.id).is_err() {
                        warn!("Failed to delete old task");
                    } else {
                        deleted_count += 1;
                    }
                }
                Ok(_) => {
                    // Task doesn't meet cleanup criteria, skip
                }
                Err(_) => {
                    warn!("Failed to load task");
                }
            }
        }

        info!("Cleaned up {} old tasks", deleted_count);
        Ok(deleted_count)
    }

    /// Get task statistics
    pub fn get_task_stats(&self, session_id: Option<&str>) -> StdResult<TaskStats, StorageError> {
        debug!("Generating task statistics");

        let tasks = if let Some(session_id) = session_id {
            self.get_session_tasks(session_id)?
        } else {
            self.secure_storage
                .load_entries::<TaskData>(|key| key.starts_with("task_"))?
        };

        let total_tasks = tasks.len();
        let active_tasks = tasks
            .iter()
            .filter(|t| matches!(t.status, TaskStatus::InProgress | TaskStatus::Pending))
            .count();
        let completed_tasks = tasks
            .iter()
            .filter(|t| t.status == TaskStatus::Completed)
            .count();
        let failed_tasks = tasks
            .iter()
            .filter(|t| t.status == TaskStatus::Failed)
            .count();
        let pending_tasks = tasks
            .iter()
            .filter(|t| t.status == TaskStatus::Pending)
            .count();

        let stats = TaskStats {
            total_tasks,
            active_tasks,
            completed_tasks,
            failed_tasks,
            pending_tasks,
        };

        debug!(
            "Task statistics generated: {} total tasks",
            stats.total_tasks
        );
        Ok(stats)
    }

    /// Increment retry count for a task
    pub fn increment_retry_count(&self, task_id: &str) -> StdResult<bool, StorageError> {
        let (should_retry, retry_count, max_retries) =
            self.update_task_entry(task_id, |mut task| {
                task.retry_count += 1;

                let should_retry = task.retry_count < task.max_retries;

                if !should_retry {
                    task.status = TaskStatus::Failed;
                    task.error_message = Some("Maximum retry count exceeded".to_string());
                    task.completed_at = Some(Utc::now());
                }

                let retry_count = task.retry_count;
                let max_retries = task.max_retries;
                Ok((task, (should_retry, retry_count, max_retries)))
            })?;

        debug!(retry_count, max_retries, "Task retry count incremented");
        Ok(should_retry)
    }
}

fn validate_download_resume(
    task: &TaskData,
    etag: &str,
    total: u64,
    offset: u64,
) -> StdResult<(), StorageError> {
    if offset > total || offset > task.transferred_size {
        return Err(StorageError::DownloadFailed(
            "Resume offset exceeds saved progress or object size".into(),
        ));
    }
    if offset > 0
        && (task.download_etag.as_deref() != Some(etag)
            || task.total_size != total
            || etag.is_empty())
    {
        return Err(StorageError::DownloadFailed("The remote object changed or its original identity is unavailable. Restart the download.".into()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(dir: &std::path::Path) -> anyhow::Result<TaskStore> {
        Ok(TaskStore {
            secure_storage: SecureStorage::for_test(dir.join("encrypted.json"))?,
        })
    }

    #[test]
    fn resumed_download_requires_the_original_object_identity() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let store = store(directory.path())?;
        let task = store.create_task(
            "synthetic".into(),
            TaskType::Download {
                remote_key: "object".into(),
                local_path: "synthetic".into(),
            },
            6,
        )?;
        store.prepare_download(&task.id, "etag-original", 6, 0)?;
        store.update_task_progress(&task.id, 3, Some(6))?;
        assert!(store
            .prepare_download(&task.id, "etag-changed", 6, 3)
            .is_err());
        assert!(store
            .prepare_download(&task.id, "etag-original", 7, 3)
            .is_err());
        assert!(store
            .prepare_download(&task.id, "etag-original", 6, 4)
            .is_err());
        store.prepare_download(&task.id, "etag-original", 6, 3)?;
        let mut legacy = store.get_task(&task.id)?;
        legacy.download_etag = None;
        store.save_task(&legacy)?;
        assert!(store
            .prepare_download(&task.id, "etag-original", 6, 3)
            .is_err());
        store.prepare_download(&task.id, "etag-changed", 6, 0)?;
        assert_eq!(
            store.get_task(&task.id)?.download_etag.as_deref(),
            Some("etag-changed")
        );
        Ok(())
    }

    #[test]
    fn upload_resume_rejects_a_changed_source_even_when_the_size_matches() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let store = store(directory.path())?;
        let task = store.create_task(
            "synthetic".into(),
            TaskType::Upload {
                local_path: "synthetic".into(),
                remote_key: "object".into(),
                content_type: None,
            },
            0,
        )?;
        store.prepare_upload(&task.id, 10, 100, false)?;
        store.prepare_upload(&task.id, 10, 100, true)?;
        assert!(store.prepare_upload(&task.id, 10, 200, true).is_err());
        assert!(store.prepare_upload(&task.id, 11, 100, true).is_err());
        assert_eq!(store.get_task(&task.id)?.upload_modified_ns, Some(100));
        assert!(store.cleanup_old_tasks(i64::MAX).is_err());
        assert!(store.cleanup_old_tasks(-1).is_err());
        Ok(())
    }

    #[test]
    fn failed_tasks_remain_discoverable_after_restart() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let store = store(directory.path())?;
        let task = store.create_task(
            "synthetic".into(),
            TaskType::Download {
                remote_key: "object".into(),
                local_path: "file".into(),
            },
            10,
        )?;
        store.update_task_status(
            &task.id,
            TaskStatus::Failed,
            Some("network interruption".into()),
        )?;
        let reopened = self::store(directory.path())?;
        assert_eq!(reopened.get_unfinished_tasks("synthetic")?.len(), 1);
        Ok(())
    }
}
