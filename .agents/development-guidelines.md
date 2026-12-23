# Development Guidelines

## 工具链

- Node.js：CI 使用 Node 24；本地可使用更新版本。
- pnpm：12.14.0，由 `package.json` 的 `packageManager` 统一本地与 CI 版本。
- CI 和发布矩阵统一使用 Bash（Windows 使用 Git Bash），避免 PowerShell 的 pnpm shim 静默退出；检查日志必须包含实际脚本输出。
- Rust：MSRV 1.94.1，由 AWS SDK 直接依赖要求决定。
- Tauri：2.x。
- TypeScript：6.x。
- Vite：8.x。
- React：19.x。

## 常用命令

```bash
pnpm install
pnpm run dev-web
pnpm tauri dev
pnpm run lint
pnpm run check
pnpm run build
pnpm tauri build
cd src-tauri && cargo check
cd src-tauri && cargo test --no-run
```

在 Codex/agent 环境中执行 shell 命令时，遵循全局 RTK 规则，命令前加 `rtk`。

## 依赖升级规则

1. 前端使用 `pnpm up --latest` 或精确包名升级。
2. Rust 直接依赖以 crates.io 当前版本为准；不要盲目套用会降级现有版本的工具输出。
3. 升级后提交：
   - `package.json`
   - `pnpm-lock.yaml`
   - `src-tauri/Cargo.toml`
   - `src-tauri/Cargo.lock`
   - 受影响的源码和 Tauri schema
4. 跑 `pnpm outdated --format json` 和 `pnpm peers check`。
5. 发生 major bump 时，按编译/lint 暴露的问题适配源码，不用 suppress 掩盖真正的 breaking change。
6. TypeScript 保持最新 6.x（当前 6.0.3），不随 `--latest` 升级到 7.x；`pnpm outdated` 仅此项过期属于预期。

## TypeScript/React 规范

- 保持 `strict`。
- 不新增 `any`；必须用 `unknown`、泛型或明确接口。
- React 19 hooks lint 默认可信，除非有明确误报证据。
- 不在 render 阶段读取 mutable ref 的 `.current` 来决定 UI；需要参与渲染的值使用 state。
- 副作用放入 `useEffect` 或事件处理器，避免在组件顶层触发异步动作。
- 回调传给深层组件时优先 `useCallback`，大型派生数据用 `useMemo`。

## Rust 规范

- command 层负责参数转换和错误字符串化，业务错误留在 `StorageError`。
- 使用 `?` 和 typed errors，避免新增 `unwrap`/`expect`。已有锁 poisoning 场景优先使用 `unwrap_or_else(|e| e.into_inner())`。
- S3 批量删除必须按 1000 条上限分批。
- 大文件复制必须走 multipart copy 或条件 GET + multipart 流式中转（R2），遵守 5 MiB part 下限和 10,000 parts 上限。
- 新增持久化写入时使用原子写入或明确说明为什么不需要。

## UI 规范

- 保持 shadcn/Radix + Zinc 变量体系，颜色使用 `hsl(var(--...))` 或已有 token。
- 无边框窗口必须保留自定义标题栏和窗口控制。
- 标题栏可拖拽区使用 `-webkit-app-region: drag`，按钮和输入使用 `no-drag`。
- 操作按钮优先使用图标，必要时加简短文本和 tooltip/title。
- 不做营销式 landing page；第一屏服务于实际连接和文件管理。
- 卡片用于列表项、弹窗或明确 framed tool，不把页面区块层层包卡片。
- 文字必须在窄屏和长文件名下可截断或换行，不允许溢出破坏布局。

## 安全和隐私

- 不记录凭据、token、authorization、secret、预签名 URL。
- 对象 key、本地路径、任务 id、bucket 名称按敏感元数据处理，日志优先记录计数、文件扩展名或脱敏 basename。
- 前端 logger 的 metadata 会脱敏，但不要把敏感信息拼进 message。
- 后端 tracing 也要遵守同样规则，尤其是 `debug!` 和 `error!`。
- 加密存储变更必须验证旧数据可继续解密，除非明确做迁移。

## 性能规范

- 大列表必须使用虚拟滚动。
- 文件列表分页加载，不一次性拉取全 bucket，除非执行明确的批量 prefix 操作。
- 搜索过滤在前端进行时，避免在 render 中重复构造昂贵结构。
- 上传/下载进度事件应节流或保持轻量，避免高频状态写入拖慢 UI。

## 测试和验证

多窗口、发布脚本与更新器回归使用 `pnpm run test`：通过独立 JS 模块环境、真实 Zustand store/hook 与模拟 Tauri IPC 检查状态竞态。Rust `cargo test` 覆盖传输互斥与任务归属。模拟测试不能替代各平台原生窗口、系统拖放和真实 S3 传输验证。

提交前推荐顺序：

```bash
pnpm run lint
pnpm run check
pnpm run build
cd src-tauri && cargo check
cd src-tauri && cargo test --no-run
pnpm peers check
pnpm outdated --format json
git diff --check
```

如果某个命令无法运行，提交或 PR 描述必须说明原因和残余风险。

## 文档维护

- 改动需求或行为时更新 `.agents/requirements.md`。
- 改动模块边界或数据流时更新 `.agents/architecture.md`。
- 改动工具链、CI、验证命令时更新 `.agents/development-guidelines.md` 和 `.agents/git-rules.md`。

发布工作流和脚本改动需要运行 `actionlint`、`pnpm run test`，并使用 `release --dry-run` 验证不会产生发布副作用。发布规则详见 `docs/releases.md`。安全审查使用 `pnpm audit --prod` 与 `cargo audit`，已知未解决项必须记录于 SECURITY.md，不以构建通过代替安全验收。默认 S3 HTTPS client 使用当前 SDK 的 `default-https-client`；不要重新启用引入旧 hyper/rustls 的 `rustls` 特性。

工程回归包含队列并发调整、预览实际字节限制、分页和会话竞态、脚本失败退出、原子写入、密钥初始化与迁移、断点源文件一致性以及真实 SDK 对本地 HTTP fixture 的条件请求。浏览器 10,000 条合成对象验证只能证明 UI 路径可用，不能作为远端存储吞吐或原生 Webview 性能认证。

官网使用独立的 `website/pnpm-lock.yaml`。在 `website/` 运行 `pnpm install --frozen-lockfile`、`pnpm run deploy:check` 和 `pnpm run test:browser`。首次测试安装 `pnpm exec playwright install --only-shell chromium`。下载数据的单元和浏览器测试使用模拟上游，公开发行物可用 `pnpm run verify:downloads` 下载并验签，需要 minisign。桌面 UI 变更后用 `pnpm run capture:app` 更新中英文及明暗主题截图，核对后与源码一起提交。根目录 ESLint 仅覆盖桌面项目。
