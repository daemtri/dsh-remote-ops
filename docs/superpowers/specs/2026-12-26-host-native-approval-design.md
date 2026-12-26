# DSH Remote Ops：人工授权改用 DSH 原生能力

日期：2026-12-26
状态：已实现并验证（2026-12-26）
适用版本：DSH `0.3.0-rc.5`

> 后续更新：自 [native-auto-review-delegation-design.md](./2026-12-26-native-auto-review-delegation-design.md) 起，DSH 权限预设为 `auto` 的会话跳过插件自动预审和人工确认，由 DSH 原生 Auto review 接管；非 Auto 会话仍按本文设计使用插件策略。

## 背景

Remote Ops 当前自己实现了一整套人工确认通道：Host 端维护 `pendingApprovals` 和 HTTP `approve` 动作，Client 端在右侧栏绘制 `ApprovalCard`、顶部待确认数量、待确认提示和 `ApprovalToast`。这些交互与 DSH 原生的授权体验割裂，也不能复用宿主已有的授权展示、键盘操作和会话审计。

DSH 已经提供完整的授权能力：

- `ctx.approval.request(req)`：由 `dsh-user-approval` 服务应用会话策略并交给已组合的 answerer，返回闭合结果 `allowed-once | rejected | cancelled | unavailable`。
- `ask` 策略会走已组合的 answerer；`never` 策略直接返回 `rejected`，不询问任何 answerer。
- 原生 Web 客户端由 `dsh-client-ui-approval` 在会话 composer 中展示授权卡片，负责允许/拒绝、键盘操作、撤销和会话内 `approval/asked` / `approval/decided` 审计。
- 原生授权请求支持 `displayReason`（本地化展示文本）和 `callId`（关联当前工具调用详情）。

因此，Remote Ops 应只保留自己的审批策略，把真正需要人工确认的交互交给 DSH 宿主。

## 目标

1. 需要人工确认时，使用 DSH 原生授权卡片，而不是 Remote Ops 自己的弹窗。
2. 保留现有的插件审批策略：只读连接拒绝写操作、全局/连接级审批范围、`人工确认 / 自动预审`、自动预审不可用时升级为人工确认、审批超时。
3. 删除 Remote Ops 自建的人工确认状态、HTTP 接口和 Client 弹窗/提示代码。
4. 未获批准、没有授权渠道、超时或取消时，远端操作绝不执行（fail closed）。
5. 保留插件操作流和插件审计，并补充 DSH 宿主策略与结果的记录。

## 非目标

- 不修改 DSH 本体或 DSH profile 配置。
- 不移除插件的自动预审能力，也不把它改写成 DSH answerer。
- 不提供永久允许、记住选择、授权规则编辑或跨会话授权。
- 不做多操作合并审批；仍然是一次操作一次授权。
- 本设计不涉及 npm 版本号调整或重新发布。

## 关键设计决策

### 在 `executeAction` 中调用宿主授权，而不是 `tools/pre-execute` 返回 `ask`

Remote Ops 的策略不只有“是否询问”：它还需要按连接/全局范围判断、先执行自动预审，并在自动预审要求确认或不可用时才升级为人工确认。这些判断依赖具体连接和操作，当前集中在 `executeAction`。

因此，`executeAction` 仍负责策略和自动预审；需要人工确认时，调用 `ctx.approval.request(...)`。`tools/pre-execute` 不返回 `ask`，避免同一次操作被宿主和插件重复询问，也避免绕过插件的自动预审流程。

### 插件策略和 DSH 会话策略的职责

| 层次 | 负责内容 |
|---|---|
| Remote Ops 插件 | 只读拒绝、审批范围、选人工或自动预审、自动预审结果、插件超时、操作流状态、插件审计、失败关闭 |
| DSH 宿主 | 会话 `ask` / `never` 策略、原生授权卡片、answerer 调度、一次性授权结果、DSH 会话审计 |

两者是串联关系：插件决定“这次操作需要人工确认”，DSH 决定“现在能不能问、问谁、是否允许”。如果 DSH 会话策略是 `never`，宿主会直接拒绝，插件必须按拒绝处理，不能绕过。

