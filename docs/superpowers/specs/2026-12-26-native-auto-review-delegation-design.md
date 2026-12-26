# DSH Remote Ops：Auto 会话委托给 DSH 原生 Auto review

日期：2026-12-26
状态：已实现并验证（2026-12-26）
适用版本：DSH `0.3.0-rc.5`
关联设计：[人工授权改用 DSH 原生能力](./2026-12-26-host-native-approval-design.md)

## 背景

上一阶段把人工授权弹窗接入了 DSH 的 `ctx.approval.request`，但没有改变插件自己的「自动预审」：当插件审批人设为 `auto` 时，Remote Ops 仍用 DSH 当前默认模型调用 `ctx.llm` 做一次独立审查，只有要求确认或不可用时才进入 DSH 原生授权。

DSH 同时提供实验性的原生 Auto review（`@deepseek-ai/dsh-experimental-auto-review`，当前 DSH profile 已安装并启用该层）。它与授权服务是两个不同的机制：

- `approval` 服务回答「这个操作是否允许」，通过 `approval/request` waterfall 交给 answerer；会话策略为 `ask` 或 `never`。
- 原生 Auto review 是一个 prepend 的 `tools/pre-execute` gate，只在当前 Session 的权限预设为 `auto` 时运行。它在工具执行体之前用当前 Agent 的模型审查整个外层工具调用；允许则继续执行，拒绝在 `ask` 策略下转给原生授权卡片，在 `never` 策略下直接拒绝。
- 原生 Auto review 不是 `approval/request` 的 answerer。插件调用 `ctx.approval.request` 不会触发它，它也不会自动回答插件发起的内部授权请求。

因此，如果用户在 DSH 中选择了 Auto 权限预设，同时插件也设为自动预审，就会产生两层 AI 审查：原生 Auto review 先审外层工具调用，进入 Remote Ops 工具执行体后插件又审一次。这个重复审查应消除：Auto 会话由原生 Auto review 全权负责；其他会话继续使用插件自己的策略。

## 目标

1. 当 DSH 当前会话的权限预设为 `auto` 时，Remote Ops 不再运行插件自己的自动预审，也不再发起额外的人工确认。
2. Auto 会话中只读连接保护仍然优先：只读连接上的写操作仍直接拒绝，不能被原生 Auto review 放行绕过。
3. 其他权限预设（包括未配置权限预设服务、子会话或无法读取预设的自定义情况）行为不变：继续使用插件的自动预审 / 人工确认 / 超时策略。
4. Auto 会话的操作审计能看出审批来自 DSH 原生 Auto，而不是插件自动预审。
5. 不改变 DSH 的配置、权限预设、原生 Auto review 插件或工具调用参数。

## 非目标

- 不移除非 Auto 会话中的插件自动预审（`approvalApprover = "auto"`）。
- 不修改 DSH 原生 Auto review 的审查策略、模型选择或风险分类。
- 不在插件内部重新实现或调用原生 Auto review；只根据其预检结果决定是否跳过插件自己的审批。
- 不改变人工授权的 DSH 原生弹窗链路（`ctx.approval.request`）。
- 不处理不属于本设计的临时探测文件清理或其他运维事项。

## 设计

### 1. 识别原生 Auto 会话

在 `lib/host/service.js` 中增加内部判断，使用可选的 `permissionPresets` 服务和工具调用上下文中的 Agent：

```js
function isNativeAutoSession(context) {
  const agent = context && context.agent;
  if (!agent || !agent.session) return false;
  const presets = optionalService(ctx, "permissionPresets");
  if (!presets || typeof presets.current !== "function") return false;
  try {
    return presets.current(agent.session) === "auto";
  } catch {
    return false;
  }
}
```

依据：

- DSH `dsh-permission-presets` 的 `AUTO_PRESET` 固定为 `"auto"`；`permissionPresets.current(session)` 返回该 Session 的当前预设名。
- DSH `dsh-experimental-auto-review` 的前置 gate 使用同一判断 `permissionPresets.current(agent.session) === AUTO_PRESET`，否则调用 `next()`。因此当前预设为 `auto` 时，原生 gate 与外层工具调用处于同一条执行链；Remote Ops 的工具执行体只会在原生审查允许或经过原生 `ask` 授权后开始运行。
- `permissionPresets` 通过 `optionalService` 读取，不增加到 `index.js` 的硬注入列表；服务缺失、Agent/session 缺失或查询抛错都返回 `false`，保守地回退到插件原有策略。
- 该判断只影响 `executeAction` 中的审批分支；`tools/pre-execute` 和工具注册本身不改变。

### 2. `executeAction` 的审批流程

执行顺序：

1. 创建操作记录、挂载取消信号。
2. 只读连接写操作检查：直接拒绝（`approvalSource = "policy"`），不进入原生或插件审批。此步在 Auto 判断之前，始终生效。
3. 计算插件策略 `policy = approvalPolicy(...)`，记录插件设置的 `approvalApprover` / `approvalScope`。
4. 如果 `policy === "none"`：进入执行（不需要审批，保持原行为）。
5. 如果 `policy !== "none"` 且 `isNativeAutoSession(context)` 为真：
   - 不调用 `reviewOperation`（不调用插件 LLM）；
   - 不调用 `requestHostApproval` / `ctx.approval.request`；
   - `op.approvalApprover = "dsh-auto"`；
   - `op.approvalSource = "dsh-auto"`；
   - `op.approvalDecision = "approve"`；
   - `op.approvalReason = "Authorized by DSH native Auto review before tool execution."`（固定英文审计说明）；
   - 不写 `autoReviewDecision` / `autoReviewReason`，因为插件的自动预审没有运行；
   - 继续进入执行流程。
