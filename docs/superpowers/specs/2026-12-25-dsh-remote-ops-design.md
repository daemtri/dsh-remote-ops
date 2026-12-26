# DSH Remote Ops 设计

日期：2026-12-25
状态：按用户直接指示实施
参考：`D:\Workspace\opencode-remote-ops`（opencode v2 插件 0.7.0）

## 目标

把 OpenCode 的 `opencode-remote-ops` 插件迁移为可安装的 DeepSeek Harness（DSH）插件，提供：

- 13 个模型工具：`remote_list_connections`、`ssh_exec`、`ssh_upload`、`ssh_download`、`db_query`、`db_schema`、`redis_command`、`s3_list`、`s3_stat`、`s3_read`、`s3_write`、`s3_delete`、`s3_presign`。
- 五类连接：SSH、MySQL、PostgreSQL、Redis、S3；连接元数据可持久化，凭据不进入元数据、审计、日志或工具输出。
- 写操作确认：只读连接直接拒绝写操作；按全局/连接策略对写操作或全部操作进行人工确认或 DSH 默认模型预审，自动预审不确定时升级为人工确认。人工确认接入 DSH 原生 `ctx.approval.request` 授权与弹窗。
- DSH 原生 `Remote Ops` 右侧栏标签页：停留在当前会话旁边，提供连接管理、连接测试、操作流、设置，以及审计持久化与导出；人工授权使用 DSH 原生授权卡片。
- 审计：最多保存最新 500 条，输出摘要默认脱敏且最多 2000 字符。

## 与 OpenCode 版本的差异

| 领域 | OpenCode 参考实现 | DSH 版本 |
|---|---|---|
| 运行时 | Bun（`Bun.SQL`、`Bun.RedisClient`、`Bun.S3Client`） | DSH 桌面 Host 的 Node 24；使用 `ssh2`、`mysql2`、`pg`、`redis`、AWS SDK v3 |
| 凭据 | OS keychain | DSH `ctx.credentials` 凭据记录（文件存储由 DSH 管理，不是 OS keychain） |
| 元数据 | OpenCode Store | `$DSH_HOME/remote-ops/state.json`（仅元数据/设置/审计；原子写入） |
| 通信 | OpenCode RPC 轮询 | DSH Host 精确 HTTP 路由 `/api/remote-ops`，受现有 DSH 页面认证保护 |
| 界面 | OpenCode 右侧插件面板 | DSH 右侧栏标签页（`sidebarRightTabs` + `sidebar.right.pane.tab`），由会话头部按钮和右侧栏引导页打开；人工授权使用 DSH 原生授权卡片 |
| 自动审批模型 | OpenCode 模型选择器 | DSH 当前默认模型（`agentDefaultModel` + `llm`）；不可用或结果不合法则升级人工 |
| 多会话 | GUI 轮询领取任务 | 工具在 Host 进程内直接执行；操作保存在 Host 内存中，待确认请求由 DSH `approval` 服务与原生 answerer 管理 |

## 架构

- `index.js`：DSH Host 入口，注入 `tools` 与 `credentials`，注册工具和 HTTP 路由。
- `lib/host/service.js`：唯一业务入口。连接/设置/审计持久化、凭证读写、操作生命周期、审批策略、宿主授权请求、测试连接。
- `lib/host/tools.js`：13 个 DSH 工具定义；只做参数边界校验并调用 `RemoteOpsService.executeAction()`，返回 `{ ok, text, status, truncated }`。
- `lib/drivers/`：四类驱动，均支持超时与按 `requestId` 取消。
  - `ssh.js`：复用参考实现的 `ssh2` 驱动（主机密钥 accept-new、exec、SFTP、隧道）。
  - `db.js`：MySQL `mysql2/promise` 与 PostgreSQL `pg`，统一列/行归一化、行数/字符上限、错误脱敏。
  - `redis.js`：`redis` 客户端单命令执行，二进制安全归一化，白名单只读分类。
  - `s3.js`：AWS SDK v3 `S3Client` 与 presigner，显式凭据，禁止环境凭据回退，结果按参考实现归一化。
- `lib/shared/`：从参考插件复用的纯逻辑（MIT）：命令/SQL/Redis 分类、结果格式化、schema SQL、审批提示与解析、脱敏、审计、连接校验。
- `client.js`：浏览器原生模块，注册右侧栏标签类型与页面（`sidebar.right.pane.tab`）和会话头部入口（`conversation.session.header.actions`）；只通过 `fetch('/api/remote-ops')` 操作 Host 服务，不接触凭据存储文件，也不绘制自己的授权弹窗。

## 数据与安全

- `state.json` 仅包含 `connections` 元数据、`settings`、`audit`；不包含任何密码、私钥、Passphrase、Secret Access Key 或 Session Token。
- 每个连接的敏感字段作为一条 DSH 凭据记录保存：键形如 `dsh-remote-ops/connection-<id>`，类型 `grant`，载荷为 JSON 对象。更新时留空的敏感字段保持旧值；删除连接同时删除记录。
- `sanitizeConnection` 白名单保留字段，防止客户端把未知敏感字段写入元数据。
- 工具层不接收凭据；只从 `connectionId` 解析并即时读取凭据。自动连接由每次操作按需建立；数据库/Redis 的 SSH 隧道为单次操作生命周期。
- 只读策略：
  - SSH 命令、SQL、Redis 命令按参考实现的保守分类器判断。
  - SSH 上传、下载、S3 写入/删除始终视为需要确认的写操作；只读连接拒绝上传、写入、删除，允许下载、读取、列出、预签名。
  - 非白名单 Redis 命令视为写/敏感；订阅、阻塞、事务命令直接拒绝。
