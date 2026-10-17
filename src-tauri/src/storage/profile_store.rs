use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::result::Result as StdResult;

use crate::storage::SecureStorage;
use crate::types::StorageError;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloudflareProfile {
    pub id: String,
    pub name: String,
    pub account_id: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub created_at: String,
    pub last_used: String,
}

/// Profile store for managing Cloudflare R2 profiles
#[derive(Clone)]
pub struct ProfileStore {
    secure_storage: SecureStorage,
}

const PROFILES_KEY: &str = "cloudflare_profiles";

impl ProfileStore {
    pub fn new() -> StdResult<Self, StorageError> {
        let secure_storage = SecureStorage::new()?;
        Ok(Self { secure_storage })
    }

    pub fn get_profiles(&self) -> StdResult<HashMap<String, CloudflareProfile>, StorageError> {
        match self.secure_storage.load(PROFILES_KEY) {
            Ok(profiles) => Ok(profiles),
            Err(StorageError::ObjectNotFound(_)) => Ok(HashMap::new()),
            Err(error) => Err(error),
        }
    }

    pub fn create_profile(
        &self,
        name: String,
        account_id: String,
        access_key_id: String,
        secret_access_key: String,
    ) -> StdResult<String, StorageError> {
        let profile_id = uuid::Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        let profile = CloudflareProfile {
            id: profile_id.clone(),
            name,
            account_id,
            access_key_id,
            secret_access_key,
            created_at: now.clone(),
            last_used: now,
        };

        self.secure_storage
            .update::<HashMap<String, CloudflareProfile>, _, _>(PROFILES_KEY, |existing| {
                let mut profiles = existing.unwrap_or_default();
                profiles.insert(profile_id.clone(), profile);
                Ok((Some(profiles), ()))
            })?;

        Ok(profile_id)
    }

    pub fn update_profile(
        &self,
        profile_id: &str,
        name: Option<String>,
        account_id: Option<String>,
        access_key_id: Option<String>,
        secret_access_key: Option<String>,
    ) -> StdResult<(), StorageError> {
        self.secure_storage
            .update::<HashMap<String, CloudflareProfile>, _, _>(PROFILES_KEY, |existing| {
                let mut profiles = existing.unwrap_or_default();

                let profile = profiles.get_mut(profile_id).ok_or_else(|| {
                    StorageError::InvalidConfiguration(format!("Profile not found: {}", profile_id))
                })?;

                if let Some(name) = name {
                    profile.name = name;
                }
                if let Some(account_id) = account_id {
                    profile.account_id = account_id;
                }
                if let Some(access_key_id) = access_key_id {
                    profile.access_key_id = access_key_id;
                }
                if let Some(secret_access_key) = secret_access_key {
                    profile.secret_access_key = secret_access_key;
                }

                profile.last_used = Utc::now().to_rfc3339();
                Ok((Some(profiles), ()))
            })?;

        Ok(())
    }

    pub fn delete_profile(&self, profile_id: &str) -> StdResult<(), StorageError> {
        self.secure_storage
            .update::<HashMap<String, CloudflareProfile>, _, _>(PROFILES_KEY, |existing| {
                let mut profiles = existing.unwrap_or_default();

                if profiles.remove(profile_id).is_none() {
                    return Err(StorageError::InvalidConfiguration(format!(
                        "Profile not found: {}",
                        profile_id
                    )));
                }

                Ok((Some(profiles), ()))
            })?;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn profile_read_and_update_do_not_hide_corruption() -> anyhow::Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("encrypted.json");
        let secure_storage = SecureStorage::for_test(path.clone())?;
        let store = ProfileStore {
            secure_storage: secure_storage.clone(),
        };
        assert!(store.get_profiles()?.is_empty());
        secure_storage.save(PROFILES_KEY, &"invalid profile schema")?;
        let before = std::fs::read(&path)?;
        assert!(store.get_profiles().is_err());
        assert!(store
            .create_profile(
                "synthetic".into(),
                "account".into(),
                "test-key".into(),
                "test-secret".into()
            )
            .is_err());
        assert_eq!(std::fs::read(path)?, before);
        Ok(())
    }
}
