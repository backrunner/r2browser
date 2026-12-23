---
title: 连接第一个存储桶
navTitle: 快速上手
description: 安装 R2 Browser，先用只读连接熟悉文件管理器。
image: /screens/zh-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
order: 1
---

## 安装应用

[选择安装包](/zh#下载)。版本末尾的 `-beta.N` 表示测试版。建议先使用测试桶，并单独保留备份。[安装与更新](/docs/zh/updates)介绍了安装包格式和校验方法。

## 建立连接

1. 打开**新建连接**，选择 **Cloudflare R2** 或 **S3 兼容存储**。
2. 给连接起一个容易区分的名字，填写存储桶名称、访问密钥 ID 和秘密访问密钥。仅授予需要的权限。
3. R2 填写账户 ID。S3 填写服务商提供的端点与区域。参见[连接示例](/docs/zh/connections)。
4. 点击**测试连接**，成功后选择**保存并连接**。能列出文件不代表有写入或删除权限。

## 试用预览

双击进入文件夹，打开小图片或文本文件。按 **Backspace** 返回上级目录。有写入权限后，可以上传一个小的测试文件，在[任务面板](/docs/zh/transfers)中查看进度。
