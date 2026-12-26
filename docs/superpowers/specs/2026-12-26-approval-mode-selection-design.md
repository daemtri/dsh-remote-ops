# DSH Remote Ops：设置中切换插件授权 / 系统授权

日期：2026-12-26
状态：已实现并验证（2026-12-26）
适用版本：DSH `0.3.0-rc.5`

## 背景

Remote Ops 目前使用自建审批流程：Host 保存 `pendingApprovals`，Client 在右侧栏展示 `ApprovalCard`、待确认数量、待确认提示条和 `ApprovalToast`，人工允许/拒绝通过 `/api/remote-ops` 的 `approve` 动作回传。插件也实现了自己的 LLM 自动预审。

用户希望在设置中自行选择授权方式：

- **插件授权**（默认）：保留现有完整插件审批流程。
- **系统授权**：所有由 Remote Ops 发起的授权请求完全交给 DSH 宿主处理，不再使用插件自己的弹窗、AI 预审或超时。

之前尝试“由 DSH 权限预设自动决定是否跳过插件审批”的设计已被回退；本次不根据 DSH 权限预设改写插件的审批策略，只增加一个显式的设置选择。

## 目标

1. 在插件设置中新增「授权方式」：插件授权 / 系统授权，默认插件授权。
2. 系统授权时，所有插件发起的授权请求都通过 `ctx.approval.request(...)` 交给 DSH；插件不运行自动预审、不创建待确认记录、不显示自建卡片或提示、不使用自己的超时。
3. 插件授权时行为完全保持现状。
4. 连接只读保护始终优先；审批范围仍然决定哪些操作需要向授权方发起请求。
5. 系统授权时，操作流和审计能识别来源为系统授权。

## 非目标

- 不修改 DSH 本体、DSH 权限预设、原生 Auto review 插件或用户会话的审批策略。
- 不根据 DSH 的 `read-only` / `workspace-write` / `full-access` / `auto` 预设自动改变插件行为。
- 不移除插件授权模式：人工确认、插件自动预审、超时和自建弹窗继续保留作为默认模式。
- 不改变 `remote_list_connections` 等只读工具的行为。

## 配置

### 新增设置

`settings.approvalMode`：

- `"plugin"`：默认值，插件授权。
- `"system"`：系统授权。

持久化在现有 `$DSH_HOME/remote-ops/state.json` 的 `settings` 中。未知值或读取旧状态时缺少该字段都归一化为 `"plugin"`，保证升级后行为不变。

### 保留的设置

- `approvalScope`：`"writes"`（默认）/ `"all"`，以及连接级覆盖。两种授权模式下都决定哪些操作需要授权。
- `approvalApprover`、`approvalTimeoutSec`：只在插件授权模式下生效。系统授权时仍保留已保存值，但 UI 隐藏对应字段，服务端不读取它们做授权决定。
- `saveOutputSummary`：两种模式都保留。

## 服务端行为

### 创建操作

- `createOperation` 记录 `approvalMode: "plugin" | "system"`。
- 系统授权时 `approvalApprover` 记为 `"system"`，避免审计误显示为插件人工/自动审批。
- 仍记录生效的 `approvalScope`。

### 执行流程

`executeAction` 顺序：

1. 创建操作并挂载工具取消信号。
2. 只读连接写操作检查：直接拒绝，`approvalSource = "policy"`；两种授权模式都生效，不交给宿主的授权请求。
3. 按 `approvalScope` 与连接覆盖计算本次是否需要授权：
   - `scope === "all"` 或 `prepared.needsConfirm === true` 时需要授权；
   - 否则直接执行，保持原行为。
4. 若需要授权：
   - **插件授权**：完全走现有逻辑（`approvalPolicy`、插件 LLM 自动预审、`pendingApprovals`、`decideApproval`、插件超时）。
   - **系统授权**：调用 `requestSystemApproval(rec, conn, context)`，不调用插件 LLM、不创建 `pendingApprovals`、不创建定时器。
5. 系统授权仅 `allowed-once` 继续执行；其他结果都 fail closed。

### 系统授权请求