6. 否则走现有插件分支：`auto` 时先调用 `reviewOperation`；`approve` 直接执行；`confirm` / `unavailable` 转 `requestHostApproval`；`human` 直接转 `requestHostApproval`。

工具调用被原生 Auto review 拒绝或取消时不会进入 `executeAction`，因此不会创建插件操作记录、不会执行驱动，也不会误记为 `dsh-auto` 允许。

### 3. 审计与操作流

- 操作流来源标签增加 `dsh-auto` → `DSH Auto`（英文显示 `DSH Auto`，中文映射为 `DSH Auto`）。
- `buildSnapshot` 的 operation 字段无需新增结构；已有 `approvalSource` / `approvalDecision` / `approvalApprover` / `approvalReason` 记录上述值。
- 插件审计沿用现有字段；导出 JSON 时可以看到 `approvalSource = "dsh-auto"` 和 `approvalApprover = "dsh-auto"`。
- 原插件自动预审的 `approvalSource = "ai"` 和 `autoReviewDecision` 仅用于非 Auto 会话。

### 4. 设置 UI

插件设置对话框继续保留自动预审 / 人工确认、审批范围、超时和输出摘要设置，并新增一段说明：

- 中文：当 DSH 当前会话的权限预设为 `Auto` 时，DSH 原生 Auto review 在工具执行前接管授权；本插件的自动预审、人工确认和超时不会在该会话生效，只读连接限制仍保留。
- 英文：When the DSH session permission preset is `Auto`, DSH's native Auto review handles authorization before the tool runs. Remote Ops' automatic review, human confirmation and timeout are skipped in that session; read-only connection enforcement still applies.

不改变设置存储结构，也不自动切换用户的权限预设。用户若想使用原生 Auto review，需要在 DSH 的权限选择器中选择 Auto。

## 边界与失败处理

| 场景 | 结果 |
|---|---|
| DSH 预设为 `auto`，原生 gate 允许 | 工具执行体运行；插件跳过自身审批，驱动执行；审计来源 `dsh-auto` |
| DSH 预设为 `auto`，原生 gate 拒绝且策略 `ask` | 原生授权卡片询问；用户拒绝/取消则工具体不运行；用户允许后工具体运行，插件跳过自身审批并执行 |
| DSH 预设为 `auto`，原生 gate 拒绝且策略 `never` | 工具体不运行，不创建插件操作，不执行驱动 |
| DSH 预设为非 `auto` | 保持现有插件策略（自动预审 / 原生人工授权 / 超时） |
| `permissionPresets` 服务不存在、Agent/session 缺失或 `current()` 抛错 | 判断为 false，回退插件原策略 |
| DSH 预设为 `auto`，但连接是只读且工具操作为写 | 插件先直接拒绝，原生 Auto 的允许不绕过只读保护 |
| 插件设置审批人 human、Auto 预设 | 跳过插件 human 确认；原生 Auto gate 已负责外层授权 |
| 插件设置自动预审、Auto 预设 | 跳过插件 LLM 审查；不出现双层 AI 审查 |

## 涉及文件

| 文件 | 变更 |
|---|---|
| `lib/host/service.js` | 增加 Auto 预设检测和 `dsh-auto` 审批分支；保持只读检查优先、非 Auto 原逻辑不变 |
| `client.js` | 增加 `dsh-auto` 来源标签和设置说明文案 |
| `test/service.test.js` | 增加 Auto 会话委派、非 Auto 会话保留、缺失/异常预设回退、Auto 只读拒绝测试 |
| `test/host.test.js` | 视需要增加工具层 Agent/session 传递的覆盖 |
| `README.md`、`README.zh.md`、既有设计文档 | 说明 Auto 会话委托给原生 Auto review；其他会话保留插件策略 |

## 测试与验收

- 使用假的 `permissionPresets.current(session)` 返回 `"auto"`：
  - 插件 `auto` 审查器（假 LLM）调用次数为 0；
  - `ctx.approval.request` 调用次数为 0；
  - 写操作驱动执行一次；
  - 操作和审计记录 `approvalSource = "dsh-auto"`、`approvalDecision = "approve"`、`approvalApprover = "dsh-auto"`；`autoReviewDecision` 为空。
- 同一操作在非 Auto 预设下仍调用插件 LLM 审查（`ai` 来源）或原生人工授权（`human` / `host` 来源）。
- `permissionPresets` 缺失、`current()` 抛错、Agent 无 session 时回退到插件策略。
- Auto 预设下只读连接写操作仍被拒绝，驱动调用次数为 0。
- 全部 37 个自动化测试通过（包含新增 Auto 预设委托与回退测试）；语法检查通过。
- 重新组合插件后，Client header 和右侧栏 tab 注册仍 active；不新增 `shell.overlay`。

## 已确认的取舍

- Auto 权限预设是 DSH 用户的明确选择，代表允许原生 Auto review 对该 Session 的工具调用进行审查并允许其以 Full access 执行；Remote Ops 在 Auto 会话不再叠加自己的 AI 审查或人工确认。
- 只读连接是 Remote Ops 自己的确定性安全限制，仍优先于原生 Auto 的允许。
- 非 Auto 会话保留插件原有自动预审与人工确认，不会因为选择了其他 DSH 权限预设而丢失插件策略。
