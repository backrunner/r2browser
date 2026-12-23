---
title: 安装与更新
description: 选择安装包、校验下载文件，并在稳定版和测试版渠道之间切换。
image: /screens/zh-share.png
imageWidth: 1200
imageHeight: 630
imageType: image/png
order: 5
---

## 选择安装包

打开[下载列表](/zh#下载)。每个安装包都指向 GitHub 上对应的版本。

- **macOS** — 在“关于本机”中确认是 Apple 芯片还是 Intel。打开对应的 DMG，把 R2 Browser 拖到“应用程序”。
- **Windows x64** — 运行 EXE 安装程序。当前安装包没有 Authenticode 签名，系统可能提示发布者未知。
- **Linux x64** — 给 AppImage 添加执行权限后运行，或通过包管理器安装 DEB、RPM。后两者需手动下载相同格式的新包进行升级。

## 校验下载

打开同一版本的**校验文件**，找到与安装包完全相同的文件名。将下方 `FILE` 替换为下载路径，运行对应系统的命令并对比 SHA-256 值。如果不一致，请丢弃该文件。

```sh
# macOS
shasum -a 256 "FILE"
# Linux
sha256sum "FILE"
# Windows PowerShell
Get-FileHash -Algorithm SHA256 "FILE"
```

## 更新渠道

**稳定版**接收更新的正式版本。**测试版**接收更新的测试版本和正式版本。两个渠道共享配置。首次安装时默认跟随安装包版本，之后优先使用已保存的偏好。切回稳定版后，应用会等待更高的正式版本。

主窗口启动后会自动检查，也可以在**设置 → 关于 → 检查更新**中重试。如果渠道还没有公开版本，检查可能失败。确认安装并重启前，请先暂停所有窗口的传输。应用会在安装前验证更新包签名。