### 移除自建人工确认通道

实现完成后，Remote Ops 不再拥有或展示自己的待确认记录：

- Host 移除 `pendingApprovals`、`pendingApprovalId`、`decideApproval`、`/api/remote-ops` 的 `approve` 动作。
- Client 移除 `ApprovalCard`、待确认列表、头部待确认数量、页签待确认提示条、`ApprovalToast` 和 `shell.overlay` 注册。
- 右侧栏不再成为完成人工授权的必要位置；授权卡片由 DSH 在当前会话显示。

## 详细流程

### 1. 创建操作并判定策略

`executeAction(action, input, context)` 继续：

1. 解析操作、查找连接、创建操作记录并加入操作流。
2. 监听工具调用的取消信号。
3. 对只读连接的写操作直接拒绝（`approvalSource = "policy"`, `approvalDecision = "deny"`）。
4. 按插件设置和连接覆盖计算策略；`none` 直接进入执行。
5. `approvalApprover = "auto"` 时先执行既有自动预审：
   - `approve`：记为 `approvalSource = "ai"`, `approvalDecision = "approve"`，进入执行。
   - `confirm`：记录 `autoReviewDecision = "confirm"` 和原因，转人工确认。
   - `unavailable`：记录 `autoReviewDecision = "unavailable"` 和原因，转人工确认。
6. 人工确认调用 DSH 宿主授权。

### 2. 调用 DSH 原生授权

服务从 `ctx.get("approval")` 取得可选的宿主授权服务，并要求 `context.agent` 存在。请求形态：

```js
approval.request({
  agent: context.agent,
  toolName: action,
  callId: context.callId, // 存在时传入，用于关联工具调用详情
  reason,                // 供 DSH 审计的英文摘要
  displayReason: { en, zh },
  signal,                // 超时/取消信号
})
```

- `context.agent` 和 `context.callId` 由工具层从 `exec.agent`、`exec.callId` 传入。
- `reason` 包含操作摘要、连接名/类型和升级原因，不含凭据。
- `displayReason` 包含连接名、连接类型、操作摘要、自动预审升级原因；命令可用时附带脱敏并折叠换行的截断预览（最多 300 字符）。完整的工具参数仍由宿主通过 `callId` 关联。
- 请求期间操作状态为 `waiting_confirm`；如已有自动预审原因，保存在 `autoReview*` 字段。
- 调用前若宿主服务不存在、没有 `agent`，或调用抛出异常，一律按不可用处理，不执行远端操作。`callId` 只用于关联工具详情，缺少时授权请求仍可进行。
- DSH 服务要求请求发生在打开的 turn 内；工具调用本身满足这一前提。直接调用 `executeAction` 且没有 Agent 上下文时，需要授权的操作会失败关闭。

### 3. 超时和取消

插件仍使用 `approvalTimeoutSec`（10..900 秒）。等待宿主授权时创建一个独立 `AbortController`：

- 达到插件超时时间：中止该 controller，宿主授权请求按 `cancelled` 结束；插件把操作记为 `timeout`。
- 工具调用取消、连接删除或操作流「取消操作」：`rec.controller.abort()` 触发同一中止，宿主原生授权卡片撤销；插件把操作记为 `cancelled`。
- 超时计时器、宿主信号监听在请求结束后清理。
- 宿主返回 `cancelled` 且插件未超时：记为 `cancelled`。

### 4. 宿主结果映射

只有 `allowed-once` 会继续执行。

| 宿主结果 / 情况 | 操作状态 | `approvalSource` | `approvalDecision` | 是否执行驱动 |
|---|---|---|---|---|
| `allowed-once` | 后续进入 `running` | `human` | `approve` | 是 |
| `rejected`（用户拒绝或宿主 `never` 策略） | `denied` | `host` | `deny` | 否 |
| `cancelled` | `cancelled` | `host` | `cancel` | 否 |
| 插件超时导致中止 | `timeout` | `host` | `cancel` | 否 |
| 无授权服务 / 无 Agent / 无可用 answerer / 宿主调用异常 | `denied` | `host` | `deny` | 否 |
| 自动预审同意 | 后续进入 `running` | `ai` | `approve` | 是 |
| 只读策略拒绝 | `denied` | `policy` | `deny` | 否 |