```js
ctx.approval.request({
  agent: context.agent,
  toolName: rec.action,
  callId: context.callId, // 存在时传入
  reason,
  displayReason: { en, zh },
  signal: requestController.signal,
})
```

- `agent`、`callId` 由工具层从 `exec.agent` / `exec.callId` 传入。
- `reason` 是英文审计摘要：操作、连接名/类型、操作摘要。
- `displayReason` 包含连接名、类型、操作摘要，以及最多 300 字符的脱敏命令预览。
- 请求 signal 只关联 `rec.controller.signal`（工具调用取消、连接删除或操作流「取消操作」），**不添加插件超时**。超时/等待策略完全由 DSH 的 answerer 和 UI 控制。
- `ctx.approval.request` 从 `ctx.get("approval")` 获取。服务缺失、没有 Agent、调用抛异常或返回未知值时，一律按不可用处理，不执行操作。

### 结果映射

系统授权模式下：

| DSH 返回 / 情况 | 操作状态 | `approvalSource` | `approvalDecision` | 是否执行 |
|---|---|---|---|---|
| `allowed-once` | 继续执行 | `system` | `approve` | 是 |
| `rejected`（用户拒绝或 DSH `never` 策略） | `denied` | `system` | `deny` | 否 |
| `cancelled` | `cancelled` | `system` | `cancel` | 否 |
| `unavailable` / 未知值 / 宿主异常 | `denied` | `system` | `deny` | 否 |
| 无 approval 服务 / 无 Agent | `denied` | `system` | `deny` | 否 |
| 工具调用或操作流取消 | `cancelled` | `system` | `cancel` | 否 |
| 只读连接写操作 | `denied` | `policy` | `deny` | 否 |

错误说明使用既有脱敏与长度限制。系统授权的错误说明使用中文本地化模板，例如：

- host 未批准：说明 DSH 未批准，可能是会话策略 `never` 或用户/应答方拒绝；
- host 不可用：说明 DSH 没有可用授权渠道，操作未执行；
- 取消：说明操作已取消。

系统授权模式不会产生新的 `approvalSource = "ai"`；插件模式仍会产生 `ai`（自动预审允许）/ `human`（插件人工授权）/ `policy`（只读拒绝）。旧版审计中已有的其他来源字段保持原样。

## 客户端 UI

### 设置对话框

在「审批设置」中新增控件「授权方式」，位于审批范围等字段之前：

- 插件授权（`plugin`，默认）
- 系统授权（`system`）

根据选择展示字段：

- **授权方式**：始终显示。
- **审批范围**：始终显示。
- **审批人**（人工确认 / 自动预审）：仅插件授权显示。
- **确认超时**：仅插件授权显示。
- **保存脱敏输出摘要**：始终显示。

帮助文本：

- 插件授权：保留人工确认由插件授权卡片处理的说明，以及插件自动预审使用 DSH 默认模型、不确定时升级人工的说明。
- 系统授权：说明所有需要授权的操作都交给 DSH 原生授权服务；插件不运行自己的自动预审、不弹出插件授权卡片、不使用插件超时；审批范围与连接只读保护仍生效；DSH 策略 `never` 会直接拒绝请求。

### 保存与显示

- `SettingsDialog` 的 form/save 负载增加 `approvalMode`。
- 页面头部状态 chip：
  - 系统授权：`审批：系统`；
  - 插件授权：沿用 `审批：人工` / `审批：自动`。
- 操作流来源标签：
  - `system` → `审批：系统`；
  - 插件模式沿用原有 `ai` / `human` / `policy` 标签。
- 插件授权卡片、待确认数量、待确认提示条和 `ApprovalToast` 仅在插件授权模式下出现；系统授权时 `pendingApprovals` 为空，这些 UI 自然不显示。

## 数据与兼容

- 旧 `state.json` 缺少 `approvalMode` → 归一化为 `"plugin"`。
- 现有 `approvalApprover`（例如历史值 `"auto"`）、`approvalModel`、`approvalScope`、`approvalTimeoutSec` 保留。
- 系统授权时旧插件审批设置的存储值不变，只是不生效；切回插件授权后恢复使用。
- 历史审计不重写；新操作/新审计条目包含 `approvalMode`（插件或系统）；系统授权操作记为 `approvalApprover = "system"`。

