use crate::security::{EncryptedData, EncryptionService, KeyManager};
use crate::types::StorageError;
// Avoid colliding with std::result::Result in public signatures
use anyhow::{Context, Result as AnyResult};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use tracing::{debug, info, warn};

static STORAGE_FILE_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

pub(crate) fn storage_file_lock() -> &'static Mutex<()> {
    STORAGE_FILE_LOCK.get_or_init(|| Mutex::new(()))
}

static STORAGE_GENERATION: AtomicU64 = AtomicU64::new(0);
pub(crate) fn invalidate_storage_instances() {
    STORAGE_GENERATION.fetch_add(1, Ordering::SeqCst);
}

/// Secure storage service for encrypting and persisting application data
#[derive(Clone)]
pub struct SecureStorage {
    storage_path: PathBuf,
    encryption_service: EncryptionService,
    generation: u64,
}

impl SecureStorage {
    /// Initialize secure storage with RSA encryption
    pub fn new() -> std::result::Result<Self, StorageError> {
        let _backend_guard = storage_file_lock()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let key_manager = KeyManager::new().map_err(|e| {
            StorageError::InvalidConfiguration(format!("Failed to initialize key manager: {}", e))
        })?;

        let (public_key, private_key) = key_manager.get_or_create_key_pair().map_err(|e| {
            StorageError::InvalidConfiguration(format!("Failed to get RSA key pair: {}", e))
        })?;

        let encryption_service = EncryptionService::new(public_key, private_key);

        let storage_path = key_manager
            .get_app_data_directory()
            .join("encrypted_storage.json");

        info!("Secure storage initialized");

        Ok(Self {
            storage_path,
            encryption_service,
            generation: STORAGE_GENERATION.load(Ordering::SeqCst),
        })
    }

    #[cfg(test)]
    pub(crate) fn for_test(storage_path: PathBuf) -> AnyResult<Self> {
        use pkcs8::DecodePrivateKey;
        use rsa::{RsaPrivateKey, RsaPublicKey};
        let fixture: serde_json::Value = serde_json::from_str(include_str!(
            "../security/fixtures/legacy-encrypted-data.json"
        ))?;
        let pem = fixture["private_key_pem"]
            .as_str()
            .context("Missing fixture PEM")?;
        let private_key = RsaPrivateKey::from_pkcs8_pem(pem)?;
        Ok(Self {
            storage_path,
            encryption_service: EncryptionService::new(
                RsaPublicKey::from(&private_key),
                private_key,
            ),
            generation: STORAGE_GENERATION.load(Ordering::SeqCst),
        })
    }

    /// Read matching records from one consistent snapshot without parsing the
    /// entire encrypted file again for every record.
    pub fn load_entries<T: for<'de> Deserialize<'de>>(
        &self,
        matches: impl Fn(&str) -> bool,
    ) -> std::result::Result<Vec<T>, StorageError> {
        let _guard = storage_file_lock()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        self.ensure_current_backend()?;
        let entries = self.load_storage_file().map_err(|_| {
            StorageError::OperationFailed("Failed to read encrypted storage".into())
        })?;
        entries
            .into_iter()
            .filter(|(key, _)| matches(key))
            .map(|(_, data)| {
                self.encryption_service.decrypt_json(&data).map_err(|_| {
                    StorageError::OperationFailed(
                        "Failed to decrypt encrypted storage record".into(),
                    )
                })
            })
            .collect()
    }

    fn ensure_current_backend(&self) -> std::result::Result<(), StorageError> {
        if self.generation != STORAGE_GENERATION.load(Ordering::SeqCst) {
            return Err(StorageError::OperationFailed(
                "Storage location changed. Retry the operation.".into(),
            ));
        }
        Ok(())
    }

    /// Save encrypted data to storage
    pub fn save<T: Serialize>(&self, key: &str, data: &T) -> std::result::Result<(), StorageError> {
        debug!("Saving encrypted data for key");

        let _guard = storage_file_lock()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        self.ensure_current_backend()?;

        // Load existing storage or create new
        let mut storage_data = self.load_storage_file().map_err(|_| {
            StorageError::OperationFailed(
                "Cannot read encrypted storage; existing data was preserved".into(),
            )
        })?;

        // Encrypt the data
        let encrypted_data = self
            .encryption_service
            .encrypt_json(data)
            .map_err(|e| StorageError::OperationFailed(format!("Failed to encrypt data: {}", e)))?;

        // Store encrypted data
        storage_data.insert(key.to_string(), encrypted_data);

        // Save to file
        self.save_storage_file(&storage_data).map_err(|e| {
            StorageError::OperationFailed(format!("Failed to save storage file: {}", e))
        })?;

        debug!("Successfully saved encrypted data for key");
        Ok(())
    }

    /// Load and decrypt data from storage
    pub fn load<T: for<'de> Deserialize<'de>>(
        &self,
        key: &str,
    ) -> std::result::Result<T, StorageError> {
        debug!("Loading encrypted data for key");

        let _guard = storage_file_lock()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        self.ensure_current_backend()?;

        let storage_data = self.load_storage_file().map_err(|e| {
            StorageError::OperationFailed(format!("Failed to load storage file: {}", e))
        })?;

        let encrypted_data = storage_data.get(key).ok_or_else(|| {
            StorageError::ObjectNotFound(format!("No data found for key: {}", key))
        })?;

        let decrypted_data = self
            .encryption_service
            .decrypt_json(encrypted_data)
            .map_err(|e| StorageError::OperationFailed(format!("Failed to decrypt data: {}", e)))?;

        debug!("Successfully loaded encrypted data for key");
        Ok(decrypted_data)
    }

