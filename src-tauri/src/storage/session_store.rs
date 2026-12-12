use crate::storage::SecureStorage;
use crate::types::{StorageConfig, StorageError};
// Use explicit std::result::Result to avoid alias collisions
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::result::Result as StdResult;
use tracing::{debug, info};
use uuid::Uuid;

/// Session data structure with metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionData {
    pub id: String,
    pub name: String,
    pub config: StorageConfig,
    pub created_at: DateTime<Utc>,
    pub last_accessed: DateTime<Utc>,
    pub access_count: u64,
    pub is_favorite: bool,
    pub tags: Vec<String>,
}

/// Session statistics
#[derive(Debug, Serialize, Deserialize)]
pub struct SessionStats {
    pub total_sessions: usize,
    pub recent_sessions: Vec<SessionSummary>,
    pub favorite_sessions: Vec<SessionSummary>,
}

/// Summary information for a session
#[derive(Debug, Serialize, Deserialize)]
pub struct SessionSummary {
    pub id: String,
    pub name: String,
    pub provider_type: String,
    pub last_accessed: DateTime<Utc>,
    pub access_count: u64,
}

/// Session store for managing encrypted storage configurations
#[derive(Clone)]
pub struct SessionStore {
    secure_storage: SecureStorage,
}

impl SessionStore {
    /// Create a new session store
    pub fn new() -> StdResult<Self, StorageError> {
        let secure_storage = SecureStorage::new()?;

        info!("SessionStore initialized with encrypted storage");
        Ok(Self { secure_storage })
    }

    /// Save a new session configuration
    pub fn save_session(
        &self,
        session_id: &str,
        config: StorageConfig,
    ) -> StdResult<(), StorageError> {
        debug!("Saving session");

        let generated_name = self.generate_session_name(&config);
        self.secure_storage
            .update::<SessionData, _, _>(session_id, |existing| {
                let now = Utc::now();
                let session_data = if let Some(existing) = existing {
                    let previous_generated_name = self.generate_session_name(&existing.config);
                    let updated_name = if existing.name == previous_generated_name {
                        generated_name.clone()
                    } else {
                        existing.name
                    };
                    SessionData {
                        name: updated_name,
                        last_accessed: now,
                        access_count: existing.access_count + 1,
                        config,
                        ..existing
                    }
                } else {
                    SessionData {
                        id: session_id.to_string(),
                        name: generated_name,
                        config,
                        created_at: now,
                        last_accessed: now,
                        access_count: 1,
                        is_favorite: false,
                        tags: Vec::new(),
                    }
                };

                Ok((Some(session_data), ()))
            })?;

        info!("Session saved successfully");
        Ok(())
    }

    /// Load all sessions
    pub fn get_sessions(&self) -> StdResult<HashMap<String, StorageConfig>, StorageError> {
        debug!("Loading all sessions");

        Ok(self
            .get_all_session_data()?
            .into_iter()
            .map(|session| (session.id, session.config))
            .collect())
    }

    /// Get detailed session information
    pub fn get_session_data(&self, session_id: &str) -> StdResult<SessionData, StorageError> {
        debug!("Loading session data");

        let session_data: SessionData = self.secure_storage.load(session_id)?;
        debug!("Session data loaded");
        Ok(session_data)
    }

    /// Get all session data without mutating access statistics
    pub fn get_all_session_data(&self) -> StdResult<Vec<SessionData>, StorageError> {
        debug!("Loading all session data");

        let mut sessions: Vec<SessionData> = self
            .secure_storage
            .load_entries(|key| !key.starts_with("task_") && key != "cloudflare_profiles")?;

        sessions.sort_by_key(|item| std::cmp::Reverse(item.last_accessed));
        Ok(sessions)
    }

    /// Explicitly update the access statistics for a session
    pub fn record_session_access(&self, session_id: &str) -> StdResult<SessionData, StorageError> {
        debug!("Recording session access");

        self.secure_storage
            .update::<SessionData, _, _>(session_id, |existing| {
                let mut session_data = existing.ok_or_else(|| {
                    StorageError::ObjectNotFound(format!("No data found for key: {}", session_id))
                })?;
                session_data.last_accessed = Utc::now();
                session_data.access_count += 1;
                Ok((Some(session_data.clone()), session_data))
            })
    }

    /// Delete a session
    pub fn delete_session(&self, session_id: &str) -> StdResult<(), StorageError> {
        debug!("Deleting session");

        self.secure_storage.remove(session_id)?;

        info!("Session deleted successfully");
        Ok(())
    }

    /// Update session metadata
    pub fn update_session_metadata(
        &self,
        session_id: &str,
        name: Option<String>,
        is_favorite: Option<bool>,
        tags: Option<Vec<String>>,
    ) -> StdResult<(), StorageError> {
        debug!("Updating session metadata");

        self.secure_storage
            .update::<SessionData, _, _>(session_id, |existing| {
                let mut session_data = existing.ok_or_else(|| {
                    StorageError::ObjectNotFound(format!("No data found for key: {}", session_id))
                })?;

                if let Some(name) = name {
                    session_data.name = name;
                }
                if let Some(is_favorite) = is_favorite {
                    session_data.is_favorite = is_favorite;
                }
                if let Some(tags) = tags {
                    session_data.tags = tags;
                }

                session_data.last_accessed = Utc::now();
                Ok((Some(session_data), ()))
            })?;

        debug!("Session metadata updated");
        Ok(())
    }

