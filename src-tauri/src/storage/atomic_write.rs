use anyhow::{Context, Result};
use std::{fs, io::Write, path::Path};

/// Write in the destination directory, flush, then atomically replace the file.
/// Never delete the existing destination when replacement fails.
pub(crate) fn atomic_write(path: &Path, data: &[u8]) -> Result<()> {
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    fs::create_dir_all(parent).context("Failed to create storage directory")?;
    let mut temp = tempfile::NamedTempFile::new_in(parent)
        .context("Failed to create temporary storage file")?;
    temp.write_all(data)
        .context("Failed to write storage data")?;
    temp.as_file()
        .sync_all()
        .context("Failed to sync storage data")?;
    temp.persist(path)
        .map_err(|_| anyhow::anyhow!("Failed to replace storage file"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replaces_existing_file_and_cleans_failed_temporary_files() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let path = dir.path().join("record");
        atomic_write(&path, b"old")?;
        atomic_write(&path, b"new")?;
        assert_eq!(fs::read(&path)?, b"new");
        let destination = dir.path().join("directory");
        fs::create_dir(&destination)?;
        assert!(atomic_write(&destination, b"blocked").is_err());
        assert!(destination.is_dir());
        assert_eq!(fs::read_dir(dir.path())?.count(), 2);
        Ok(())
    }
}