    /// Remove data from storage
    pub fn remove(&self, key: &str) -> std::result::Result<(), StorageError> {
        debug!("Removing data for key");

        let _guard = storage_file_lock()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        self.ensure_current_backend()?;

        let mut storage_data = self.load_storage_file().map_err(|e| {
            StorageError::OperationFailed(format!("Failed to load storage file: {}", e))
        })?;

        let removed = storage_data.remove(key).is_some();

        if removed {
            self.save_storage_file(&storage_data).map_err(|e| {
                StorageError::OperationFailed(format!("Failed to save storage file: {}", e))
            })?;
            debug!("Successfully removed data for key");
        } else {
            warn!("No data found to remove for key");
        }

        Ok(())
    }

    /// Atomically read, update, and save a single encrypted entry.
    pub fn update<T, R, F>(&self, key: &str, updater: F) -> std::result::Result<R, StorageError>
    where
        T: Serialize + for<'de> Deserialize<'de>,
        F: FnOnce(Option<T>) -> std::result::Result<(Option<T>, R), StorageError>,
    {
        debug!("Updating encrypted data for key");

        let _guard = storage_file_lock()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        self.ensure_current_backend()?;
        let mut storage_data = self.load_storage_file().map_err(|_| {
            StorageError::OperationFailed(
                "Cannot read encrypted storage; existing data was preserved".into(),
            )
        })?;

        let current = match storage_data.get(key) {
            Some(encrypted_data) => Some(
                self.encryption_service
                    .decrypt_json(encrypted_data)
                    .map_err(|e| {
                        StorageError::OperationFailed(format!("Failed to decrypt data: {}", e))
                    })?,
            ),
            None => None,
        };

        let (updated, result) = updater(current)?;

        if let Some(data) = updated {
            let encrypted_data = self.encryption_service.encrypt_json(&data).map_err(|e| {
                StorageError::OperationFailed(format!("Failed to encrypt data: {}", e))
            })?;
            storage_data.insert(key.to_string(), encrypted_data);
        } else {
            storage_data.remove(key);
        }

        self.save_storage_file(&storage_data).map_err(|e| {
            StorageError::OperationFailed(format!("Failed to save storage file: {}", e))
        })?;

        debug!("Successfully updated encrypted data for key");
        Ok(result)
    }

    /// List all keys in storage
    pub fn list_keys(&self) -> std::result::Result<Vec<String>, StorageError> {
        let _guard = storage_file_lock()
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        self.ensure_current_backend()?;

        let storage_data = self.load_storage_file().map_err(|e| {
            StorageError::OperationFailed(format!("Failed to load storage file: {}", e))
        })?;

        Ok(storage_data.keys().cloned().collect())
    }

    /// Load storage data from file
    fn load_storage_file(&self) -> AnyResult<HashMap<String, EncryptedData>> {
        let file_content = match fs::read_to_string(&self.storage_path) {
            Ok(content) => content,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(HashMap::new()),
            Err(_) => anyhow::bail!("Failed to read encrypted storage"),
        };

        let storage_data: HashMap<String, EncryptedData> =
            serde_json::from_str(&file_content).context("Failed to parse storage file JSON")?;

        debug!("Loaded storage file with {} entries", storage_data.len());
        Ok(storage_data)
    }

    /// Save storage data to file
    fn save_storage_file(&self, storage_data: &HashMap<String, EncryptedData>) -> AnyResult<()> {
        // Ensure the parent directory exists
        if let Some(parent) = self.storage_path.parent() {
            fs::create_dir_all(parent)
                .with_context(|| format!("Failed to create storage directory: {:?}", parent))?;
        }

        let file_content = serde_json::to_string_pretty(storage_data)
            .context("Failed to serialize storage data to JSON")?;

        super::atomic_write::atomic_write(&self.storage_path, file_content.as_bytes())?;

        debug!("Saved storage file with {} entries", storage_data.len());
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stale_backend_instances_cannot_write_after_storage_switch() -> AnyResult<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("encrypted.json");
        let mut storage = SecureStorage::for_test(path.clone())?;
        storage.save("existing", &42)?;
        let before = fs::read(&path)?;
        storage.generation = storage.generation.wrapping_sub(1);
        assert!(storage.save("late", &100).is_err());
        assert_eq!(fs::read(path)?, before);
        Ok(())
    }

    #[test]
    fn corrupt_storage_is_never_overwritten() -> AnyResult<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("encrypted.json");
        let storage = SecureStorage::for_test(path.clone())?;
        for original in ["{truncated", "", "   "] {
            fs::write(&path, original)?;
            assert!(storage.save("new", &42).is_err());
            assert!(storage
                .update::<u32, _, _>("new", |_| Ok((Some(42), ())))
                .is_err());
            assert_eq!(fs::read_to_string(&path)?, original);
        }
        Ok(())
    }

    #[test]
    fn concurrent_updates_preserve_other_records() -> AnyResult<()> {
        let dir = tempfile::tempdir()?;
        let storage = SecureStorage::for_test(dir.path().join("encrypted.json"))?;
        storage.save("count", &0u32)?;
        let threads: Vec<_> = (0..4)
            .map(|_| {
                let storage = storage.clone();
                std::thread::spawn(move || -> std::result::Result<(), StorageError> {
                    for _ in 0..5 {
                        storage.update::<u32, _, _>("count", |value| {
                            Ok((Some(value.unwrap_or(0) + 1), ()))
                        })?;
                    }
                    Ok(())
                })
            })
            .collect();
        for thread in threads {
            thread
                .join()
                .map_err(|_| anyhow::anyhow!("worker panicked"))??;
        }
        storage.save("other", &"record")?;
        assert_eq!(storage.load::<u32>("count")?, 20);
        assert_eq!(storage.load::<String>("other")?, "record");
        Ok(())
    }
}
