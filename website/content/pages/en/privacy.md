---
title: Data and privacy
description: Where connections, transfers and update checks send or store information.
image: /screens/en-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
---

## Connections and transfers

The desktop app connects to your configured storage endpoint. It stores saved credentials locally using AES-GCM with an RSA-protected data key. If you enable iCloud Drive storage, encrypted configuration can sync across your devices. Protect your user account and backups. Local encryption cannot protect against someone who controls your running account.

Transfer records can contain local paths and object names. Treat exported settings, temporary preview links and diagnostic files as sensitive.

## Website and releases

The screenshots use sample data. Documentation search runs in your browser. It never needs your bucket keys. The site requests public release metadata through a Cloudflare Worker. Installer links and desktop update checks contact GitHub. Those services receive network requests including your IP address.

For a bug report, remove access keys, account identifiers, paths, object names and signed URLs. Use the [security reporting instructions](https://github.com/backrunner/r2browser/blob/main/SECURITY.md) for sensitive issues.
