---
title: 数据与隐私
description: 了解连接、传输和版本检查涉及的数据存储与网络请求。
image: /screens/zh-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
---

## 连接与传输

桌面应用直接连接到你配置的存储服务，在本地使用 AES-GCM 加密凭据，并用 RSA 保护数据密钥。启用 iCloud Drive 存储后，加密配置可在设备间同步。请保护系统账户和备份。本地加密无法防范已控制当前登录账户的人员。

传输记录可能包含本地路径和对象名。请妥善保管导出的设置、临时预览链接和诊断文件。

## 官网与版本分发

本站截图使用示例数据，文档搜索在浏览器内完成，无需存储桶密钥。官网通过 Cloudflare Worker 请求公开版本信息。下载链接和桌面应用的更新检查会访问 GitHub。相关服务会收到包含 IP 地址的网络请求。

反馈问题前，请删除访问密钥、账户标识、路径、对象名和签名链接。敏感问题参见[安全报告说明](https://github.com/backrunner/r2browser/blob/main/SECURITY.md)。
