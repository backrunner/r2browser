---
title: Installation and updates
description: Choose a package, verify your download and switch between stable and beta.
image: /screens/en-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
order: 5
---

## Choose an installer

Use the [download list](/#download). Each package links to a versioned GitHub release.

- **macOS** — Check **About This Mac** for Apple silicon or Intel. Open the matching DMG and drag R2 Browser to Applications.
- **Windows x64** — Run the EXE installer. Windows may display an unknown publisher warning because the installer lacks Authenticode signing.
- **Linux x64** — Make the AppImage executable and run it, or install the DEB or RPM with your package manager. Upgrade DEB and RPM manually with the same package format.

## Verify a download

Open **Checksums** for the same release and find the exact filename. Compare its SHA-256 digest with the result of the command for your system, replacing `FILE` with the downloaded path. If they differ, discard the file.

```sh
# macOS
shasum -a 256 "FILE"
# Linux
sha256sum "FILE"
# Windows PowerShell
Get-FileHash -Algorithm SHA256 "FILE"
```

## Update channels

**Stable** follows newer final versions. **Beta** follows newer betas and newer final releases. Both share settings. A fresh installation follows the installed version by default. Your saved channel takes priority. Returning to stable waits for a newer final release.

The main window checks after launch. Use **Settings → About → Check for Updates** to retry. If a channel has no published release yet, the check may fail. Pause transfers in every window before confirming installation and restart. The app checks the update signature before installation.
