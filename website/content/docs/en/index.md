---
title: Connect your first bucket
navTitle: Get started
description: Install R2 Browser and try a read-only connection before moving any data.
image: /screens/en-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
order: 1
---

## Install the app

[Choose a download](/#download) for your system. A version ending in `-beta.N` is a prerelease. Start with a test bucket and keep a separate backup. See [installation and updates](/docs/updates) for package formats and verification.

## Open a connection

1. Choose **New Connection**. Select **Cloudflare R2** or **S3 Compatible**.
2. Give the connection a recognizable name. Enter the bucket, access key ID and secret access key. Use keys with just the permissions you need.
3. For R2, enter your account ID. For S3, use the endpoint and region supplied by your provider. See [connection examples](/docs/connections).
4. Choose **Test Connection**, then save and connect. A successful listing does not guarantee permission to write or delete objects.

## Try a preview

Open a folder and double-click a small image or text file. Use **Backspace** to go up a level. When you are ready to write, upload a small disposable file and check it in the [task panel](/docs/transfers).
