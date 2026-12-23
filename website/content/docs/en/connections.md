---
title: R2 and S3 connections
description: Choose the right account, endpoint and addressing style for your bucket.
image: /screens/en-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
order: 2
---

## Cloudflare R2

Copy your account ID and the bucket name separately. R2 Browser uses `https://<account-id>.r2.cloudflarestorage.com` and region `auto`. Use the S3 access key pair for object operations.

A Cloudflare profile lets you discover buckets. Listing buckets needs **ListBuckets** permission. If your keys only permit access to one bucket, create a connection to it by name instead.

## S3 compatible services

Use the service endpoint, without the bucket suffix. For example, an AWS S3 bucket in `us-west-2` uses `https://s3.us-west-2.amazonaws.com` with region `us-west-2`. For a private MinIO installation, use your server's S3 endpoint and configured region.

Enable **Force Path Style** if the server expects `host/bucket/key` or your DNS does not support bucket subdomains. Retest after changing the endpoint.

## Troubleshooting

If testing fails, compare the region, bucket spelling and permissions with the provider console. Never include credentials or signed URLs in a report. Learn [where settings are stored](/privacy).