`approvalSource = "human"` 表示经 DSH 原生授权由用户允许；`"host"` 表示 DSH 策略/渠道层的拒绝、取消或不可用。Client 的审批来源标签相应增加“DSH 宿主”。

错误和日志都经过既有脱敏与长度限制；`displayReason` 不写入插件审计，插件只保存自己的已脱敏 `approvalReason` / `autoReviewReason`。DSH 宿主会自行记录它收到的 `reason` 和结果。

### 5. 操作流与设置 UI

- 等待宿主确认时，操作流条目显示既有的等待确认状态，详情中不出现 Remote Ops 自己的允许/拒绝按钮。
- 移除所有待确认提示、数量徽标、Toast 和 `shell.overlay`。
- 设置对话框保留审批人、审批范围、超时和输出摘要设置，并增加提示：人工确认由 DSH 原生弹窗完成；如果当前 DSH 会话审批策略为 `never`，需要授权的操作会被直接拒绝；下方超时只用于撤销等待过久的请求。
- 右侧栏其余功能（操作流展开、右键复制、导出/清空审计、连接管理）保持不变。

## 变更范围

| 文件 | 变更 |
|---|---|
| `lib/host/service.js` | 增加宿主授权调用与映射；移除自建 pending 通道及 `decideApproval`；快照移除 `pendingApprovals`；保留插件策略、自动预审、超时、取消和审计 |
| `lib/host/tools.js` | 向 `executeAction` 传入 `exec.agent` 和 `exec.callId` |
| `lib/host/http.js` | 移除 `approve` 动作 |
| `client.js` | 移除人工确认组件/Toast/徽标/提示条；增加宿主来源标签与设置说明 |
| `test/service.test.js` | 使用假的宿主 approval 服务重写人工确认相关测试 |
| `README.md`、`README.zh.md`、现有设计文档 | 同步“人工确认使用 DSH 原生授权”的行为和限制 |

## 测试与验收

### 自动化测试

- 使用假的 `approval.request` 验证传入的 `agent`、`toolName`、`callId`、`reason`、`displayReason`、`signal`。
- `allowed-once` 后驱动只执行一次；未获批准时驱动调用次数为 0。
- `rejected`、`cancelled`、`unavailable`、异常、缺少 approval 服务、缺少 Agent 都失败关闭，并映射到正确状态。
- 宿主调用待决时通过 `cancelOperation` 取消：`signal.aborted === true`，操作状态为 `cancelled`。
- 插件超时：宿主返回取消，操作状态为 `timeout`。
- 自动预审 `approve` 不调用宿主；`confirm` 和 `unavailable` 调用宿主并携带对应原因；宿主拒绝后不执行。
- 现有只读拒绝、存储/凭据隔离、driver、S3 预签名、HTTP 路由等测试继续通过。
- 语法检查、Client 语法检查和 DSH 重新组合后的槽位注册检查通过。

### 真实宿主验证

- 使用运行中的 DSH `0.3.0-rc.5` 的真实 `ctx.approval` 服务确认插件能正常加载。
- 当前会话策略为 `never` 时，写操作应直接进入 `denied`，不弹出自建或原生确认卡片，也不执行驱动。
- 原生授权弹窗的实际展示和点击需要把 DSH 会话策略切为 `ask` 后人工验证；自动化测试只验证插件与宿主服务之间的调用契约。

## 已确认的取舍

- 保留插件的自动预审和连接级审批范围，只替换人工确认弹窗。
- 宿主策略仍然有效：`never` 可以否决所有需要询问的请求；插件自动预审同意的操作属于插件策略直接放行，不进入宿主 `ask`。
- 插件保留自己的操作流审计，同时 DSH 为其原生授权提供独立的会话审计。
