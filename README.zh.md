# dsh-remote-ops

**DeepSeek Harness（DSH）远程运维插件**：在 DSH 原生面板中管理 SSH、MySQL、PostgreSQL、Redis、S3 连接，并让智能体通过 13 个工具执行受控的远程操作。

本项目参考并移植自 OpenCode v2 插件 [`opencode-remote-ops`](https://github.com/daemtri/opencode-remote-ops) 0.7.0；驱动与宿主集成已改为 DSH 的 Node 运行时与凭据/插槽体系（见 [与 OpenCode 版本的差异](#与-opencode-版本的差异)）。

## 功能

- **连接管理**：SSH、MySQL、PostgreSQL、Redis、S3 五类连接；安全的连接元数据存储；搜索与类型筛选；新建/编辑/删除；连接测试；标签、只读标记、按连接的审批范围。
- **13 个 AI 工具**：SSH 命令与 SFTP 文件传输、SQL 查询与表结构查看、Redis 单条命令、S3 列表/元数据/范围读取/写入/删除/预签名。
- **内置 Node 驱动**：`ssh2`、`mysql2`、`pg`、`redis`（node-redis）、AWS SDK v3；不调用 `ssh.exe`、`scp`、`mysql.exe`、`psql`、`redis-cli`、`aws` 或 `mc`。
- **凭据隔离**：密码、私钥、Passphrase、S3 Secret/Session Token 只保存在 DSH `credentials` 的 `grant` 记录中，不进入连接元数据、状态文件、审计、日志、面板快照或工具结果。
- **读写策略**：只读连接直接拒绝写操作；写命令/SQL/Redis 命令、文件上传/下载、S3 写入/删除按审批策略等待确认；SSH 主机密钥使用 `accept-new` 并持久化到插件数据目录的 `known_hosts`。
- **审批**：支持人工确认与自动预审。人工确认使用 **DSH 原生授权卡片**（`ctx.approval.request`），由当前会话的 DSH 审批策略控制：`ask` 交给原生授权弹窗，`never` 直接拒绝；授权仅一次有效。自动预审使用 DSH 当前默认模型，只能输出 `approve` 或 `confirm`，模型不可用、超时或返回无效 JSON 时升级为人工确认。若当前 DSH 会话的权限预设为 **Auto**，则由 DSH 原生 Auto review 在工具执行前接管，插件不再重复自动预审或人工确认（只读连接保护仍然优先）。
- **操作流与审计**：进行中操作可取消；审计仍在后台持久化最新 500 条，默认保存脱敏后的输出摘要（最多 2000 字符）。审计不再单独占用页签，操作流末尾提供「导出审计」（JSON）和确认后的「清空审计」入口；重启后操作流清空，但持久化审计仍可导出。
- **原生 DSH UI**：停在当前会话旁边的 **Remote Ops 右侧栏标签页**（操作流 / 连接，默认显示操作流），使用 `--dsw-alias-*` 主题 token。操作流采用紧凑行显示摘要、状态与时间，**点击任意一行直接展开/收起命令和输出**；行内右键菜单支持**复制命令**和**复制输出**。详情、清除已结束、导出审计和清空审计链接位于条目或列表末尾，「连接」标签页放在最后。会话头部按钮和右侧栏引导页都能打开它。人工授权由 DSH 在当前会话显示原生授权卡片；Remote Ops 不再绘制自己的确认弹窗、待确认提示或 `shell.overlay`。
- **中英双语**：界面跟随 DSH 语言（简体中文 `zh*` / 英文），插件详情提供 `locale/en.json` 与 `locale/zh.json`。

## 支持的连接与工具

| 工具 | 访问 | 说明 |
|---|---|---|
| `remote_list_connections` | 只读 | 列出已保存连接的安全元数据与 `connectionId`。 |
| `ssh_exec` | 读/写 | 在 SSH 连接执行命令。只读命令直接执行，写命令按审批策略确认；`timeoutSec` 1..3600，默认 60。 |
| `ssh_upload` | 写（确认） | 单文件 SFTP 上传；始终需要确认，只读连接直接拒绝；默认超时 300 秒。 |
| `ssh_download` | 读（写本地，确认） | 单文件 SFTP 下载；始终需要确认，只读连接允许；默认超时 300 秒。相对本地路径基于会话工作区解析。 |
| `db_query` | 读/写 | MySQL / PostgreSQL SQL；只读查询直接执行，写 SQL 按审批策略确认；`maxRows` 1..200。 |
| `db_schema` | 只读 | 列出 MySQL / PostgreSQL 表或查看指定表字段。 |
| `redis_command` | 读/写 | 单条 Redis 命令，`args` 为 `[command, ...args]`；白名单只读命令直接执行，其余按审批策略确认；拒绝订阅、阻塞与事务命令。 |
| `s3_list` | 只读 | 列出 S3 Bucket 对象；`prefix`、`maxKeys` 1..200、`startAfter`。 |
| `s3_stat` | 只读 | 对象大小、ETag、Content-Type、最后修改时间。 |
| `s3_read` | 只读 | 范围读取（`offset`、`maxBytes` 1..65536）；有效 UTF-8 返回文本，非 UTF-8 返回最多 256 字节的十六进制预览并标记 `binary`。 |
| `s3_write` | 写（确认） | 写入 UTF-8 文本对象（最多 256K 字符），可选 `contentType`。 |
| `s3_delete` | 写（确认） | 删除单个对象。 |
| `s3_presign` | 只读 | 为 GET/HEAD 生成预签名 URL（默认 GET，`expiresIn` 60..604800 秒，默认 3600）。 |

连接字段：

| 类型 | 主要字段 | 默认端口 |
|---|---|---|
| SSH | 主机、端口、用户名、认证方式（PEM 私钥或密码）、可选私钥口令 | 22 |
| MySQL / PostgreSQL | 数据库主机、端口、数据库名、用户名、密码、可选 SSH 隧道 | 3306 / 5432 |
| Redis | 主机、端口、数据库编号（0..65535，默认 0）、可选用户名、可选密码、可选 SSH 隧道 | 6379 |
| S3 | 可选 Endpoint、Region（默认 `us-east-1`）、Bucket、Access Key ID、Secret Access Key、可选 Session Token、Virtual Hosted Style | 无端口 |

说明：

- 同一类型下连接名唯一（忽略首尾空白与大小写）；不同类型可同名。
- 编辑连接时，密码/私钥/Passphrase/Secret/Session Token 留空表示保持已保存的值。
- 启用「只读连接」后，所有被分类为写的操作直接拒绝，不进入审批。
- 没有手动连接/断开按钮：工具调用时按需连接；数据库与 Redis 的 SSH 隧道按单次操作建立并关闭。

## 安装

要求 DSH `^0.3.0-rc.5`（本机验证版本 `0.3.0-rc.5`）。插件声明了 `engines.dsh`。

### 方式一：DSH 插件管理器（推荐）

在 DSH 的 **设置 → 插件**（Plugin Manager）中点击 **添加插件**，输入本目录的绝对路径（例如 `D:\Workspace\dsh-remote-ops`），然后启用 `Remote Ops` 条目。

### 方式二：命令行（适用于允许 CLI 管理的 profile）

```powershell
dsh plugin --profile <profile> install D:\Workspace\dsh-remote-ops
```

`desktop` profile 由桌面应用独占管理，请使用方式一。安装/重新构建 Client 半部分后，刷新 Web GUI 页面；Host 半部分更新在本地目录安装模式下可通过重新启用插件完成组合。

当前桌面 profile 已安装并启用本插件（entryId `include:remote-ops`）。

## 使用

1. 点击当前会话头部的 **远程运维 / Remote Ops** 按钮，右侧栏会在会话旁边打开，默认进入「操作流」页；「连接」排在后面。也可以展开右侧栏，在其引导页选择 **远程运维 / Remote Ops**。
2. 点击 **新建连接**，选择类型并填写字段；点击 **测试连接** 可在保存前验证。保存后元数据与凭据分开存储。
3. 在对话中让智能体使用 `remote_list_connections` 获取 `connectionId`，再调用相应操作工具。
4. 当操作需要人工确认时，DSH 会在当前会话显示原生授权卡片；这要求当前 DSH 会话的审批策略为 `ask`。如果策略为 `never`，需要授权的操作会被直接拒绝。请在原生卡片中允许一次或拒绝；超时前没有获得允许，操作不会执行，并在操作流和审计中记录结果。
5. 在 **设置** 中调整：
   - 审批人：人工确认 / 自动预审；
   - 审批范围：仅写操作 / 全部操作；
   - 确认超时（10..900 秒，默认 60）；
   - 是否在审计中保存脱敏输出摘要。
   每个连接还可以单独设置审批范围（跟随全局 / 仅写操作 / 全部操作）。

### 只读与写操作分类

- **SSH**：使用与参考实现相同的保守命令分类器。`ls`、`cat`、`grep`、`git status` 等明确只读命令直接执行；`rm`、重定向、管道中的未知程序、shell 组合、后台运行、命令替换等按写处理。无法确认时一律要求确认。
- **SQL**：仅明确的只读语句（SELECT、SHOW、DESCRIBE、EXPLAIN、WITH ... SELECT 等）直接执行；其余按写处理；多语句包含写时按写处理。
- **Redis**：仅白名单只读命令/子命令直接执行；`SUBSCRIBE`/`PSUBSCRIBE`/`MONITOR`/`BLPOP`/`BRPOP`/`MULTI`/`EXEC`/`WATCH` 等订阅、阻塞、事务命令直接拒绝；`CONFIG GET`、`MEMORY USAGE` 等按敏感操作要求确认。
- **文件与 S3**：上传、下载、S3 写入/删除始终需要确认（下载与只读连接允许）；S3 预签名按只读处理。

> 注意：只读分类是确认策略，不是沙箱。只读连接仍可能读取敏感数据；请给远程账号最小权限。SSH/SQL 分类器是启发式的，不保证识别所有写操作或所有只读操作。

### 审批与超时

- 人工确认通过 `ctx.approval.request(...)` 交给 DSH 宿主，工具调用会保持等待，直到原生授权卡片给出结果。请求包含连接名、类型、操作摘要、自动预审升级原因以及最多 300 字符的脱敏命令预览；授权卡片和会话审计由 DSH 负责。
- 插件保留 `approvalTimeoutSec`：超时会通过 `AbortSignal` 撤销仍待决的宿主授权请求，操作记为超时；操作流「取消操作」会撤销同一请求。没有任何可用授权渠道、策略为 `never` 或宿主调用失败时，操作按失败关闭，不执行。
- 自动预审会把操作摘要与脱敏后的命令/连接元数据发送给 DSH 当前默认模型（或设置中保存的 `approvalModel`）；不会发送凭据。模型只能批准低风险操作；高风险、无法判断、超时、出错、响应格式错误均升级为人工确认。
- 插件负责何时需要人工确认（连接只读、审批范围、审批人和自动预审）；DSH 负责是否询问、向谁询问以及一次性授权结果。DSH 的 `never` 策略不能被插件覆盖。非 Auto 会话中，插件自动预审直接批准的操作不进入人工询问。
- DSH 的 Auto 权限预设由 `@deepseek-ai/dsh-experimental-auto-review` 作为 `tools/pre-execute` 前置 gate 运行，并不是 `approval/request` 的 answerer。当前会话预设为 `auto` 时，插件跳过自己的自动预审、人工确认和超时，由原生 Auto review 决定外层工具调用是否允许或转给原生授权卡片；插件审计来源记为 `dsh-auto`。只读连接上的写操作仍先被拒绝。插件设置里的自动预审 / 人工确认设置只对非 Auto 会话生效。

## 安全模型

- **元数据与审计**：`$DSH_HOME/remote-ops/state.json`（`DSH_HOME` 缺省为 `~/.dsh`），仅包含连接元数据、设置和审计；使用原子写入；损坏文件会改名保留为 `state.json.corrupt-*` 后以空状态启动。文件不包含敏感凭据。
- **凭据**：每条连接一条 DSH 凭据记录 `dsh-remote-ops/connection-<id>`，类型 `grant`。它由 DSH 自己的凭据提供方持久化。**这不是 OpenCode 版本使用的操作系统钥匙串**；DSH 默认本地凭据存储是仅当前用户可读的文件，不能把它当作对抗同用户进程的隔离边界。
- **最小暴露**：Client 只访问 `/api/remote-ops` 并接收脱敏快照；它看不到凭据记录。工具层只接收 `connectionId`。每次操作前从 DSH 凭据记录读取并只在驱动调用期间保存在内存中。
- **错误与输出脱敏**：驱动错误会清除已知密码、私钥/口令、Secret、Session Token、URL 凭据和 S3 签名查询参数；审计摘要移除常见凭据形状（PEM、Bearer、`password=...`、SQL `IDENTIFIED BY`、Redis AUTH、AWS/S3 等）。工具正常返回的远端输出可包含用户查询到的敏感数据，这是操作结果本身；只读连接和最小权限账号仍很重要。
- **SSH 主机密钥**：首次见到主机时采用 `accept-new` 并写入 `$DSH_HOME/remote-ops/known_hosts`；已存在但密钥不匹配时拒绝连接。
- **S3 凭据隔离**：AWS SDK 客户端显式传入凭据，不会回退到环境变量 `S3_*`/`AWS_*`；Endpoint 拒绝 userinfo、查询参数与片段。
- **取消与超时**：各驱动按 `requestId` 取消进行中的操作；DB/Redis/S3 在超时/取消后关闭或中止客户端；SSH 销毁连接。注意 S3 底层 HTTP 请求在超时/取消后可能仍在服务端完成（AWS SDK 已中止信号，但无法撤回已经到达服务端的请求）。
- **审批失败关闭**：拒绝、超时、取消、审批模型不可用都不会执行操作；只读连接写操作直接拒绝。

## 与 OpenCode 版本的差异

| 领域 | OpenCode 0.7.0 | 本 DSH 插件 |
|---|---|---|
| 运行环境 | Bun 内置 `Bun.SQL`、`Bun.RedisClient`、`Bun.S3Client` | DSH Host 的 Node 24；`mysql2`、`pg`、`redis`（node-redis）、AWS SDK v3、`ssh2` |
| 凭据存储 | OpenCode 系统钥匙串 | DSH `ctx.credentials` 记录（默认本地文件，非 OS 钥匙串） |
| 元数据/审计 Store | OpenCode Store | `$DSH_HOME/remote-ops/state.json` |
| 服务端 <-> 界面 | OpenCode 本地 RPC + 轮询认领任务 | 工具在 Host 进程内直接执行；面板通过 `webServer` 的包私有精确路由 `/api/remote-ops` 调用同一 Host 服务 |
| 界面位置 | OpenCode 右侧面板、独立对话框 | DSH 右侧栏标签页（由会话头部按钮或右侧栏引导页打开）；更改设置等对话框覆盖在当前会话上；人工授权使用 DSH 原生授权卡片 |
| 自动审批模型 | 面板中单独选择 provider/model | 使用 DSH 当前默认模型；可在设置里保存显式 `approvalModel`，但面板不提供模型选择器 |
| 多语言 | 8 种语言目录 | 简体中文 + 英文（跟随 DSH 语言） |
| 连接列表状态 | 显示已连接/未连接 | 按需连接模型；不维护持久连接状态 |
| 连接测试 | 面板表单测试按钮 | 已实现（SSH probe、SQL `SELECT 1`、Redis `PING`、S3 `list maxKeys=1`） |
| 自动连接与会话 | OpenCode 窗口运行任务并维护连接/隧道 | Host 服务在单次操作内解析连接与 SSH 隧道；不跨操作保持隧道 |

未迁移的 OpenCode 专有功能：OpenCode 的 `Store`/`App`/Psychoscript GUI 运行时、OpenCode 模型选择器、8 语言目录、OpenCode RPC 轮询队列。这些由等价的 DSH 原生机制替代，而不是直接复用其代码。

## 已知限制

- **SSH**：不读取 `~/.ssh/config`，不使用 ssh-agent、ProxyJump 或硬件密钥；SFTP 仅支持单文件。私钥必须是 PEM 文本。不支持自定义加密算法或跳板配置（可在「SSH 隧道」字段中选择已保存的 SSH 连接，用于数据库/Redis 本地端口转发）。
- **MySQL / PostgreSQL**：不提供自定义 TLS CA 或 SSL 开关 UI；MySQL 未启用 `allowPublicKeyRetrieval`（与参考实现一致，避免 RSA 公钥替换风险）。只通过 Node 驱动连接，不使用系统客户端。PostgreSQL 取消/超时会尽力销毁连接；服务端可能仍需一些时间结束正在运行的语句。
- **Redis**：只支持单条命令；不支持 Sentinel、Cluster、TLS 配置 UI、发布订阅消费、阻塞命令或交互式事务；要求 Redis 7.2+（与参考实现相同；未在本机做真实 Redis 端到端测试）。通过 JSON 文本显示回复，二进制 `GET` 会转成可读文本或 `0x` 预览。
- **S3**：不支持 Bucket 创建/删除、跨 Bucket 操作、多段上传、二进制写入、复制/移动、版本/ACL/标签/SSE、自定义 CA 或 SSH 隧道。`s3_write` 只写 UTF-8 文本（最多 256K 字符）；`s3_read` 最多读取 65536 字节。`s3_presign` 支持 GET/HEAD。
- **审批**：人工确认依赖 DSH 的 `approval` 服务、当前会话策略和可用 answerer；策略为 `never`、没有授权渠道或超时，写入都会被拒绝/取消且不执行。原生授权弹窗的实际展示由 DSH 的审批设置控制；插件自己的超时只负责撤销等待过久的请求。自动预审依赖 DSH `llm` 服务与默认模型；不保证模型判断可靠。
- **UI 精度**：连接搜索按名称/主机/目标/标签文本过滤并提供类型筛选；没有单独的标签下拉过滤。没有批量操作；审计仅支持导出 JSON。
- **测试环境**：本机桌面 profile 当前没有已保存远端凭据，因此未对真实生产 SSH/MySQL/PostgreSQL/Redis/S3 服务做在线端到端验证。已进行：37 个自动化测试、AWS SDK 离线预签名、使用真实 `ssh2`/node-redis/AWS SDK 驱动对本地 mock SSH/Redis/S3 端点的协议冒烟、DSH 实机工具注册与 `remote_list_connections` 调用、Client slot 注册检查。MySQL/PostgreSQL 仅通过注入工厂测试，未连接真实服务。远端驱动真实网络行为仍取决于目标服务与环境，请先在测试环境验证。
- **多语言**：界面与插件详情仅提供简体中文/英文；其他 DSH 语言回退到英文。

## 开发

```powershell
# 使用 Node >= 20.11（本机可用 DSH 自带 Node 24）
npm install
npm test
npm run check
```

当前测试：`29` 个用例，覆盖：

- 命令/SQL/Redis 读写分类，结果格式化与截断；
- 连接校验与脱敏，凭据/元数据物理分离；
- 只读连接拒绝写操作；
- 人工确认允许/拒绝/取消，自动审批批准与升级人工；
- DB/Redis/S3 经 SSH 隧道的参数与凭据传递、错误脱敏、超时/取消；
- DSH 入口注册 13 个工具和 `/api/remote-ops` 路由，HTTP 状态/连接 CRUD 不返回凭据；
- 默认 AWS SDK 适配器离线生成预签名 URL。

### 目录结构

```text
index.js                      DSH Host 入口（inject tools/credentials）
    client.js                     DSH Client 模块（右侧栏标签页、会话头部按钮）
cordis.patch.yml              DSH bundle patch（插入 id: remote-ops）
lib/
  host/
    service.js                唯一业务入口：连接、操作、审批、测试、快照
    tools.js                  13 个 DSH 工具定义与 output.render
    http.js                   /api/remote-ops 认证后 JSON 路由
    store.js                  元数据/设置/审计 JSON 持久化与 known_hosts
  drivers/
    ssh.js                    复用的 ssh2 驱动（主机密钥、exec、SFTP、隧道）
    db.js                     mysql2/pg 统一驱动
    redis.js                  node-redis 单命令驱动
    s3.js                     AWS SDK v3 S3 适配器
  shared/                     复用参考插件的纯逻辑（MIT）
locale/{en,zh}.json           插件管理器元数据与介绍
docs/superpowers/specs/       本移植的设计文档
icon.svg                      插件图标
test/                         自动化测试
```

### 参考与许可

- 原始项目：[opencode-remote-ops](https://github.com/daemtri/opencode-remote-ops)，MIT License，Copyright (c) 2026 duanquanyong。
- 本移植保留 MIT 许可，复用的纯逻辑与 SSH 驱动署名见 [NOTICE](NOTICE)。  
- 完整许可证见 [LICENSE](LICENSE)。