## 涉及文件

| 文件 | 变更 |
|---|---|
| `lib/host/store.js` | `DEFAULT_SETTINGS.approvalMode = "plugin"`；归一化和 `setSettings` 支持该字段 |
| `lib/host/service.js` | 创建操作记录 `approvalMode`；系统授权请求函数、结果映射、取消信号；插件模式逻辑不变；审计包含 `approvalMode` |
| `lib/host/tools.js` | 把 `exec.agent` 和 `exec.callId` 传给 `executeAction`，供系统授权关联 Agent 与工具调用 |
| `client.js` | 设置表单新增授权方式及按模式显示字段/帮助；头部 chip；操作流 `system` 来源标签；新增中英文文案 |
| `test/service.test.js` | 系统授权成功/拒绝/取消/不可用/异常/无服务/无 Agent/只读/超时隔离/取消中止/模式切换测试；插件模式现有测试保持 |
| `test/host.test.js` | 需要时增加 HTTP 设置保存 `approvalMode` 的测试 |
| `README.md`、`README.zh.md`、既有设计文档 | 新增授权方式说明和测试数量更新 |
| `docs/superpowers/specs/2026-12-26-approval-mode-selection-design.md` | 本设计文档 |

## 测试与验收

### 插件授权模式回归

- 现有 29 个插件授权测试全部通过。
- 插件弹窗、自动预审、超时、待确认记录、自建审批接口保持可用。

### 系统授权模式

- 默认设置为 `plugin`；设置为 `system` 后：
  - 需要授权的写操作调用一次 `ctx.approval.request`，参数包含正确的 `agent`、`toolName`、`callId`、`reason`、`displayReason`、`signal`。
  - 不调用插件 LLM（用假 LLM 验证零调用）。
  - `buildSnapshot().pendingApprovals` 为空，`service.decideApproval` 不影响系统授权。
  - `allowed-once` 时驱动执行一次，操作/审计 `approvalSource = "system"`、`approvalDecision = "approve"`、`approvalApprover = "system"`。
- `rejected`、`cancelled`、`unavailable`、未知返回值、宿主抛异常、缺少 approval 服务、缺少 Agent：操作不执行，状态与 decision 映射正确，审计来源为 `system`（只读拒绝为 `policy`）。
- `cancelOperation` 在宿主请求待决时中止请求 `signal`，操作状态为 `cancelled`，驱动调用次数为 0。
- 使用 mock timers：插件超时（例如 60 秒）触发后，系统授权请求仍处于待决，不产生 `timeout`；随后宿主允许仍可执行。插件 `approvalTimeoutSec` 不作用于系统授权。
- 只读连接写操作在系统授权下仍直接 `denied`，不调用宿主 approval。
- 审批范围在系统授权下仍生效：`writes` 时读操作不请求系统授权，写操作请求；`all` 时读/写都请求。
- 切回 `plugin` 后恢复旧审批流程。
- 自动/人工审批方式在系统授权下均被忽略，宿主请求只取决于审批范围与是否需要确认。

### 其他

- 语法检查、HTTP 设置往返测试、DSH 重新组合及 slot active 检查通过。
- 总计 38 个自动化测试通过（新增 8 个系统授权服务测试和 1 个工具层转发测试）。
- 原生授权卡片展示和点击在真实 DSH 中由宿主负责；本次自动化验证使用假 approval 服务，不修改用户 DSH 权限或审批策略。

## 已确认的取舍

- 系统授权时授权范围仍由插件决定，但允许/拒绝完全由 DSH 审批服务和 answerer 决定；插件不绕过 DSH 的 `ask` / `never` 策略。
- 系统授权不应用插件超时；只保留由工具调用或「取消操作」触发的宿主请求中止。
- 系统授权不是 DSH 权限预设的自动映射；选择插件授权时，即使用户在 DSH 选择 Auto 预设，DSH 自己的外层 Auto review 仍会运行，插件无法关闭宿主这一层。
- 只读连接限制是插件自己的确定性保护，不属于交给宿主决定的授权请求。
