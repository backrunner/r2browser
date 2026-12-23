---
title: R2 与 S3 连接
description: 选择适合存储桶的账户、端点和寻址方式。
image: /screens/zh-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
order: 2
---

## Cloudflare R2

分别填写账户 ID 和存储桶名称。R2 Browser 使用 `https://<account-id>.r2.cloudflarestorage.com`，区域为 `auto`。对象操作使用 S3 访问密钥对。

Cloudflare 配置文件可以列出存储桶，需要 **ListBuckets** 权限。如果密钥仅能访问单个桶，请直接按名称建立连接。

## S3 兼容服务

填写不含桶名的服务端点。例如 AWS S3 在 `us-west-2` 区域的端点为 `https://s3.us-west-2.amazonaws.com`，区域填写 `us-west-2`。自建 MinIO 请使用服务器的 S3 端点和配置的区域。

当服务要求 `host/bucket/key` 格式，或 DNS 不支持存储桶子域名时，启用**强制使用路径风格 URL**。修改端点后重新测试。

## 排查连接失败

在服务商控制台核对区域、桶名和权限。反馈问题时请删除凭据和签名链接。了解[配置数据存放位置](/zh/privacy)。