- 审批：
  - `approvalPolicy(globalApprover, globalScope, connectionScope, operationNeedsApproval)` 与参考实现保持一致。
  - 人工确认调用 DSH `ctx.approval.request({ agent, toolName, callId, reason, displayReason, signal })`；DSH 原生授权卡片和 answerer 给出一次性的 `allowed-once | rejected | cancelled | unavailable`。插件不再保存待确认队列，也没有 `approve` HTTP 动作。
  - 只有 `allowed-once` 继续执行；拒绝、不可用、取消或超时均不执行并写入插件审计。宿主 `never` 策略会直接拒绝而不弹窗；插件超时和取消操作通过 `AbortSignal` 撤销请求。
  - 自动预审调用 DSH 默认模型，只能输出 `approve` 或 `confirm`；任何失败都升级人工，不替用户拒绝。
  - DSH 负责是否询问、answerer 调度、原生授权交互和 DSH 会话审计；非 Auto 会话由插件保留连接审批范围、自动预审和插件超时，插件自动预审直接批准的操作不进入宿主人工询问。DSH 当前会话权限预设为 `auto` 时，原生 Auto review 在工具执行前接管，插件跳过自身自动预审、人工确认和超时，审计来源记为 `dsh-auto`；只读连接限制仍然优先。
- 错误信息移除已知敏感值；审计摘要与命令脱敏；`s3_presign` 的 URL 在工具结果中原样返回，但审计摘要仍脱敏。

## 界面

- 会话头部“Remote Ops”入口 + 右侧栏标签页；右侧栏两个标签依次为操作流（默认）、连接，连接标签页放到最后；顶部设置对话框。
- 连接：搜索、类型筛选、新建/编辑/删除、测试连接；表单按类型显示字段，编辑时敏感字段留空保持原值。
- 操作流：紧凑行显示摘要、状态、连接、耗时与时间；点击任意一行直接展开/收起命令和输出（行内「查看详情/收起详情」按钮保留给键盘操作）；行内右键菜单提供「复制命令」「复制输出」；等待人工授权时只显示操作等待状态，授权信息由 DSH 原生卡片在会话中展示；每行的取消/详情链接放在信息末尾，操作流末尾放置清除已结束、导出审计（JSON）和清空审计（需界面确认）链接。
- 审计：不再单独占用页签，继续后台持久化最新 500 条及脱敏输出摘要；操作流末尾显示已持久化条数，支持导出 JSON 与清空。重启后内存操作流清空，持久化审计仍可导出。
- 人工确认由 DSH 的 `dsh-client-ui-approval` 原生授权卡片接管当前会话 composer；Remote Ops 不注册 `shell.overlay`，也没有头部待确认数量、待确认提示条或自建 `ApprovalCard`。
- 样式仅使用 DSH 主题 tokens（`--dsw-alias-*`），不导入 Harness Client 包。

## 测试与验收

- 单元：分类器、格式化、连接校验、审批解析、存储脱敏、工具注册、凭据/元数据保存删除、只读拒绝、宿主授权允许/拒绝/取消/超时/不可用、自动预审升级、驱动错误脱敏与响应归一化。
- 模拟驱动集成：Host 服务执行 SSH/SQL/Redis/S3 操作，验证结果、审计、取消、连接自动解析。
- 真实依赖：用 fake 客户端测试各 Node 驱动接口；若本机无数据库/Redis 服务，说明仅完成协议库单元与注入测试，不宣称实网端到端验证。
- DSH 实机：安装 bundle，检查 Config/工具列表/客户端 slot，打开面板创建/测试连接（如具备可连服务），确认无控制台 slot 崩溃；做一次 UI 审查。
- 由于当前 profile 没有已知远端凭据，不执行真实远端写操作；所有写操作安全测试使用本地 fake/内存驱动。

## 实施后验证记录

- `npm test`：37 个用例全部通过（含默认 AWS SDK 离线预签名测试、DB/Redis 连接阶段即超时/取消的回归、宿主原生授权结果映射与超时/取消测试、工具层 agent/callId 传递测试、Auto 预设委托与回退测试）。
- 使用真实驱动对本地协议 mock 做冒烟：`ssh2` 完成 probe 与 exec（含非零退出码）；node-redis 完成 PING/GET/SET；AWS SDK v3 完成 list/stat/range-read/write/delete。MySQL/PostgreSQL 仅经注入工厂测试。
- DSH 实机：`plugin_manager install_bundle` 安装本地目录并链接到 desktop profile；修复可选服务读取方式后重新组合，entry `include:remote-ops` 为 `active`；13 个工具出现在 Live Tool 列表；`remote_list_connections` 实机调用成功，并且已通过 SSH 对用户配置的一台测试服务器执行只读测试命令。界面根据用户反馈改为右侧栏：Client 的 `sidebar.right.pane.tab`（key `dsh-remote-ops`）和 `conversation.session.header.actions`（id `remote-ops`）注册为 active；旧 `sidebar.panellist`、`main` 和 `shell.overlay` 注册均已移除。
- 视觉验证：本机 CUA 的 `getApp` 多次超时，Playwright 新会话被 DSH 登录页以 401 拒绝（未尝试读取或绕过用户凭据）。因此未取得面板截图，未验证真实页面的渲染、明暗主题与交互点击；已通过代码级 UI 审查（由独立 reviewer 子代理完成）检查。
