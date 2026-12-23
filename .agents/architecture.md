# Module Architecture

## 顶层结构

```text
src/
  components/
  hooks/
  i18n/
  lib/
  pages/
  providers/
  stores/
  styles/
  types/
src-tauri/
  capabilities/
  gen/schemas/
  src/
    clients/
    commands/
    logging/
    security/
    storage/
```

## 前端入口

- `src/main.tsx` 初始化 React、主题和 i18n，并禁用浏览器默认右键菜单。
- `src/App.tsx` 负责路由、标题栏、多标签桥接、更新弹窗和全局错误边界。
- 页面路由：
  - `/`: `WelcomePage`
  - `/manager/:sessionId`: `FileManagerPage`

## 前端状态

### `src/stores/app-store.ts`

职责：

- 应用初始化。
- 会话、profile、bucket、文件列表状态。
- 当前路径、选择、搜索、排序和视图模式。
- 上传/下载任务桥接。
- 剪贴板和 undo/redo。

约束：

- Zustand persist 只保存 UI 偏好。
- 不在浏览器 storage 中保存凭据、会话配置或对象数据。
- 调用 Tauri command 时，参数名必须匹配 Rust command 的 camelCase 映射。

### `src/stores/tab-store.ts`

职责：

- 窗口内标签状态。
- active tab、tab 路径、tab 重排。
- 与 `use-tab-manager`、`tab-sync` 配合实现多窗口。
- `tab-sync` 传递连接 ID、标签 ID 与路径，目标接收后 ACK；源窗口在确认后移除标签。
- `use-app-sync` 同步 session/profile/storage 变更和 UI 偏好，处理窗口关闭保护；`TransferTasks` 位于公共标题栏。
- `shared-preferences-storage` 合并本窗口修改的偏好字段，避免任务进度写入覆盖其他窗口的新偏好。

### `src/stores/preferences-store.ts`

职责：

- 下载目录、更新通道、iCloud sync 等用户偏好。
- 偏好可以持久化到前端 storage，但涉及系统路径时日志仍要脱敏。

## 前端组件边界

- `components/ui`: shadcn/Radix 风格基础组件，只做通用 UI，不调用业务 store。
- `components/layout`: 标题栏、标签栏、拆分视图等壳层组件。
- `components/welcome`: profile、bucket、session 表单和列表。
- `components/file-explorer`: 文件列表、虚拟列表、右键菜单、搜索过滤、排序控制。
- `components/dialogs`: 上传、预览、重命名、删除、设置、CORS、冲突处理等 modal。
- 设置中的项目链接通过 `open_project_website` Rust command 打开，固定目标仅限中英文官网和 GitHub 仓库，默认打开仓库；前端不能传入任意 URL，不增加通用 shell 权限。

## 文件列表数据流

```text
FileManagerPage
  -> useAppStore.navigateToPath/loadFiles
  -> Tauri list_objects
  -> StorageService
  -> AwsS3Client.list_objects
  -> FileManagerPage filters/sorts
  -> FileList / VirtualFileList
```

列表转换规则：

- `common_prefixes` 转换为 folder item。
- `objects` 转换为 file item。
- `.folder` 占位对象过滤。
- 合并分页结果时以 key 去重；逐页发布结果，拒绝缺失或重复 continuation token，过期请求不得更新当前目录。
- 大列表和网格都虚拟渲染，选择结果缓存；组件订阅所需 Zustand 字段，任务进度不触发整个页面重绘。

## 上传数据流

```text
DOM/Tauri file drop or upload dialog
  -> app-store enqueueUploads/enqueueUploadsFromPaths
  -> backend task store create/update
  -> upload_object_with_progress
  -> StorageService.upload_file_with_progress
  -> AwsS3Client multipart or put_object
  -> upload_progress/multipart_progress events
  -> app-store task state
```

注意：

- OS 路径上传统一走后端文件流（包括 S3），不经 Webview 全量读取或浏览器 CORS；不要把完整路径写入普通日志。
- Browser `File` 上传使用 `browser://` 标记路径，必要时读入 bytes 后调用后端。
- `task-limiter` 按用户偏好限制上传/下载并发；新任务与恢复任务使用同一队列，失败必须释放槽位。
- 原生路径上传拒绝覆盖同名目标；需覆盖时使用上传对话框处理冲突。
- multipart 进度持久化 `upload_id`、part number、completed parts、uploaded size 和源文件长度/mtime；恢复及完成前校验源文件，拒绝混合不同版本。
- 原生传输由 `aws_s3_client` 直接保存 checkpoint，再发送窗口范围的进度事件；前端只更新展示。浏览器 XHR 上传仍由前端保存进度。

## 下载数据流

```text
FileContextMenu / toolbar
  -> app-store downloadFile
  -> download_object_with_progress
  -> AwsS3Client ranged get_object
  -> download_progress event
  -> task store
```

下载恢复规则：

- 恢复时从本地长度与持久化进度的较小值继续 range request；后端截断未确认尾部，校验 range 长度并用持久化 ETag 防止跨进程恢复混入变化后的对象；旧任务没有 ETag 时拒绝部分续传。
- 新下载使用 create；恢复下载以可写模式打开，校验和截断后 seek 到续传位置，避免 Windows 的仅追加句柄无法截断文件。
- 任务取消和暂停在 `transfer_control` 中按 task id 和 generation 管理。
- `TaskTransferGuard` 防止重复执行及同一本地路径并发写入，离开作用域后释放 generation；`TaskStoreState` 保存窗口归属，关闭前检查任务，销毁后释放 owner。
- 更新器按窗口保存待安装版本，校验版本与通道；安装与任务创建通过共享锁协调。