    /// Get session statistics
    pub fn get_session_stats(&self) -> StdResult<SessionStats, StorageError> {
        debug!("Generating session statistics");

        let all_sessions = self.get_all_session_data()?;

        // Sort by last accessed for recent sessions
        let mut recent_sessions = all_sessions.clone();
        recent_sessions.sort_by_key(|item| std::cmp::Reverse(item.last_accessed));
        let recent_sessions: Vec<SessionSummary> = recent_sessions
            .iter()
            .take(10) // Top 10 recent sessions
            .map(|s| self.session_to_summary(s))
            .collect();

        // Filter and sort favorite sessions
        let mut favorite_sessions: Vec<SessionSummary> = all_sessions
            .iter()
            .filter(|s| s.is_favorite)
            .map(|s| self.session_to_summary(s))
            .collect();
        favorite_sessions.sort_by_key(|item| std::cmp::Reverse(item.last_accessed));

        let stats = SessionStats {
            total_sessions: all_sessions.len(),
            recent_sessions,
            favorite_sessions,
        };

        debug!(
            "Session statistics generated: {} total sessions",
            stats.total_sessions
        );
        Ok(stats)
    }

    /// Generate a unique session ID
    pub fn generate_session_id() -> String {
        format!("session_{}", Uuid::new_v4())
    }

    /// Generate a user-friendly session name based on config
    fn generate_session_name(&self, config: &StorageConfig) -> String {
        match config {
            StorageConfig::R2 {
                account_id,
                bucket_name,
                ..
            } => {
                format!("R2: {}/{}", account_id, bucket_name)
            }
            StorageConfig::S3 {
                endpoint,
                bucket_name,
                ..
            } => {
                let host = endpoint
                    .strip_prefix("https://")
                    .or_else(|| endpoint.strip_prefix("http://"))
                    .unwrap_or(endpoint);
                format!("S3: {}/{}", host, bucket_name)
            }
        }
    }

    /// Convert session data to summary
    fn session_to_summary(&self, session: &SessionData) -> SessionSummary {
        let provider_type = match &session.config {
            StorageConfig::R2 { .. } => "Cloudflare R2".to_string(),
            StorageConfig::S3 { .. } => "S3 Compatible".to_string(),
        };

        SessionSummary {
            id: session.id.clone(),
            name: session.name.clone(),
            provider_type,
            last_accessed: session.last_accessed,
            access_count: session.access_count,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp_store() -> (SessionStore, PathBuf) {
        let dir = std::env::temp_dir().join(format!("r2browser-session-test-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).expect("create temp test dir");
        let storage_path = dir.join("encrypted_storage.json");
        let secure_storage =
            SecureStorage::for_test(storage_path).expect("initialize test secure storage");
        (SessionStore { secure_storage }, dir)
    }

    fn r2_config(bucket: &str) -> StorageConfig {
        StorageConfig::R2 {
            account_id: "acct-123".to_string(),
            access_key_id: "key-id".to_string(),
            secret_access_key: "secret-key".to_string(),
            bucket_name: bucket.to_string(),
        }
    }

    #[test]
    fn save_session_updates_auto_generated_name_and_preserves_custom_name() {
        let (store, dir) = temp_store();
        let session_id = "session_edit_test";

        store
            .save_session(session_id, r2_config("bucket-a"))
            .expect("create session");
        assert_eq!(
            store.get_session_data(session_id).unwrap().name,
            "R2: acct-123/bucket-a"
        );

        // Editing bucket updates auto-generated name
        store
            .save_session(session_id, r2_config("bucket-b"))
            .expect("update bucket");
        assert_eq!(
            store.get_session_data(session_id).unwrap().name,
            "R2: acct-123/bucket-b"
        );

        // Switching to S3 updates auto-generated name
        store
            .save_session(
                session_id,
                StorageConfig::S3 {
                    endpoint: "https://s3.example.com".to_string(),
                    region: "us-east-1".to_string(),
                    access_key_id: "key-id".to_string(),
                    secret_access_key: "secret-key".to_string(),
                    bucket_name: "bucket-c".to_string(),
                    force_path_style: Some(false),
                },
            )
            .expect("switch to s3");
        assert_eq!(
            store.get_session_data(session_id).unwrap().name,
            "S3: s3.example.com/bucket-c"
        );

        // Custom names set by metadata update are preserved across config edits
        store
            .update_session_metadata(session_id, Some("Production Assets".to_string()), None, None)
            .expect("set custom name");
        store
            .save_session(session_id, r2_config("bucket-d"))
            .expect("update config with custom name");
        assert_eq!(
            store.get_session_data(session_id).unwrap().name,
            "Production Assets"
        );

        let _ = std::fs::remove_dir_all(dir);
    }
}