## Tauri 后端

### `src-tauri/src/main.rs`

职责：

- 注册 Tauri commands。
- 管理 `SessionStore`、`ProfileStore`、`TaskStore`、`ServiceCache`。
- 窗口 drag/drop 事件转发到前端。

约束：

- commands 返回 `Result<T, String>` 给前端；内部错误类型保留在模块内。
- 缓存的 `StorageService` 在 session/profile 配置变化后必须失效。
- 不在 command 层记录凭据、完整本地路径或预签名 URL。

### `src-tauri/src/clients`

- `storage_service.rs`: provider-neutral facade。
- `aws_s3_client.rs`: AWS SDK S3/R2 实现，包含分页、对象操作、multipart、预签名 URL。
- `cloudflare_r2_client.rs`: 账号级 R2 bucket/CORS 操作。

### `src-tauri/src/storage`

- `secure_storage.rs`: 加密 JSON 存储，进程内锁覆盖读改写；批量读取使用同一快照。仅 NotFound 表示空存储，损坏文件报错并保留。
- `atomic_write.rs`: 同目录临时文件、sync 和原子替换；替换失败不删除旧文件。
- `session_store.rs`: session 元数据和 encrypted config。
- `profile_store.rs`: Cloudflare profile。
- `task_store.rs`: 上传/下载任务持久化。

### `src-tauri/src/security`

- `key_manager.rs`: RSA key pair 生成、加载、迁移、本地/iCloud 存储路径。
- `encryption.rs`: AES-GCM 加密数据，RSA 加密 AES key。

加密格式：

```json
{
  "encrypted_key": "base64 RSA-encrypted AES key",
  "nonce": "base64 AES-GCM nonce",
  "ciphertext": "base64 AES-GCM ciphertext"
}
```

## 配置和权限

- `src-tauri/tauri.conf.json`: 窗口、bundle、updater 配置。
- `src-tauri/capabilities/default.json`: Webview 权限。新增插件或文件访问能力时必须同步更新。
- `src-tauri/gen/schemas`: Tauri 生成 schema，依赖升级后可能变化；如果已被跟踪，变更应随升级提交。

## 构建和发布架构

- `pnpm run build`: TypeScript check + Vite frontend build。
- `pnpm tauri build`: Tauri release build。
- `.github/workflows/build.yml`: push/PR CI。
- `.github/workflows/release.yml`: 标签触发公开发布，手动运行可从固定分支 commit 生成签名安装包草稿。
- `scripts/release.mjs`: 四份版本同步（含 Cargo.lock）、dry-run、checks、commit、tag、atomic push。
- `scripts/release-utils.mjs` / `validate-release.mjs`: stable/beta SemVer 与版本、清单验证。
- `scripts/prepare-release-artifacts.mjs`: 从每个平台的实际安装包与签名生成清单，按 target 命名防止架构覆盖。
- `scripts/merge-updater-manifest.mjs`: 合并并要求四个平台齐全。
- `scripts/publish-release.mjs`: minisign 验签、SHA256SUMS、draft 上传验证、公开版本 Release 与单调推进渠道。
- `docs/releases.md`: secrets、首发与升级验收。workflow 固定标签 commit，所有发布串行；机器指针始终 prerelease 且不是 Latest。
- 前端编译注入 `__APP_VERSION__` 决定默认更新渠道；hook 防止过期检查、重复安装与安装完成状态丢失。公共标题栏设置使用 App 中的更新器实例。

## 传输与持久化一致性

- 跨会话复制直接桥接 SDK 响应流；超过 5 GiB 使用目标 multipart，不把对象整体读入内存。每段读取绑定源 ETag，移动仅条件删除原版本。
- 目标写入使用不存在条件，R2 小对象服务端复制使用其 `cf-copy-destination-if-none-match` 扩展；R2 大对象采用条件 GET 流式中转，避免不支持源条件的 UploadPartCopy。
- 本地/iCloud 切换先迁移再保存偏好，成功后递增存储 generation，旧 store 拒绝读写；不将一套存储的密文与另一套密钥补齐混用。进程内互斥不能替代 iCloud 多设备冲突解决。
- 日志使用有界队列和滚动文件数量上限；main 持有 worker guards，正常退出刷新，不通过泄漏 guard 维持后台线程。

第二轮审查补充：传输 admission 通过 `TransferRequest` 与持久化 TaskType 核对连接/key/路径/方向，检查任务状态及安装互斥后才生成 lease；任务删除持有相同 store 锁。Failed 任务纳入恢复；未知读取错误保留窗口保护。偏好 merge 使用字段白名单和类型/范围校验。文件操作弹窗核对连接、目录和配置 revision；新建目录撤销仅删除 `.folder`。下载验证 HTTP range headers 并限制实际读取字节数。

## 官网

`website/` 是部署在 `r2browser.pwp.sh` 的独立 Svedocs 静态站点。截图脚本直接加载桌面端 `dist/`，只模拟 IPC 并拦截外部请求，官网只分发生成的图片。根页和 catch-all 共用 Site、DocsApp 与 landing 插槽。Cloudflare Worker 仅接管 `GET /api/releases`，通过 `catalog.ts` 读取公开渠道和版本资产，使用 `scripts/release-contract.mjs` 与发版脚本共享平台、版本和文件名校验。浏览器直接从 GitHub 下载。客户端不依赖站点可用性。Linux 手动更新命令 `open_update_release` 仅根据当前窗口待更新版本拼出固定仓库页面，不接受外部 URL。
