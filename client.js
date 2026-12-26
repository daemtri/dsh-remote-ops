window.__ModuleLoader__.load({
  id: "dsh-remote-ops",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const API = "/api/remote-ops";
    const TAB_TYPE_ID = "dsh-remote-ops";
    const TAB_KIND = "remote-ops";
    const STYLE_ID = "dsh-remote-ops-style";

    const ZH = {
      "Remote Ops": "远程运维",
      "Manage remote connections and review every operation.": "管理远程连接，审阅每一次操作。",
      Connections: "连接",
      Operations: "操作流",
      Audit: "审计",
      Settings: "设置",
      Refresh: "刷新",
      Close: "关闭",
      Cancel: "取消",
      Save: "保存",
      "Saving…": "保存中…",
      "Testing…": "测试中…",
      "Test connection": "测试连接",
      Edit: "编辑",
      Delete: "删除",
      "New connection": "新建连接",
      "Search connections…": "搜索连接名、主机、标签…",
      "All types": "全部类型",
      "No connections yet": "还没有连接",
      "Add an SSH, database, Redis or S3 connection to let the agent work with it safely.": "添加 SSH、数据库、Redis 或 S3 连接，让智能体在受控范围内工作。",
      "No connections match these filters.": "没有符合筛选条件的连接。",
      "No audit entries match these filters.": "没有符合筛选条件的审计记录。",
      "Loading…": "加载中…",
      "No saved secret": "未保存敏感信息",
      "prod-web / reporting-db": "例如 prod-web 或 reporting-db",
      "Approval scope: {value}": "审批范围：{value}",
      "read-only": "只读",
      "read & write": "可读写",
      "Read-only connection": "只读连接",
      "Read-only connections reject every write before approval.": "只读连接会直接拒绝所有写操作，不进入审批。",
      "Approval scope": "审批范围",
      "Use global approval rule": "跟随全局审批范围",
      "Writes only": "仅写操作",
      "All operations": "全部操作",
      "Writes only (audit)": "仅写操作（审计）",
      Name: "名称",
      Type: "类型",
      Tags: "标签",
      "Comma separated": "用逗号分隔",
      Host: "主机",
      Port: "端口",
      Username: "用户名",
      Authentication: "认证方式",
      "Private key": "私钥",
      "Private key (PEM)": "私钥（PEM）",
      Passphrase: "私钥口令",
      Password: "密码",
      "Database host": "数据库主机",
      "Database name": "数据库名",
      "Database user": "数据库用户",
      "Redis database index": "Redis 数据库编号",
      "SSH tunnel": "SSH 隧道",
      "No tunnel": "不使用隧道",
      "SSH tunnel uses another saved SSH connection.": "SSH 隧道复用另一个已保存的 SSH 连接。",
      "Endpoint (optional)": "Endpoint（可选）",
      Region: "Region",
      Bucket: "Bucket",
      "Access Key ID": "Access Key ID",
      "Secret Access Key": "Secret Access Key",
      "Session token (optional)": "Session Token（可选）",
      "Virtual hosted style": "Virtual Hosted Style",
      "Leave blank to keep the saved value.": "留空保持已保存的值。",
      "Saved secrets are never shown again.": "已保存的敏感信息不会再次显示。",
      "Edit connection": "编辑连接",
      "New connection title": "新建连接",
      "Delete connection?": "删除这个连接？",
      "This also deletes the saved credentials. Audit history is kept.": "这也会删除已保存的凭据；审计历史会保留。",
      "Delete forever": "永久删除",
      "Request failed": "请求失败",
      "Connection test succeeded.": "连接测试成功。",
      "Connection test failed": "连接测试失败",
      "Connection saved.": "连接已保存。",
      "Connection deleted.": "连接已删除。",
      "Settings saved.": "设置已保存。",
      "Audit cleared.": "审计已清空。",
      "Display cleared.": "显示已清空。",
      "Operation cancelled.": "操作已取消。",
      "Approved once.": "已允许一次。",
      "Approved": "已批准",
      "Unavailable": "不可用",
      "Denied.": "已拒绝。",
      "Confirmation required": "需要确认",
      "Allow once": "允许一次",
      Deny: "拒绝",
      "Cancel operation": "取消操作",
      "No pending approvals.": "没有待确认的请求。",
      "No operations yet": "还没有操作流记录",
      "Operations made by the agent through the Remote Ops tools appear here.": "智能体通过 Remote Ops 工具执行的操作会显示在这里。",
      "Clear finished": "清除已结束",
      "Export audit": "导出审计",
      "Audit exported.": "审计已导出。",
      "Audit: {count} persisted": "审计：已持久化 {count} 条",
      "No audit entries yet": "还没有审计记录",
      "Clear audit": "清空审计",
      "Copy options": "复制选项",
      "Copy command": "复制命令",
      "Copy output": "复制输出",
      "Command copied.": "命令已复制。",
      "Output copied.": "输出已复制。",
      "Copy failed": "复制失败",
      "Clear audit?": "清空审计记录？",
      "This removes all saved audit entries. This cannot be undone.": "这会删除全部已保存的审计记录，且无法恢复。",
      "Search audit…": "搜索审计记录…",
      "Writes only": "仅写操作",
      "Authorization mode": "授权方式",
      "Plugin approval": "插件授权",
      "System approval": "系统授权",
      "System approval sends every Remote Ops approval request to DSH's native approval service. The plugin does not run its automatic review, does not show its own approval card, and does not apply its timeout. Approval scope and read-only connection protection still apply. If DSH's approval policy is never, requests are rejected.": "系统授权会把 Remote Ops 的每一次授权请求交给 DSH 原生授权服务处理。插件不运行自己的自动预审、不显示插件授权卡片、也不使用插件超时；审批范围和只读连接保护仍然生效。如果 DSH 的审批策略为 never，请求会被直接拒绝。",
      "Approval approver": "审批人",
      "Human confirmation": "人工确认",
      "Automatic review": "自动预审",
      "Automatic review uses DSH's current default model to approve low-risk operations. Uncertain or unavailable reviews escalate to human confirmation.": "自动预审使用 DSH 当前默认模型尝试批准低风险操作；结果不确定或不可用时升级为人工确认。",
      "When confirmation is required, the tool waits for this panel. If no one decides before the timeout, the operation is not executed.": "需要确认时，工具会等待本面板。如果超时前无人决定，操作不会执行。",
      "Approval timeout (seconds)": "确认超时（秒）",
      "Save a redacted output summary in audit": "在审计中保存脱敏后的输出摘要",
      "Approval settings": "审批设置",
      "Approval: human": "审批：人工",
      "Approval: auto": "审批：自动",
      "Approval: system": "审批：系统",
      "Approval: {source}": "审批：{source}",
      "Approval: policy": "审批：策略",
      "human": "人工",
      "auto": "自动",
      "policy": "策略",
      "system": "系统",
      "ai": "自动预审",
      "Review": "查看",
      "requires confirmation": "需要确认",
      "Needs confirmation": "需要确认",
      "Open Remote Ops": "打开远程运维",
      "Open Remote Ops panel": "打开远程运维面板",
      "Waiting for confirmation": "等待确认",
      "Auto review in progress…": "自动预审中…",
      "Running…": "执行中…",
      Queued: "排队中",
      Succeeded: "成功",
      Failed: "失败",
      Cancelled: "已取消",
      "Timed out": "已超时",
      Denied: "已拒绝",
      "View details": "查看详情",
      "Collapse details": "收起详情",
      Command: "命令",
      Output: "输出",
      "Error": "错误",
      "Stderr": "标准错误",
      "Output summary": "输出摘要",
      "No output recorded.": "没有记录输出。",
      "Approval reason": "审批说明",
      "Auto review": "自动预审",
      "requested {time}": "请求于 {time}",
      "expires {time}": "截止 {time}",
      "completed {time}": "完成于 {time}",
      "{count} connections": "{count} 个连接",
      "{count} operations": "{count} 个操作",
      "{count} entries": "{count} 条记录",
      "{count} pending": "{count} 个待确认",
      "{count} active": "{count} 个进行中",
      "read-only connection": "只读连接",
      "write operation": "写操作",
      "read operation": "读操作",
      "Select a type": "选择类型",
      ssh: "SSH",
      mysql: "MySQL",
      postgres: "PostgreSQL",
      redis: "Redis",
      s3: "S3",
      key: "私钥",
      password: "密码",
      "Connection details": "连接信息",
      "Secret": "敏感信息",
      "You are editing a saved connection. Leave secret fields blank to keep their current values.": "正在编辑已保存的连接；敏感字段留空将保持原值。",
      "Testing uses the values above; nothing is saved.": "测试会使用上方当前填写的值，不会保存连接。",
      "Please review the fields marked below.": "请检查下面的字段。",
      "Host is required.": "主机必填。",
      "Name is required.": "名称必填。",
      "Invalid connection.": "连接信息无效。",
      "Back to connections": "返回连接列表",
      "The host panel did not respond. Retry in a moment.": "宿主面板没有响应，请稍后重试。",
      "Host unreachable": "无法连接宿主",
      "Nothing to show.": "暂无可显示内容。",
      "Read-only mode": "只读模式",
      "Endpoint": "Endpoint",
      "Database": "数据库",
      "Back": "返回",
    };

    function makeT(lang) {
      return function translate(en, vars) {
        let text = lang === "zh" && ZH[en] !== undefined ? ZH[en] : en;
        if (vars) {
          text = text.replace(/\{(\w+)\}/g, (_match, key) => {
            const value = vars[key];
            return value === undefined || value === null ? "" : String(value);
          });
        }
        return text;
      };
    }

    const uiBus = {
      value: { lang: "en", snap: null, error: "", loading: true, notice: null },
      listeners: new Set(),
    };
    let noticeTimer = null;

    function setUi(patch) {
      uiBus.value = { ...uiBus.value, ...(patch || {}) };
      for (const listener of Array.from(uiBus.listeners)) {
        try {
          listener(uiBus.value);
        } catch {
          // A subscriber must not break the other subscribers.
        }
      }
    }

    function currentLang() {
      return uiBus.value.lang === "zh" ? "zh" : "en";
    }

    function acceptState(state) {
      if (!state || typeof state !== "object") return;
      setUi({ snap: state, loading: false, error: "" });
    }

    function flash(tone, text) {
      if (noticeTimer) window.clearTimeout(noticeTimer);
      setUi({ notice: { tone, text } });
      noticeTimer = window.setTimeout(() => {
        setUi({ notice: null });
        noticeTimer = null;
      }, 4500);
    }

    function useUi() {
      const pair = React.useState(uiBus.value);
      const setLocal = pair[1];
      React.useEffect(() => {
        uiBus.listeners.add(setLocal);
        setLocal(uiBus.value);
        return () => uiBus.listeners.delete(setLocal);
      }, []);
      return pair[0];
    }

    async function api(action, payload, options) {
      const opts = options || {};
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 20000;
      const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const response = await fetch(API, {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ ...(payload || {}), action }),
          signal: controller ? controller.signal : undefined,
        });
        const text = await response.text();
        let json = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = null;
        }
        if (!json || typeof json !== "object") {
          return { ok: false, error: "HTTP " + response.status + ": " + String(text || "").slice(0, 180) };
        }
        if (!response.ok && typeof json.error !== "string") json.error = "HTTP " + response.status;
        return json;
      } catch (error) {
        const aborted = error && error.name === "AbortError";
        return { ok: false, error: aborted ? "请求超时（" + Math.round(timeoutMs / 1000) + " 秒）" : String((error && error.message) || error) };
      } finally {
        if (timer) window.clearTimeout(timer);
      }
    }

    async function refreshState() {
      const res = await api("state", { locale: currentLang() === "zh" ? "zh-CN" : "en" }, { timeoutMs: 8000 });
      if (res && res.ok && res.state) acceptState(res.state);
      else if (res && res.ok === false) setUi({ loading: false, error: res.error || "Host unreachable" });
    }

    const CSS = [
      ".dro-page{height:100%;min-height:0;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit;-webkit-font-smoothing:antialiased;}",
      ".dro-shell{max-width:1080px;margin:0 auto;padding:30px clamp(16px,3.2vw,42px) 70px;box-sizing:border-box;}",
      ".dro-header{display:flex;align-items:center;gap:14px;margin-bottom:22px;}",
      ".dro-logo{width:44px;height:44px;border-radius:13px;display:flex;align-items:center;justify-content:center;flex:none;color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent);}",
      ".dro-title{margin:0;font-size:22px;line-height:1.25;font-weight:650;letter-spacing:-.01em;}",
      ".dro-subtitle{margin-top:3px;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);}",
      ".dro-head-actions{margin-left:auto;display:flex;align-items:center;gap:8px;}",
      ".dro-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:6px 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.35;cursor:pointer;white-space:nowrap;transition:background .14s ease,border-color .14s ease,color .14s ease;}",
      ".dro-btn:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);}",
      ".dro-btn:focus-visible,.dro-input:focus-visible,.dro-select:focus-visible,.dro-textarea:focus-visible,.dro-tab:focus-visible,.dro-icon-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);outline-offset:1px;}",
      ".dro-btn.primary{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 62%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 18%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);font-weight:600;}",
      ".dro-btn.primary:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 27%,var(--dsw-alias-bg-layer-1));}",
      ".dro-btn.danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-border-l1));}",
      ".dro-btn.danger:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);}",
      ".dro-btn.ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary);}",
      ".dro-btn.ghost:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}",
      ".dro-btn.sm{min-height:29px;padding:4px 9px;font-size:12px;border-radius:8px;}",
      ".dro-btn:disabled{opacity:.48;cursor:default;}",
      ".dro-icon-btn{appearance:none;width:34px;height:34px;padding:0;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}",
      ".dro-icon-btn:hover{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);border-color:var(--dsw-alias-border-l1);}",
      ".dro-tabs{display:flex;gap:3px;border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:18px;overflow-x:auto;}",
      ".dro-tab{appearance:none;display:inline-flex;align-items:center;gap:6px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);padding:9px 12px 8px;font:inherit;font-size:13px;line-height:1.4;white-space:nowrap;cursor:pointer;margin-bottom:-1px;}",
      ".dro-tab:hover{color:var(--dsw-alias-label-primary);}",
      ".dro-tab.on{color:var(--dsw-alias-label-primary);font-weight:600;border-bottom-color:var(--dsw-alias-brand-primary);}",
      ".dro-count{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:19px;padding:0 6px;border-radius:999px;box-sizing:border-box;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1;font-variant-numeric:tabular-nums;}",
      ".dro-count.warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 18%,transparent);color:var(--dsw-alias-state-warn-primary);}",
      ".dro-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;}",
      ".dro-search{position:relative;flex:1 1 210px;min-width:170px;}",
      ".dro-search .dro-icon{position:absolute;left:10px;top:50%;transform:translateY(-50%);color:var(--dsw-alias-label-secondary);pointer-events:none;}",
      ".dro-search .dro-input{padding-left:33px;width:100%;}",
      ".dro-input,.dro-select,.dro-textarea{box-sizing:border-box;width:100%;min-height:36px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.45;padding:8px 10px;outline:none;}",
      ".dro-input:hover,.dro-select:hover,.dro-textarea:hover{border-color:var(--dsw-alias-border-l2);}",
      ".dro-input:focus,.dro-select:focus,.dro-textarea:focus{border-color:var(--dsw-alias-brand-primary);}",
      ".dro-input::placeholder,.dro-textarea::placeholder{color:color-mix(in srgb,var(--dsw-alias-label-secondary) 72%,transparent);}",
      ".dro-textarea{resize:vertical;min-height:92px;font-family:ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace;font-size:12px;line-height:1.55;}",
      ".dro-select{appearance:auto;padding-right:26px;}",
      ".dro-toolbar .dro-select{width:auto;min-width:122px;flex:0 0 auto;}",
      ".dro-card{border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);}",
      ".dro-list{display:flex;flex-direction:column;gap:10px;}",
      ".dro-conn{display:flex;align-items:flex-start;gap:14px;padding:15px 16px;transition:border-color .14s ease;}",
      ".dro-conn:hover{border-color:var(--dsw-alias-border-l2);}",
      ".dro-badge{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:46px;height:28px;padding:0 9px;box-sizing:border-box;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1;font-weight:700;letter-spacing:.03em;white-space:nowrap;}",
      ".dro-badge.ssh{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,transparent);}",
      ".dro-badge.mysql{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 25%,transparent);}",
      ".dro-badge.postgres{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 22%,transparent);}",
      ".dro-badge.redis{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 22%,transparent);}",
      ".dro-badge.s3{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,transparent);}",
      ".dro-conn-main{flex:1;min-width:0;}",
      ".dro-conn-name{font-size:14px;font-weight:600;line-height:1.45;overflow-wrap:anywhere;}",
      ".dro-target{margin-top:3px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}",
      ".dro-meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;}",
      ".dro-chip{display:inline-flex;align-items:center;gap:4px;min-height:22px;padding:2px 8px;box-sizing:border-box;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.35;}",
      ".dro-chip.ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 24%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 7%,transparent);}",
      ".dro-chip.warn{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 25%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 8%,transparent);}",
      ".dro-chip.err{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 25%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent);}",
      ".dro-chip.brand{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);}",
      ".dro-conn-actions{display:flex;align-items:center;justify-content:flex-end;gap:5px;flex-wrap:wrap;flex:0 0 auto;}",
      ".dro-empty{padding:46px 20px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.7;}",
      ".dro-empty-icon{width:48px;height:48px;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;border-radius:14px;border:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);color:var(--dsw-alias-label-secondary);}",
      ".dro-empty-title{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary);margin-bottom:4px;}",
      ".dro-spinner{width:26px;height:26px;border-radius:50%;border:2px solid var(--dsw-alias-border-l1);border-top-color:var(--dsw-alias-brand-primary);animation:droSpin 1s linear infinite;margin:0 auto 10px;}",
      ".dro-notice{display:flex;align-items:flex-start;gap:9px;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:12.5px;line-height:1.55;margin-bottom:14px;color:var(--dsw-alias-label-primary);}",
      ".dro-notice.success{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 7%,var(--dsw-alias-bg-layer-1));}",
      ".dro-notice.error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 32%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,var(--dsw-alias-bg-layer-1));}",
      ".dro-notice.warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 32%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,var(--dsw-alias-bg-layer-1));}",
      ".dro-notice .dro-icon{flex:none;margin-top:2px;}",
      ".dro-notice-main{flex:1;min-width:0;overflow-wrap:anywhere;}",
      ".dro-notice-close{flex:none;margin:-3px -3px 0 0;}",
      ".dro-section-label{font-size:11px;line-height:1.5;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);margin:0 0 8px;}",
      ".dro-op{padding:13px 15px;}",
      ".dro-op + .dro-op{margin-top:10px;}",
      ".dro-op-head{display:flex;align-items:flex-start;gap:9px;}",
      ".dro-dot{width:8px;height:8px;flex:none;border-radius:50%;margin-top:6px;background:var(--dsw-alias-state-idle-primary);}",
      ".dro-dot.ok{background:var(--dsw-alias-state-success-primary);}",
      ".dro-dot.error{background:var(--dsw-alias-state-error-primary);}",
      ".dro-dot.warn{background:var(--dsw-alias-state-warn-primary);}",
      ".dro-dot.running{background:var(--dsw-alias-brand-primary);animation:droPulse 1.5s ease-in-out infinite;}",
      ".dro-op-main{flex:1;min-width:0;}",
      ".dro-op-summary{font-size:13px;line-height:1.55;font-weight:550;overflow-wrap:anywhere;}",
      ".dro-op-meta{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;margin-top:5px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);}",
      ".dro-op-actions{display:flex;align-items:center;gap:5px;flex:none;flex-wrap:wrap;justify-content:flex-end;}",
      ".dro-pre{margin:8px 0 0;padding:10px 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto;}",
      ".dro-details{margin-top:9px;font-size:12px;color:var(--dsw-alias-label-secondary);}",
      ".dro-details summary{cursor:pointer;user-select:none;width:fit-content;border-radius:4px;padding:1px 0;}",
      ".dro-details summary:hover{color:var(--dsw-alias-label-primary);}",
      ".dro-detail-label{font-size:11px;font-weight:600;letter-spacing:.03em;color:var(--dsw-alias-label-secondary);margin:10px 0 0;}",
      ".dro-stream{overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,transparent);}",
      ".dro-stream-row{padding:8px 10px;border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-border-l1) 70%,transparent);cursor:pointer;transition:background .12s ease;}",
      ".dro-stream-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);}",
      ".dro-stream-row.expanded{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 4%,transparent);}",
      ".dro-stream-row:last-child{border-bottom:0;}",
      ".dro-stream-line{display:flex;align-items:center;gap:7px;min-width:0;}",
      ".dro-stream-line .dro-dot{margin-top:0;}",
      ".dro-stream-summary{flex:1;min-width:0;font-size:12.5px;line-height:1.45;font-weight:550;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".dro-stream-time{flex:none;font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap;}",
      ".dro-stream-meta{display:flex;align-items:center;flex-wrap:wrap;gap:2px 7px;margin:3px 0 0 15px;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);}",
      ".dro-stream-meta > span{white-space:nowrap;}",
      ".dro-stream-status.ok{color:var(--dsw-alias-state-success-primary);}",
      ".dro-stream-status.error{color:var(--dsw-alias-state-error-primary);}",
      ".dro-stream-status.warn{color:var(--dsw-alias-state-warn-primary);}",
      ".dro-stream-status.running{color:var(--dsw-alias-brand-primary);}",
      ".dro-stream-links{margin-left:auto;display:inline-flex;align-items:center;gap:8px;white-space:nowrap;}",
      ".dro-link-btn{appearance:none;padding:0;border:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:11px;line-height:1.45;cursor:pointer;text-decoration:none;}",
      ".dro-link-btn:hover{text-decoration:underline;}",
      ".dro-link-btn.danger{color:var(--dsw-alias-state-error-primary);}",
      ".dro-link-btn:disabled{opacity:.45;cursor:default;text-decoration:none;}",
      ".dro-link-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);outline-offset:2px;border-radius:3px;}",
      ".dro-stream-error{margin:2px 0 0 15px;font-size:10.5px;line-height:1.45;color:var(--dsw-alias-state-error-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".dro-stream-detail{margin-top:6px;padding:7px 0 2px 15px;border-top:1px dashed color-mix(in srgb,var(--dsw-alias-border-l1) 75%,transparent);}",
      ".dro-stream-detail .dro-detail-label{margin-top:6px;font-size:10.5px;}",
      ".dro-stream-detail .dro-pre{margin-top:4px;padding:7px 8px;font-size:10.5px;line-height:1.55;max-height:240px;}",
      ".dro-stream-foot{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:4px 10px;padding:7px 2px 0;}",
      ".dro-stream-foot-note{font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);}",
      ".dro-stream-foot-links{margin-left:auto;display:inline-flex;align-items:center;flex-wrap:wrap;gap:10px;}",
      ".dro-context-menu{position:fixed;z-index:10060;min-width:156px;padding:4px;box-sizing:border-box;border-radius:9px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);box-shadow:0 12px 32px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);}",
      ".dro-context-item{appearance:none;display:flex;align-items:center;width:100%;padding:6px 9px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.45;text-align:left;cursor:pointer;white-space:nowrap;}",
      ".dro-context-item:hover:not(:disabled),.dro-context-item:focus-visible{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);outline:none;}",
      ".dro-context-item:disabled{opacity:.42;cursor:default;}",
      ".dro-approval{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 55%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 6%,var(--dsw-alias-bg-layer-1));padding:15px 16px;margin-bottom:12px;}",
      ".dro-approval-title{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:650;line-height:1.5;color:var(--dsw-alias-state-warn-primary);}",
      ".dro-approval-sub{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);margin-top:4px;}",
      ".dro-approval .dro-pre{background:var(--dsw-alias-bg-layer-1);}",
      ".dro-approval-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;}",
      ".dro-approval-reason{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-primary);margin-top:9px;overflow-wrap:anywhere;}",
      ".dro-backdrop{position:fixed;inset:0;z-index:10040;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:color-mix(in srgb,var(--dsw-alias-bg-base) 68%,transparent);backdrop-filter:blur(4px);}",
      ".dro-dialog{width:min(760px,100%);max-height:min(90vh,920px);display:flex;flex-direction:column;overflow:hidden;border-radius:16px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 24px 70px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);}",
      ".dro-dialog.small{width:min(480px,100%);}",
      ".dro-dialog-head{display:flex;align-items:center;gap:10px;padding:16px 20px 13px;border-bottom:1px solid var(--dsw-alias-border-l1);flex:none;}",
      ".dro-dialog-title{margin:0;font-size:15px;line-height:1.45;font-weight:650;flex:1;min-width:0;overflow-wrap:anywhere;}",
      ".dro-dialog-body{padding:17px 20px 20px;overflow:auto;min-height:0;flex:1;}",
      ".dro-dialog-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:13px 20px;border-top:1px solid var(--dsw-alias-border-l1);flex:none;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2%,transparent);}",
      ".dro-spacer{flex:1;min-width:6px;}",
      ".dro-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 16px;}",
      ".dro-field{display:flex;flex-direction:column;gap:5px;min-width:0;}",
      ".dro-field.full{grid-column:1/-1;}",
      ".dro-label{font-size:12px;line-height:1.5;font-weight:550;color:var(--dsw-alias-label-primary);}",
      ".dro-req{color:var(--dsw-alias-state-error-primary);}",
      ".dro-hint{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);}",
      ".dro-check{display:flex;align-items:flex-start;gap:8px;font-size:12.5px;line-height:1.55;cursor:pointer;color:var(--dsw-alias-label-primary);}",
      ".dro-check input{accent-color:var(--dsw-alias-brand-primary);width:15px;height:15px;margin:3px 0 0;flex:none;}",
      ".dro-help{margin:0 0 14px;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary);}",
      ".dro-divider{grid-column:1/-1;height:1px;background:var(--dsw-alias-border-l1);margin:2px 0;}",
      ".dro-form-section{grid-column:1/-1;font-size:11px;line-height:1.5;font-weight:650;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);margin-top:2px;}",
      ".dro-toast{position:fixed;right:20px;bottom:22px;z-index:10050;width:min(350px,calc(100vw - 32px));display:flex;align-items:flex-start;gap:10px;padding:12px 13px;box-sizing:border-box;border-radius:13px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1));background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 16px 45px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);pointer-events:auto;}",
      ".dro-toast-icon{width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;flex:none;color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 13%,transparent);}",
      ".dro-toast-main{flex:1;min-width:0;}",
      ".dro-toast-title{font-size:12.5px;line-height:1.5;font-weight:650;}",
      ".dro-toast-sub{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);margin-top:2px;overflow-wrap:anywhere;}",
      ".dro-sidepanel .dro-shell{padding:14px 12px 52px;max-width:none;}",
      ".dro-sidepanel .dro-header{gap:9px;margin-bottom:13px;flex-wrap:nowrap;}",
      ".dro-sidepanel .dro-logo{width:32px;height:32px;border-radius:9px;}",
      ".dro-sidepanel .dro-title{font-size:16px;}",
      ".dro-sidepanel .dro-subtitle{display:none;}",
      ".dro-sidepanel .dro-head-actions{gap:4px;min-width:0;flex:0 0 auto;}",
      ".dro-sidepanel .dro-head-actions > .dro-chip{display:none;}",
      ".dro-sidepanel .dro-head-actions .dro-btn{min-height:30px;padding:5px 7px;font-size:11.5px;gap:4px;}",
      ".dro-sidepanel .dro-tabs{gap:0;margin-bottom:12px;}",
      ".dro-sidepanel .dro-tab{padding:8px 8px 7px;font-size:12px;gap:4px;}",
      ".dro-sidepanel .dro-toolbar{gap:7px;margin-bottom:11px;}",
      ".dro-sidepanel .dro-toolbar .dro-search{flex:1 1 140px;min-width:130px;}",
      ".dro-sidepanel .dro-toolbar .dro-select{min-width:92px;max-width:120px;font-size:12px;min-height:34px;padding:6px 22px 6px 8px;}",
      ".dro-sidepanel .dro-toolbar > .dro-btn{min-height:34px;padding:6px 9px;font-size:12px;}",
      ".dro-sidepanel .dro-conn{flex-wrap:wrap;gap:9px;padding:12px;}",
      ".dro-sidepanel .dro-conn-actions{width:100%;justify-content:flex-start;padding-left:0;gap:4px;}",
      ".dro-sidepanel .dro-target{font-size:11px;}",
      ".dro-sidepanel .dro-list{gap:9px;}",
      ".dro-sidepanel .dro-section-label{font-size:10.5px;}",
      ".dro-sidepanel .dro-op{padding:11px 12px;}",
      ".dro-sidepanel .dro-empty{padding:34px 12px;}",
      ".dro-sidepanel .dro-detail-label,.dro-sidepanel .dro-pre{font-size:11px;}",
      ".dro-sidepanel .dro-notice{padding:9px 10px;font-size:12px;}",
      ".dro-header-trigger{appearance:none;display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 65%,transparent);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap;flex:none;}",
      ".dro-header-trigger:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);}",
      ".dro-header-trigger:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,transparent);outline-offset:1px;}",
      ".dro-header-pending{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:999px;background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base);font-size:9px;font-weight:700;line-height:1;}",
      "@keyframes droPulse{0%,100%{opacity:1;transform:scale(1);}50%{opacity:.5;transform:scale(.85);}}",
      "@keyframes droSpin{to{transform:rotate(360deg);}}",
      "@media (max-width:720px){.dro-shell{padding:20px 14px 54px;}.dro-header{align-items:flex-start;flex-wrap:wrap;}.dro-head-actions{margin-left:0;width:100%;}.dro-conn{flex-wrap:wrap;gap:10px;}.dro-conn-actions{width:100%;justify-content:flex-start;padding-left:60px;box-sizing:border-box;}.dro-form-grid{grid-template-columns:minmax(0,1fr);}.dro-backdrop{padding:10px;}.dro-dialog{max-height:94vh;border-radius:13px;}.dro-dialog-head,.dro-dialog-body,.dro-dialog-foot{padding-left:15px;padding-right:15px;}.dro-toast{right:12px;bottom:12px;}.dro-op-actions{width:100%;justify-content:flex-start;padding-left:17px;box-sizing:border-box;}.dro-op-head{flex-wrap:wrap;}}",
      "@media (max-width:640px){.dro-header-trigger-label{display:none;}}",
      "@media (prefers-reduced-motion:reduce){.dro-dot.running{animation:none;}.dro-btn{transition:none;}}",
    ].join("\n");

    const ICONS = {
      remote: ["M4 5h16v5H4z", "M4 14h16v5H4z", "M7.5 7.5h.01", "M7.5 16.5h.01", "M14 17.5h3"],
      settings: ["M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z", "M12 2.2v3.1", "M12 18.7v3.1", "M4.3 4.3l2.2 2.2", "M17.5 17.5l2.2 2.2", "M2.2 12h3.1", "M18.7 12h3.1", "M4.3 19.7l2.2-2.2", "M17.5 6.5l2.2-2.2"],
      close: ["M6 6l12 12", "M18 6L6 18"],
      plus: ["M12 5v14", "M5 12h14"],
      search: ["M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z", "M16 16l4.5 4.5"],
      refresh: ["M20 11a8 8 0 0 0-14.7-4.2L4 8", "M4 4v4h4", "M4 13a8 8 0 0 0 14.7 4.2L20 16", "M20 20v-4h-4"],
      trash: ["M4 7h16", "M9 7V4h6v3", "M6.5 7l.9 12.5h9.2L17.5 7", "M10 11v5", "M14 11v5"],
      edit: ["M4 20h4.2L19 9.2 14.8 5 4 15.8V20Z", "M13.2 6.6l4.2 4.2"],
      play: ["M8 5l11 7-11 7V5Z"],
      check: ["M5 12.5l4.6 4.6L19 7.5"],
      warning: ["M12 3.5L2.8 19.5h18.4L12 3.5Z", "M12 9v4.7", "M12 16.8h.01"],
      clock: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 7v5l3.4 2"],
      shield: ["M12 3l7.5 3v5.4c0 4.6-3.1 8-7.5 9.6-4.4-1.6-7.5-5-7.5-9.6V6L12 3Z", "M8.7 12l2.3 2.3 4.3-4.8"],
      back: ["M19 12H5", "M11 6l-6 6 6 6"],
      key: ["M14.5 7.5a3.5 3.5 0 1 1-6.9 1L3 13v4h4v-2h2v-2h1.8l.9-.9a3.5 3.5 0 0 0 2.8-2.6Z", "M15 8h.01"],
      copy: ["M9 9h11v11H9V9Z", "M5 15H4V4h11v1"],
    };

    function Icon(props) {
      const paths = ICONS[props.name] || ICONS.remote;
      return h(
        "svg",
        {
          className: "dro-icon " + (props.className || ""),
          width: props.size || 16,
          height: props.size || 16,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: props.strokeWidth || 1.7,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": true,
          style: { display: "block", flex: "none", ...(props.style || {}) },
        },
        ...paths.map((d, index) => h("path", { key: index, d }))
      );
    }

    function kindLabel(kind) {
      if (kind === "postgres") return "PostgreSQL";
      if (kind === "redis") return "Redis";
      if (kind === "mysql") return "MySQL";
      if (kind === "ssh") return "SSH";
      if (kind === "s3") return "S3";
      return String(kind || "");
    }

    function kindBadgeText(kind) {
      if (kind === "postgres") return "PG";
      if (kind === "mysql") return "SQL";
      if (kind === "redis") return "REDIS";
      if (kind === "ssh") return "SSH";
      if (kind === "s3") return "S3";
      return String(kind || "").toUpperCase();
    }

    function KindBadge(props) {
      return h("span", { className: "dro-badge " + String(props.kind || "") }, kindBadgeText(props.kind));
    }

    function formatTime(ts, lang) {
      if (!ts) return "";
      try {
        return new Date(ts).toLocaleString(lang === "zh" ? "zh-CN" : "en-US", {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        });
      } catch {
        return new Date(ts).toLocaleString();
      }
    }

    function formatCompactTime(ts, lang) {
      if (!ts) return "";
      const date = new Date(ts);
      if (Number.isNaN(date.getTime())) return "";
      const now = new Date();
      try {
        const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
        return date.toLocaleString(lang === "zh" ? "zh-CN" : "en-US", {
          ...(sameDay ? {} : { month: "2-digit", day: "2-digit" }),
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        });
      } catch {
        return date.toLocaleTimeString();
      }
    }

    function formatDuration(ms) {
      const value = Math.max(0, Number(ms) || 0);
      if (value < 1000) return Math.round(value) + " ms";
      if (value < 10000) return (value / 1000).toFixed(1) + " s";
      return Math.round(value / 1000) + " s";
    }

    function operationOutputText(op) {
      const parts = [];
      if (op && op.stdout) parts.push(String(op.stdout));
      if (op && op.stderr) parts.push(String(op.stderr));
      if (op && op.error) parts.push(String(op.error));
      return parts.join("\n");
    }

    async function copyClipboardText(text, host) {
      const value = String(text ?? "");
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(value);
          return;
        }
      } catch {
        // Fall through to the selection-based copy path.
      }
      const area = document.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      area.style.top = "0";
      const parent = host || document.body;
      parent.appendChild(area);
      try {
        area.focus();
        area.select();
        const copied = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
        if (!copied) throw new Error("clipboard unavailable");
      } finally {
        area.remove();
      }
    }

    function statusInfo(status, t) {
      switch (status) {
        case "ok": return { label: t("Succeeded"), tone: "ok" };
        case "error": return { label: t("Failed"), tone: "error" };
        case "cancelled": return { label: t("Cancelled"), tone: "" };
        case "timeout": return { label: t("Timed out"), tone: "warn" };
        case "denied": return { label: t("Denied"), tone: "error" };
        case "running": return { label: t("Running…"), tone: "running" };
        case "approving": return { label: t("Auto review in progress…"), tone: "running" };
        case "waiting_confirm": return { label: t("Waiting for confirmation"), tone: "warn" };
        case "queued": return { label: t("Queued"), tone: "" };
        default: return { label: String(status || ""), tone: "" };
      }
    }

    function isActiveStatus(status) {
      return status === "queued" || status === "running" || status === "waiting_confirm" || status === "approving";
    }

    function approvalLabel(value, t) {
      if (!value || value === "inherit") return "";
      if (value === "writes") return t("Writes only");
      if (value === "all") return t("All operations");
      return String(value);
    }

    function reviewDecisionLabel(value, t) {
      if (value === "approve") return t("Approved");
      if (value === "confirm") return t("Needs confirmation");
      if (value === "unavailable") return t("Unavailable");
      return String(value || "");
    }

    function Modal(props) {
      const ref = React.useRef(null);
      const onCloseRef = React.useRef(props.onClose);
      const busyRef = React.useRef(props.busy === true);
      const closeOnBackdropRef = React.useRef(props.closeOnBackdrop !== false);
      onCloseRef.current = props.onClose;
      busyRef.current = props.busy === true;
      closeOnBackdropRef.current = props.closeOnBackdrop !== false;
      React.useEffect(() => {
        const previous = document.activeElement;
        const el = ref.current;
        if (!el) return undefined;
        const focusables = () =>
          Array.from(el.querySelectorAll("input,select,textarea,button,[tabindex]:not([tabindex='-1'])"))
            .filter((node) => !node.disabled && node.getAttribute("aria-hidden") !== "true");
        const focusInitial = () => {
          const items = focusables();
          const first = items.find((node) => node.tagName !== "BUTTON") || items[0];
          try {
            if (first) first.focus();
            else el.focus();
          } catch {
            // ignore focus failure
          }
        };
        focusInitial();
        const onKeyDown = (event) => {
          if (event.key === "Escape") {
            if (!busyRef.current) {
              event.preventDefault();
              event.stopPropagation();
              onCloseRef.current();
            }
            return;
          }
          if (event.key !== "Tab") return;
          const items = focusables();
          if (!items.length) {
            event.preventDefault();
            return;
          }
          const firstItem = items[0];
          const lastItem = items[items.length - 1];
          const active = document.activeElement;
          if (!el.contains(active)) {
            event.preventDefault();
            firstItem.focus();
          } else if (event.shiftKey && active === firstItem) {
            event.preventDefault();
            lastItem.focus();
          } else if (!event.shiftKey && active === lastItem) {
            event.preventDefault();
            firstItem.focus();
          }
        };
        // Listen on the document so clicking a non-closing backdrop cannot
        // strand focus outside the dialog and make Escape stop working.
        document.addEventListener("keydown", onKeyDown, true);
        return () => {
          document.removeEventListener("keydown", onKeyDown, true);
          try {
            if (previous && typeof previous.focus === "function") previous.focus();
          } catch {
            // ignore focus restoration failure
          }
        };
      }, []);
      const closeOnBackdrop = props.closeOnBackdrop !== false;
      return h(
        "div",
        {
          className: "dro-backdrop",
          onMouseDown: (event) => {
            if (event.target !== event.currentTarget) return;
            if (closeOnBackdropRef.current && !busyRef.current) {
              onCloseRef.current();
              return;
            }
            // A non-closing backdrop must not let focus escape the modal.
            event.preventDefault();
            const el = ref.current;
            if (!el) return;
            const first = el.querySelector("input,select,textarea,button,[tabindex]:not([tabindex='-1'])");
            try {
              if (first && !first.disabled) first.focus();
              else el.focus();
            } catch {
              // ignore focus failure
            }
          },
        },
        h(
          "div",
          {
            ref,
            className: "dro-dialog" + (props.small ? " small" : ""),
            role: "dialog",
            "aria-modal": "true",
            "aria-label": props.title,
            tabIndex: -1,
          },
          h(
            "div",
            { className: "dro-dialog-head" },
            h("h2", { className: "dro-dialog-title" }, props.title),
            h("button", { type: "button", className: "dro-icon-btn", "aria-label": props.t("Close"), title: props.t("Close"), onClick: props.busy ? undefined : props.onClose, disabled: props.busy }, h(Icon, { name: "close", size: 17 }))
          ),
          h("div", { className: "dro-dialog-body" }, props.children),
          props.footer ? h("div", { className: "dro-dialog-foot" }, ...props.footer) : null
        )
      );
    }

    function Field(props) {
      return h(
        "label",
        { className: "dro-field" + (props.full ? " full" : "") },
        h("span", { className: "dro-label" }, props.label, props.required ? h("span", { className: "dro-req" }, " *") : null),
        props.children,
        props.hint ? h("span", { className: "dro-hint" }, props.hint) : null
      );
    }

    function TextField(props) {
      return h(
        Field,
        { label: props.label, required: props.required, full: props.full, hint: props.hint },
        h("input", {
          className: "dro-input",
          type: props.type || "text",
          value: props.value === undefined || props.value === null ? "" : String(props.value),
          placeholder: props.placeholder || "",
          autoComplete: "off",
          spellCheck: false,
          disabled: props.disabled,
          required: props.required === true,
          "aria-required": props.required === true ? "true" : undefined,
          min: props.min,
          max: props.max,
          step: props.step,
          onChange: (event) => props.onChange(event.target.value),
        })
      );
    }

    function TextAreaField(props) {
      return h(
        Field,
        { label: props.label, required: props.required, full: props.full, hint: props.hint },
        h("textarea", {
          className: "dro-textarea",
          value: props.value === undefined || props.value === null ? "" : String(props.value),
          placeholder: props.placeholder || "",
          rows: props.rows || 5,
          spellCheck: false,
          required: props.required === true,
          "aria-required": props.required === true ? "true" : undefined,
          onChange: (event) => props.onChange(event.target.value),
        })
      );
    }

    function SelectField(props) {
      return h(
        Field,
        { label: props.label, required: props.required, full: props.full, hint: props.hint },
        h(
          "select",
          {
            className: "dro-select",
            value: props.value === undefined || props.value === null ? "" : String(props.value),
            disabled: props.disabled,
            required: props.required === true,
            "aria-required": props.required === true ? "true" : undefined,
            onChange: (event) => props.onChange(event.target.value),
          },
          ...(props.options || []).map((option) => h("option", { key: String(option.value), value: option.value }, option.label))
        )
      );
    }

    function CheckField(props) {
      return h(
        "label",
        { className: "dro-field" + (props.full ? " full" : "") },
        h(
          "span",
          { className: "dro-check" },
          h("input", { type: "checkbox", checked: props.checked === true, onChange: (event) => props.onChange(event.target.checked) }),
          h("span", null, props.label)
        ),
        props.hint ? h("span", { className: "dro-hint" }, props.hint) : null
      );
    }

    function EmptyState(props) {
      return h(
        "div",
        { className: "dro-card dro-empty" },
        h("div", { className: "dro-empty-icon" }, h(Icon, { name: props.icon || "remote", size: 24 })),
        h("div", { className: "dro-empty-title" }, props.title),
        props.description ? h("div", null, props.description) : null,
        props.action ? h("div", { style: { marginTop: 16 } }, props.action) : null
      );
    }

    function ConnectionForm(props) {
      const t = props.t;
      const lang = props.lang;
      const initial = props.initial;
      const editing = Boolean(initial);
      const firstKind = initial && initial.kind ? initial.kind : "ssh";
      const [form, setForm] = React.useState(() => ({
        kind: firstKind,
        name: initial && initial.name ? initial.name : "",
        tags: initial && Array.isArray(initial.tags) ? initial.tags.join(", ") : "",
        readOnly: initial ? initial.readOnly === true : false,
        approvalScope: initial && initial.approvalScope ? initial.approvalScope : "inherit",
        host: initial && initial.host ? initial.host : "",
        port: initial && initial.port ? initial.port : 22,
        username: initial && initial.username ? initial.username : "",
        auth: initial && initial.auth ? initial.auth : "key",
        sshKey: "",
        sshPassphrase: "",
        sshPassword: "",
        dbHost: initial && initial.dbHost ? initial.dbHost : "",
        dbPort: initial && initial.dbPort ? initial.dbPort : firstKind === "mysql" ? 3306 : firstKind === "postgres" ? 5432 : firstKind === "redis" ? 6379 : 3306,
        dbName: initial && initial.dbName ? initial.dbName : firstKind === "redis" ? "0" : "",
        dbUser: initial && initial.dbUser ? initial.dbUser : "",
        dbPassword: "",
        sshTunnel: initial && initial.sshTunnel ? initial.sshTunnel : "",
        s3Endpoint: initial && initial.s3Endpoint ? initial.s3Endpoint : "",
        s3Region: initial && initial.s3Region ? initial.s3Region : "us-east-1",
        s3Bucket: initial && initial.s3Bucket ? initial.s3Bucket : "",
        s3AccessKeyId: initial && initial.s3AccessKeyId ? initial.s3AccessKeyId : "",
        s3SecretAccessKey: "",
        s3SessionToken: "",
        s3VirtualHostedStyle: initial ? initial.s3VirtualHostedStyle === true : false,
      }));
      const [errors, setErrors] = React.useState([]);
      const [notice, setNotice] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      const [testing, setTesting] = React.useState(false);
      const savedSecret = editing && initial && initial.hasSecrets === true;
      const sshSecretSaved = editing && initial && initial.kind === "ssh" && initial.hasSecrets === true && initial.auth === form.auth;
      const sshConnections = (props.connections || []).filter((conn) => conn.kind === "ssh" && (!editing || conn.id !== initial.id));
      const secretHint = savedSecret ? t("Leave blank to keep the saved value.") : "";

      function update(patch) {
        setForm((prev) => ({ ...prev, ...patch }));
      }

      function onKindChange(kind) {
        const port = kind === "mysql" ? 3306 : kind === "postgres" ? 5432 : kind === "redis" ? 6379 : 3306;
        update({ kind, dbPort: port, dbName: kind === "redis" ? "0" : form.dbName === "0" ? "" : form.dbName });
      }

      function buildPayload() {
        const tags = String(form.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean);
        const payload = {
          name: form.name,
          kind: form.kind,
          tags,
          readOnly: form.readOnly === true,
          approvalScope: form.approvalScope,
        };
        if (editing) payload.id = initial.id;
        if (form.kind === "ssh") {
          Object.assign(payload, {
            host: form.host,
            port: form.port === "" ? 22 : Number(form.port),
            username: form.username,
            auth: form.auth,
            sshKey: form.sshKey,
            sshPassphrase: form.sshPassphrase,
            sshPassword: form.sshPassword,
          });
        } else if (form.kind === "s3") {
          Object.assign(payload, {
            s3Endpoint: form.s3Endpoint,
            s3Region: form.s3Region,
            s3Bucket: form.s3Bucket,
            s3AccessKeyId: form.s3AccessKeyId,
            s3SecretAccessKey: form.s3SecretAccessKey,
            s3SessionToken: form.s3SessionToken,
            s3VirtualHostedStyle: form.s3VirtualHostedStyle === true,
          });
        } else {
          Object.assign(payload, {
            dbHost: form.dbHost,
            dbPort: form.dbPort === "" ? (form.kind === "mysql" ? 3306 : form.kind === "postgres" ? 5432 : 6379) : Number(form.dbPort),
            dbName: form.dbName,
            dbUser: form.dbUser,
            dbPassword: form.dbPassword,
            sshTunnel: form.kind === "s3" ? "" : form.sshTunnel,
          });
        }
        return payload;
      }

      async function runTest() {
        if (testing || saving) return;
        setTesting(true);
        setNotice(null);
        const res = await api("testConnection", { connection: buildPayload() }, { timeoutMs: 40000 });
        setTesting(false);
        if (res.ok) setNotice({ tone: "success", text: t("Connection test succeeded.") + (res.elapsedMs ? " (" + formatDuration(res.elapsedMs) + ")" : "") });
        else setNotice({ tone: "error", text: res.error || t("Connection test failed") });
      }

      async function submit() {
        if (saving || testing) return;
        setSaving(true);
        setErrors([]);
        const res = await api("saveConnection", { connection: buildPayload() });
        setSaving(false);
        if (!res.ok) {
          setErrors(Array.isArray(res.errors) && res.errors.length ? res.errors : [res.error || t("Request failed")]);
          return;
        }
        if (res.state) acceptState(res.state);
        flash("success", t("Connection saved."));
        props.onSaved(res);
      }

      const kindOptions = [
        { value: "ssh", label: "SSH" },
        { value: "mysql", label: "MySQL" },
        { value: "postgres", label: "PostgreSQL" },
        { value: "redis", label: "Redis" },
        { value: "s3", label: "S3" },
      ];

      return h(
        Modal,
        {
          title: editing ? t("Edit connection") : t("New connection title"),
          t,
          onClose: props.onClose,
          busy: saving,
          footer: [
            h("button", { key: "test", type: "button", className: "dro-btn", onClick: runTest, disabled: saving || testing }, h(Icon, { name: "shield", size: 15 }), testing ? t("Testing…") : t("Test connection")),
            h("span", { key: "spacer", className: "dro-spacer" }),
            h("button", { key: "cancel", type: "button", className: "dro-btn ghost", onClick: props.onClose, disabled: saving }, t("Cancel")),
            h("button", { key: "save", type: "button", className: "dro-btn primary", onClick: submit, disabled: saving || testing }, saving ? t("Saving…") : t("Save")),
          ],
        },
        h(
          "div",
          null,
          editing ? h("p", { className: "dro-help" }, t("You are editing a saved connection. Leave secret fields blank to keep their current values.")) : null,
          errors.length
            ? h(
                "div",
                { className: "dro-notice error", role: "alert" },
                h(Icon, { name: "warning", size: 16 }),
                h(
                  "div",
                  { className: "dro-notice-main" },
                  h("div", { style: { fontWeight: 600, marginBottom: errors.length > 1 ? 4 : 0 } }, t("Please review the fields marked below.")),
                  errors.length > 1 ? h("ul", { style: { margin: "2px 0 0", paddingLeft: 18 } }, ...errors.map((error, index) => h("li", { key: index }, error))) : h("div", null, errors[0])
                )
              )
            : null,
          notice
            ? h(
                "div",
                { className: "dro-notice " + notice.tone, role: notice.tone === "error" ? "alert" : "status" },
                h(Icon, { name: notice.tone === "error" ? "warning" : "check", size: 16 }),
                h("div", { className: "dro-notice-main" }, notice.text)
              )
            : null,
          h(
            "div",
            { className: "dro-form-grid" },
            h("div", { className: "dro-form-section" }, t("Connection details")),
            h(TextField, { label: t("Name"), value: form.name, onChange: (value) => update({ name: value }), required: true, full: true, placeholder: t("prod-web / reporting-db") }),
            h(SelectField, { label: t("Type"), value: form.kind, options: kindOptions, onChange: onKindChange, disabled: editing, full: true }),
            h(TextField, { label: t("Tags"), value: form.tags, onChange: (value) => update({ tags: value }), full: true, hint: t("Comma separated") }),
            form.kind === "ssh"
              ? [
                  h(TextField, { key: "host", label: t("Host"), value: form.host, onChange: (value) => update({ host: value }), required: true }),
                  h(TextField, { key: "port", label: t("Port"), value: form.port, onChange: (value) => update({ port: value }), required: true, type: "number", min: 1, max: 65535 }),
                  h(TextField, { key: "user", label: t("Username"), value: form.username, onChange: (value) => update({ username: value }), required: true }),
                  h(SelectField, { key: "auth", label: t("Authentication"), value: form.auth, options: [{ value: "key", label: t("key") }, { value: "password", label: t("password") }], onChange: (value) => update({ auth: value }) }),
                  form.auth === "key"
                    ? h(TextAreaField, { key: "key", label: t("Private key (PEM)"), value: form.sshKey, onChange: (value) => update({ sshKey: value }), required: !sshSecretSaved, full: true, rows: 6, placeholder: sshSecretSaved ? t("Leave blank to keep the saved value.") : "-----BEGIN OPENSSH PRIVATE KEY-----", hint: sshSecretSaved ? secretHint : t("Saved secrets are never shown again.") })
                    : h(TextField, { key: "pw", label: t("Password"), value: form.sshPassword, onChange: (value) => update({ sshPassword: value }), required: !sshSecretSaved, type: "password", full: true, placeholder: sshSecretSaved ? t("Leave blank to keep the saved value.") : "", hint: sshSecretSaved ? secretHint : "" }),
                  form.auth === "key"
                    ? h(TextField, { key: "pass", label: t("Passphrase"), value: form.sshPassphrase, onChange: (value) => update({ sshPassphrase: value }), type: "password", full: true, placeholder: sshSecretSaved ? t("Leave blank to keep the saved value.") : "", hint: sshSecretSaved ? secretHint : "" })
                    : null,
                ]
              : null,
            form.kind === "mysql" || form.kind === "postgres" || form.kind === "redis"
              ? [
                  h(TextField, { key: "dbh", label: t("Database host"), value: form.dbHost, onChange: (value) => update({ dbHost: value }), required: true }),
                  h(TextField, { key: "dbp", label: t("Port"), value: form.dbPort, onChange: (value) => update({ dbPort: value }), required: true, type: "number", min: 1, max: 65535 }),
                  h(TextField, { key: "dbn", label: form.kind === "redis" ? t("Redis database index") : t("Database name"), value: form.dbName, onChange: (value) => update({ dbName: value }), required: form.kind !== "redis" }),
                  h(TextField, { key: "dbu", label: t("Database user"), value: form.dbUser, onChange: (value) => update({ dbUser: value }), required: form.kind !== "redis" }),
                  h(TextField, { key: "dbpw", label: t("Password"), value: form.dbPassword, onChange: (value) => update({ dbPassword: value }), required: !savedSecret && form.kind !== "redis", type: "password", placeholder: savedSecret ? t("Leave blank to keep the saved value.") : "", hint: savedSecret ? secretHint : "" }),
                  h(SelectField, { key: "tunnel", label: t("SSH tunnel"), value: form.sshTunnel, options: [{ value: "", label: t("No tunnel") }, ...sshConnections.map((conn) => ({ value: conn.id, label: (conn.name || conn.id) + " (" + conn.host + ":" + (conn.port || 22) + ")" }))], onChange: (value) => update({ sshTunnel: value }), hint: t("SSH tunnel uses another saved SSH connection.") }),
                ]
              : null,
            form.kind === "s3"
              ? [
                  h(TextField, { key: "s3e", label: t("Endpoint (optional)"), value: form.s3Endpoint, onChange: (value) => update({ s3Endpoint: value }), full: true, placeholder: "https://s3.example.com" }),
                  h(TextField, { key: "s3r", label: t("Region"), value: form.s3Region, onChange: (value) => update({ s3Region: value }), required: true }),
                  h(TextField, { key: "s3b", label: t("Bucket"), value: form.s3Bucket, onChange: (value) => update({ s3Bucket: value }), required: true }),
                  h(TextField, { key: "s3ak", label: t("Access Key ID"), value: form.s3AccessKeyId, onChange: (value) => update({ s3AccessKeyId: value }), required: true }),
                  h(TextField, { key: "s3sk", label: t("Secret Access Key"), value: form.s3SecretAccessKey, onChange: (value) => update({ s3SecretAccessKey: value }), required: !savedSecret, type: "password", placeholder: savedSecret ? t("Leave blank to keep the saved value.") : "", hint: savedSecret ? secretHint : "" }),
                  h(TextField, { key: "s3st", label: t("Session token (optional)"), value: form.s3SessionToken, onChange: (value) => update({ s3SessionToken: value }), type: "password", placeholder: savedSecret ? t("Leave blank to keep the saved value.") : "", hint: savedSecret ? secretHint : "" }),
                  h(CheckField, { key: "s3v", label: t("Virtual hosted style"), checked: form.s3VirtualHostedStyle, onChange: (checked) => update({ s3VirtualHostedStyle: checked }), full: true }),
                ]
              : null,
            h("div", { className: "dro-divider" }),
            h("div", { className: "dro-form-section" }, t("Approval scope")),
            h(SelectField, {
              label: t("Approval scope"),
              value: form.approvalScope,
              options: [
                { value: "inherit", label: t("Use global approval rule") },
                { value: "writes", label: t("Writes only") },
                { value: "all", label: t("All operations") },
              ],
              onChange: (value) => update({ approvalScope: value }),
            }),
            h(CheckField, { label: t("Read-only connection"), checked: form.readOnly, onChange: (checked) => update({ readOnly: checked }), hint: t("Read-only connections reject every write before approval."), full: true }),
            h("div", { className: "dro-hint", style: { gridColumn: "1/-1" } }, t("Testing uses the values above; nothing is saved."))
          )
        )
      );
    }

    function ConnectionCard(props) {
      const t = props.t;
      const conn = props.conn;
      const [testing, setTesting] = React.useState(false);
      const [result, setResult] = React.useState(null);
      const readOnlyLabel = conn.readOnly ? t("read-only") : t("read & write");

      async function runTest() {
        if (testing) return;
        setTesting(true);
        setResult(null);
        const res = await api("testConnection", { connection: conn }, { timeoutMs: 40000 });
        setTesting(false);
        setResult({ ok: res.ok === true, text: res.ok ? t("Connection test succeeded.") + (res.elapsedMs ? " (" + formatDuration(res.elapsedMs) + ")" : "") : res.error || t("Connection test failed") });
      }

      return h(
        "div",
        { className: "dro-card dro-conn" },
        h(KindBadge, { kind: conn.kind }),
        h(
          "div",
          { className: "dro-conn-main" },
          h("div", { className: "dro-conn-name" }, conn.name || conn.id),
          h("div", { className: "dro-target" }, props.target || ""),
          h(
            "div",
            { className: "dro-meta" },
            h("span", { className: "dro-chip " + (conn.readOnly ? "warn" : "ok") }, readOnlyLabel),
            conn.approvalScope && conn.approvalScope !== "inherit" ? h("span", { className: "dro-chip" }, t("Approval scope: {value}", { value: approvalLabel(conn.approvalScope, t) })) : null,
            ...(Array.isArray(conn.tags) ? conn.tags.map((tag) => h("span", { key: tag, className: "dro-chip brand" }, "#" + tag)) : []),
            conn.hasSecrets === false && conn.kind !== "redis" ? h("span", { className: "dro-chip err" }, t("No saved secret")) : null
          ),
          result
            ? h(
                "div",
                { className: "dro-notice " + (result.ok ? "success" : "error"), style: { marginTop: 10, marginBottom: 0 }, role: result.ok ? "status" : "alert" },
                h(Icon, { name: result.ok ? "check" : "warning", size: 15 }),
                h("div", { className: "dro-notice-main" }, result.text)
              )
            : null
        ),
        h(
          "div",
          { className: "dro-conn-actions" },
          h("button", { type: "button", className: "dro-btn sm", onClick: runTest, disabled: testing }, testing ? t("Testing…") : t("Test connection")),
          h("button", { type: "button", className: "dro-btn sm", onClick: () => props.onEdit(conn) }, h(Icon, { name: "edit", size: 14 }), t("Edit")),
          h("button", { type: "button", className: "dro-btn sm danger", "aria-label": t("Delete") + " " + (conn.name || conn.id), onClick: () => props.onDelete(conn) }, h(Icon, { name: "trash", size: 14 }), t("Delete"))
        )
      );
    }

    function ConnectionsView(props) {
      const t = props.t;
      const snapshot = props.snapshot || {};
      const connections = Array.isArray(snapshot.connections) ? snapshot.connections : [];
      const [search, setSearch] = React.useState("");
      const [kind, setKind] = React.useState("");
      const [editing, setEditing] = React.useState(null);
      const [deleting, setDeleting] = React.useState(null);
      const [deleteBusy, setDeleteBusy] = React.useState(false);
      const [deleteError, setDeleteError] = React.useState("");

      const query = search.trim().toLowerCase();
      const filtered = connections.filter((conn) => {
        if (kind && conn.kind !== kind) return false;
        if (!query) return true;
        const target = conn.kind === "ssh"
          ? `${conn.username || ""}@${conn.host || ""}:${conn.port || 22}`
          : conn.kind === "s3"
            ? `${conn.s3Bucket || ""} ${conn.s3Endpoint || ""} ${conn.s3Region || ""}`
            : `${conn.dbUser || ""}@${conn.dbHost || ""}:${conn.dbPort || ""}/${conn.dbName || ""}`;
        return [conn.name, target, conn.host, conn.dbHost, conn.s3Bucket, conn.s3Endpoint, ...(Array.isArray(conn.tags) ? conn.tags : [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);
      });

      async function confirmDelete() {
        if (!deleting || deleteBusy) return;
        setDeleteBusy(true);
        setDeleteError("");
        const res = await api("deleteConnection", { id: deleting.id });
        setDeleteBusy(false);
        if (!res.ok) {
          setDeleteError(res.error || t("Request failed"));
          return;
        }
        if (res.state) acceptState(res.state);
        flash(res.warning ? "warn" : "success", res.warning || t("Connection deleted."));
        setDeleting(null);
      }

      return h(
        "div",
        null,
        h(
          "div",
          { className: "dro-toolbar" },
          h(
            "div",
            { className: "dro-search" },
            h(Icon, { name: "search", size: 15, className: "dro-icon" }),
            h("input", { className: "dro-input", type: "search", value: search, placeholder: t("Search connections…"), "aria-label": t("Search connections…"), onChange: (event) => setSearch(event.target.value) })
          ),
          h(
            "select",
            { className: "dro-select", value: kind, "aria-label": t("Type"), onChange: (event) => setKind(event.target.value) },
            h("option", { value: "" }, t("All types")),
            ...["ssh", "mysql", "postgres", "redis", "s3"].map((value) => h("option", { key: value, value }, kindLabel(value)))
          ),
          h("button", { type: "button", className: "dro-btn primary", onClick: () => setEditing("new") }, h(Icon, { name: "plus", size: 15 }), t("New connection"))
        ),
        connections.length === 0
          ? h(EmptyState, {
              icon: "remote",
              title: t("No connections yet"),
              description: t("Add an SSH, database, Redis or S3 connection to let the agent work with it safely."),
              action: h("button", { type: "button", className: "dro-btn primary", onClick: () => setEditing("new") }, h(Icon, { name: "plus", size: 15 }), t("New connection")),
            })
          : filtered.length === 0
            ? h(EmptyState, { icon: "search", title: t("No connections match these filters."), description: "" })
            : h(
                "div",
                { className: "dro-list" },
                ...filtered.map((conn) =>
                  h(ConnectionCard, {
                    key: conn.id,
                    conn,
                    t,
                    target: (() => {
                      if (conn.kind === "ssh") return `${conn.username || ""}@${conn.host || ""}:${conn.port || 22}`;
                      if (conn.kind === "s3") return `${conn.s3Bucket || ""} @ ${conn.s3Endpoint || conn.s3Region || "us-east-1"}`;
                      const port = conn.dbPort || (conn.kind === "mysql" ? 3306 : conn.kind === "postgres" ? 5432 : 6379);
                      const dbName = conn.dbName || (conn.kind === "redis" ? "0" : "");
                      return conn.kind === "redis" && !conn.dbUser ? `${conn.dbHost || ""}:${port}/${dbName}` : `${conn.dbUser || ""}@${conn.dbHost || ""}:${port}/${dbName}`;
                    })(),
                    onEdit: (value) => setEditing(value),
                    onDelete: (value) => { setDeleteError(""); setDeleting(value); },
                  })
                )
              ),
        editing !== null
          ? h(ConnectionForm, {
              initial: editing === "new" ? null : editing,
              connections,
              t,
              lang: props.lang,
              onClose: () => setEditing(null),
              onSaved: () => setEditing(null),
            })
          : null,
        deleting
          ? h(
              Modal,
              {
                title: t("Delete connection?"),
                t,
                small: true,
                busy: deleteBusy,
                closeOnBackdrop: false,
                onClose: () => setDeleting(null),
                footer: [
                  h("span", { key: "spacer", className: "dro-spacer" }),
                  h("button", { key: "cancel", type: "button", className: "dro-btn ghost", onClick: () => setDeleting(null), disabled: deleteBusy }, t("Cancel")),
                  h("button", { key: "delete", type: "button", className: "dro-btn danger", onClick: confirmDelete, disabled: deleteBusy }, deleteBusy ? t("Saving…") : t("Delete forever")),
                ],
              },
              h("p", { style: { margin: "0 0 8px", fontSize: 13, lineHeight: 1.65 } }, t("This also deletes the saved credentials. Audit history is kept.")),
              h("div", { className: "dro-op-summary" }, deleting.name || deleting.id),
              deleteError ? h("div", { className: "dro-notice error", style: { marginTop: 12, marginBottom: 0 }, role: "alert" }, deleteError) : null
            )
          : null
      );
    }

    function ApprovalCard(props) {
      const t = props.t;
      const entry = props.entry;
      const lang = props.lang;
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState("");

      async function decide(allow) {
        if (busy) return;
        setBusy(true);
        setError("");
        const res = await api("approve", { id: entry.id, allow }, { timeoutMs: 15000 });
        setBusy(false);
        if (!res.ok) {
          setError(res.error || t("Request failed"));
          return;
        }
        if (res.state) acceptState(res.state);
        flash("success", allow ? t("Approved once.") : t("Denied."));
      }

      return h(
        "div",
        { className: "dro-card dro-approval", role: "alert" },
        h("div", { className: "dro-approval-title" }, h(Icon, { name: "warning", size: 17 }), t("Confirmation required")),
        h("div", { className: "dro-approval-sub" }, `${entry.connectionName || entry.connectionId} · ${kindLabel(entry.kind)} · ${entry.readOnly ? t("read-only") : t("write operation")}`),
        h("div", { className: "dro-op-summary", style: { marginTop: 8 } }, entry.summary),
        entry.reason ? h("div", { className: "dro-approval-reason" }, h("strong", null, t("Approval reason") + ": "), entry.reason) : null,
        h("pre", { className: "dro-pre", "aria-label": t("Command") }, entry.command || "—"),
        h("div", { className: "dro-op-meta" }, h(Icon, { name: "clock", size: 13 }), t("requested {time}", { time: formatTime(entry.createdAt, lang) }), h("span", null, "·"), t("expires {time}", { time: formatTime(entry.expiresAt, lang) })),
        error ? h("div", { className: "dro-notice error", style: { marginTop: 10, marginBottom: 0 }, role: "alert" }, error) : null,
        h(
          "div",
          { className: "dro-approval-actions" },
          h("button", { type: "button", className: "dro-btn primary", disabled: busy, onClick: () => decide(true) }, h(Icon, { name: "check", size: 15 }), t("Allow once")),
          h("button", { type: "button", className: "dro-btn danger", disabled: busy, onClick: () => decide(false) }, h(Icon, { name: "close", size: 14 }), t("Deny"))
        )
      );
    }

    function OperationRow(props) {
      const t = props.t;
      const lang = props.lang;
      const op = props.op;
      const rowRef = React.useRef(null);
      const menuRef = React.useRef(null);
      const [busy, setBusy] = React.useState(false);
      const [expanded, setExpanded] = React.useState(false);
      const [menu, setMenu] = React.useState(null);
      const info = statusInfo(op.status, t);
      const active = isActiveStatus(op.status);
      const outputText = operationOutputText(op);
      const duration = op.startedAt ? Math.max(0, (op.finishedAt || Date.now()) - op.startedAt) : 0;
      const approvalSource = op.approvalSource
        ? t("Approval: {source}", {
            source: op.approvalSource === "ai" ? t("auto") : op.approvalSource === "human" ? t("human") : op.approvalSource === "system" ? t("system") : t("policy"),
          })
        : "";
      const autoReview = op.autoReviewDecision ? t("Auto review") + ": " + reviewDecisionLabel(op.autoReviewDecision, t) : "";

      React.useEffect(() => {
        if (!menu) return undefined;
        const close = () => setMenu(null);
        const onKeyDown = (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setMenu(null);
          }
        };
        const onPointerDown = (event) => {
          if (menuRef.current && menuRef.current.contains(event.target)) return;
          setMenu(null);
        };
        document.addEventListener("keydown", onKeyDown, true);
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("scroll", close, true);
        window.addEventListener("blur", close);
        window.addEventListener("resize", close);
        const first = menuRef.current && menuRef.current.querySelector("button:not(:disabled)");
        if (first) {
          try {
            first.focus();
          } catch {
            // ignore focus failure
          }
        }
        return () => {
          document.removeEventListener("keydown", onKeyDown, true);
          document.removeEventListener("pointerdown", onPointerDown, true);
          document.removeEventListener("scroll", close, true);
          window.removeEventListener("blur", close);
          window.removeEventListener("resize", close);
        };
      }, [menu]);

      async function cancel() {
        if (busy) return;
        setBusy(true);
        const res = await api("cancelOperation", { id: op.id });
        setBusy(false);
        if (res.ok) {
          if (res.state) acceptState(res.state);
          flash("success", t("Operation cancelled."));
        } else flash("error", res.error || t("Request failed"));
      }

      function toggleExpanded() {
        setExpanded((value) => !value);
      }

      function handleRowClick(event) {
        const target = event.target;
        if (target && typeof target.closest === "function") {
          if (target.closest("button, a, input, select, textarea")) return;
          if (target.closest(".dro-stream-detail")) return;
        }
        try {
          const selection = window.getSelection && window.getSelection();
          if (selection && selection.toString()) return;
        } catch {
          // ignore selection API failures
        }
        toggleExpanded();
        setMenu(null);
      }

      function handleContextMenu(event) {
        event.preventDefault();
        event.stopPropagation();
        const menuWidth = 176;
        const menuHeight = 92;
        const x = Math.max(8, Math.min(Number(event.clientX) || 0, window.innerWidth - menuWidth - 8));
        const y = Math.max(8, Math.min(Number(event.clientY) || 0, window.innerHeight - menuHeight - 8));
        setMenu({ x, y });
      }

      async function copyValue(text, successKey) {
        try {
          await copyClipboardText(text, rowRef.current);
          flash("success", t(successKey));
        } catch (error) {
          const detail = error && error.message ? ": " + String(error.message) : "";
          flash("error", t("Copy failed") + detail);
        } finally {
          setMenu(null);
        }
      }

      return h(
        React.Fragment,
        null,
        h(
          "div",
          {
            ref: rowRef,
            className: "dro-stream-row" + (expanded ? " expanded" : ""),
            role: "listitem",
            onClick: handleRowClick,
            onContextMenu: handleContextMenu,
          },
          h(
            "div",
            { className: "dro-stream-line" },
            h("span", { className: "dro-dot " + info.tone, "aria-hidden": true }),
            h("span", { className: "dro-stream-summary", title: op.summary }, op.summary),
            h(
              "span",
              { className: "dro-stream-time", title: formatTime(op.finishedAt || op.ts, lang) },
              formatCompactTime(op.finishedAt || op.ts, lang)
            )
          ),
          h(
            "div",
            { className: "dro-stream-meta" },
            h("span", { className: "dro-stream-status " + info.tone }, info.label),
            h("span", null, op.connectionName || op.connectionId),
            h("span", null, kindLabel(op.kind)),
            op.startedAt ? h("span", null, formatDuration(duration)) : null,
            approvalSource ? h("span", null, approvalSource) : null,
            autoReview ? h("span", null, autoReview) : null,
            h(
              "span",
              { className: "dro-stream-links" },
              active && (op.status !== "waiting_confirm" || op.approvalMode === "system")
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "dro-link-btn danger",
                      onClick: (event) => {
                        event.stopPropagation();
                        cancel();
                      },
                      disabled: busy,
                    },
                    t("Cancel operation")
                  )
                : null,
              h(
                "button",
                {
                  type: "button",
                  className: "dro-link-btn",
                  "aria-expanded": expanded ? "true" : "false",
                  onClick: (event) => {
                    event.stopPropagation();
                    toggleExpanded();
                  },
                },
                expanded ? t("Collapse details") : t("View details")
              )
            )
          ),
          op.error && !expanded ? h("div", { className: "dro-stream-error", title: op.error }, op.error) : null,
          expanded
            ? h(
                "div",
                { className: "dro-stream-detail", onClick: (event) => event.stopPropagation() },
                h("div", { className: "dro-detail-label" }, t("Command")),
                h("pre", { className: "dro-pre" }, op.command || "—"),
                op.stdout ? h("div", { className: "dro-detail-label" }, t("Output")) : null,
                op.stdout ? h("pre", { className: "dro-pre" }, op.stdout) : null,
                op.stderr ? h("div", { className: "dro-detail-label" }, t("Stderr")) : null,
                op.stderr ? h("pre", { className: "dro-pre" }, op.stderr) : null,
                op.error ? h("div", { className: "dro-detail-label" }, t("Error")) : null,
                op.error ? h("pre", { className: "dro-pre" }, op.error) : null,
                !op.stdout && !op.stderr && !op.error
                  ? h("div", { className: "dro-hint", style: { marginTop: 6 } }, t("No output recorded."))
                  : null
              )
            : null
        ),
        menu
          ? h(
              "div",
              {
                ref: menuRef,
                className: "dro-context-menu",
                role: "menu",
                "aria-label": t("Copy options"),
                style: { left: menu.x, top: menu.y },
                onClick: (event) => event.stopPropagation(),
                onContextMenu: (event) => event.preventDefault(),
              },
              h(
                "button",
                {
                  type: "button",
                  role: "menuitem",
                  className: "dro-context-item",
                  disabled: !op.command,
                  onClick: (event) => {
                    event.stopPropagation();
                    copyValue(op.command || "", "Command copied.");
                  },
                },
                t("Copy command")
              ),
              h(
                "button",
                {
                  type: "button",
                  role: "menuitem",
                  className: "dro-context-item",
                  disabled: !outputText,
                  onClick: (event) => {
                    event.stopPropagation();
                    copyValue(outputText, "Output copied.");
                  },
                },
                t("Copy output")
              )
            )
          : null
      );
    }

    function OperationsView(props) {
      const t = props.t;
      const snapshot = props.snapshot || {};
      const operations = Array.isArray(snapshot.operations) ? snapshot.operations : [];
      const pending = Array.isArray(snapshot.pendingApprovals) ? snapshot.pendingApprovals : [];
      const audit = Array.isArray(snapshot.audit) ? snapshot.audit : [];
      const [clearing, setClearing] = React.useState(false);
      const [confirming, setConfirming] = React.useState(false);
      const [clearingAudit, setClearingAudit] = React.useState(false);
      const [auditError, setAuditError] = React.useState("");
      const finishedCount = operations.filter((op) => Number(op.finishedAt) > 0).length;

      async function clearFinished() {
        if (clearing) return;
        setClearing(true);
        const res = await api("clearOperations");
        setClearing(false);
        if (res.ok) {
          if (res.state) acceptState(res.state);
          flash("success", t("Display cleared."));
        } else flash("error", res.error || t("Request failed"));
      }

      async function clearAudit() {
        if (clearingAudit) return;
        setClearingAudit(true);
        setAuditError("");
        const res = await api("clearAudit");
        setClearingAudit(false);
        if (res.ok) {
          if (res.state) acceptState(res.state);
          setConfirming(false);
          flash("success", t("Audit cleared."));
        } else {
          setAuditError(res.error || t("Request failed"));
        }
      }

      function exportAudit() {
        if (!audit.length) return;
        const payload = {
          exportedAt: new Date().toISOString(),
          source: "dsh-remote-ops",
          count: audit.length,
          entries: audit,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "dsh-remote-ops-audit-" + stamp + ".json";
        anchor.style.display = "none";
        try {
          anchor.click();
          flash("success", t("Audit exported."));
        } catch (error) {
          flash("error", String((error && error.message) || error));
        } finally {
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      }

      const hasFooter = finishedCount > 0 || audit.length > 0;
      const showEmpty = operations.length === 0 && pending.length === 0;

      return h(
        "div",
        null,
        pending.length
          ? h(
              "section",
              { "aria-label": t("Needs confirmation") },
              ...pending.map((entry) => h(ApprovalCard, { key: entry.id, entry, t, lang: props.lang }))
            )
          : null,
        showEmpty
          ? h(EmptyState, { icon: "clock", title: t("No operations yet"), description: t("Operations made by the agent through the Remote Ops tools appear here.") })
          : operations.length > 0
            ? h(
                "div",
                { className: "dro-stream", role: "list", "aria-label": t("Operations") },
                ...operations.map((op) => h(OperationRow, { key: op.id, op, t, lang: props.lang }))
              )
            : null,
        hasFooter
          ? h(
              "div",
              { className: "dro-stream-foot" },
              h("span", { className: "dro-stream-foot-note" }, audit.length > 0 ? t("Audit: {count} persisted", { count: audit.length }) : ""),
              h(
                "span",
                { className: "dro-stream-foot-links" },
                finishedCount > 0
                  ? h("button", { type: "button", className: "dro-link-btn", onClick: clearFinished, disabled: clearing }, t("Clear finished"))
                  : null,
                audit.length > 0
                  ? h("button", { type: "button", className: "dro-link-btn", onClick: exportAudit }, t("Export audit"))
                  : null,
                audit.length > 0
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "dro-link-btn danger",
                        onClick: () => {
                          setAuditError("");
                          setConfirming(true);
                        },
                      },
                      t("Clear audit")
                    )
                  : null
              )
            )
          : null,
        confirming
          ? h(
              Modal,
              {
                title: t("Clear audit?"),
                t,
                small: true,
                busy: clearingAudit,
                closeOnBackdrop: false,
                onClose: () => setConfirming(false),
                footer: [
                  h("span", { key: "spacer", className: "dro-spacer" }),
                  h("button", { key: "cancel", type: "button", className: "dro-btn ghost", onClick: () => setConfirming(false), disabled: clearingAudit }, t("Cancel")),
                  h("button", { key: "clear", type: "button", className: "dro-btn danger", onClick: clearAudit, disabled: clearingAudit }, clearingAudit ? t("Saving…") : t("Clear audit")),
                ],
              },
              h("p", { style: { margin: 0, fontSize: 13, lineHeight: 1.65 } }, t("This removes all saved audit entries. This cannot be undone.")),
              auditError
                ? h("div", { className: "dro-notice error", style: { marginTop: 12, marginBottom: 0 }, role: "alert" }, h(Icon, { name: "warning", size: 15 }), h("div", { className: "dro-notice-main" }, auditError))
                : null
            )
          : null
      );
    }

    function SettingsDialog(props) {
      const t = props.t;
      const settings = props.settings || {};
      const [form, setForm] = React.useState(() => ({
        approvalMode: settings.approvalMode === "system" ? "system" : "plugin",
        approvalApprover: settings.approvalApprover === "auto" ? "auto" : "human",
        approvalScope: settings.approvalScope === "all" ? "all" : "writes",
        approvalTimeoutSec: Number(settings.approvalTimeoutSec) || 60,
        saveOutputSummary: settings.saveOutputSummary !== false,
      }));
      const [saving, setSaving] = React.useState(false);
      const [error, setError] = React.useState("");
      const systemMode = form.approvalMode === "system";

      async function save() {
        if (saving) return;
        setSaving(true);
        setError("");
        const res = await api("updateSettings", {
          settings: {
            approvalMode: form.approvalMode,
            approvalApprover: form.approvalApprover,
            approvalScope: form.approvalScope,
            approvalTimeoutSec: Number(form.approvalTimeoutSec) || 60,
            saveOutputSummary: form.saveOutputSummary === true,
          },
        });
        setSaving(false);
        if (!res.ok) {
          setError(res.error || t("Request failed"));
          return;
        }
        if (res.state) acceptState(res.state);
        flash("success", t("Settings saved."));
        props.onClose();
      }

      return h(
        Modal,
        {
          title: t("Approval settings"),
          t,
          onClose: props.onClose,
          busy: saving,
          footer: [
            h("span", { key: "spacer", className: "dro-spacer" }),
            h("button", { key: "cancel", type: "button", className: "dro-btn ghost", onClick: props.onClose, disabled: saving }, t("Cancel")),
            h("button", { key: "save", type: "button", className: "dro-btn primary", onClick: save, disabled: saving }, saving ? t("Saving…") : t("Save")),
          ],
        },
        h(
          "div",
          { className: "dro-form-grid" },
          h(SelectField, {
            label: t("Authorization mode"),
            value: form.approvalMode,
            full: true,
            options: [
              { value: "plugin", label: t("Plugin approval") },
              { value: "system", label: t("System approval") },
            ],
            onChange: (value) => setForm((prev) => ({ ...prev, approvalMode: value })),
          }),
          systemMode
            ? h("p", { className: "dro-help", style: { gridColumn: "1/-1", marginBottom: 0 } }, t("System approval sends every Remote Ops approval request to DSH's native approval service. The plugin does not run its automatic review, does not show its own approval card, and does not apply its timeout. Approval scope and read-only connection protection still apply. If DSH's approval policy is never, requests are rejected."))
            : h("p", { className: "dro-help", style: { gridColumn: "1/-1", marginBottom: 0 } }, t("When confirmation is required, the tool waits for this panel. If no one decides before the timeout, the operation is not executed.")),
          systemMode
            ? null
            : h(
                "div",
                { className: "dro-field full" },
                h("p", { className: "dro-help", style: { marginBottom: 0 } }, t("Automatic review uses DSH's current default model to approve low-risk operations. Uncertain or unavailable reviews escalate to human confirmation."))
              ),
          h(SelectField, {
            label: t("Approval scope"),
            value: form.approvalScope,
            full: systemMode,
            options: [
              { value: "writes", label: t("Writes only") },
              { value: "all", label: t("All operations") },
            ],
            onChange: (value) => setForm((prev) => ({ ...prev, approvalScope: value })),
          }),
          systemMode
            ? null
            : h(SelectField, {
                label: t("Approval approver"),
                value: form.approvalApprover,
                full: true,
                options: [
                  { value: "human", label: t("Human confirmation") },
                  { value: "auto", label: t("Automatic review") },
                ],
                onChange: (value) => setForm((prev) => ({ ...prev, approvalApprover: value })),
              }),
          systemMode
            ? null
            : h(TextField, {
                label: t("Approval timeout (seconds)"),
                type: "number",
                min: 10,
                max: 900,
                value: form.approvalTimeoutSec,
                onChange: (value) => setForm((prev) => ({ ...prev, approvalTimeoutSec: value })),
              }),
          h(CheckField, {
            label: t("Save a redacted output summary in audit"),
            checked: form.saveOutputSummary,
            onChange: (checked) => setForm((prev) => ({ ...prev, saveOutputSummary: checked })),
            full: true,
          }),
          error ? h("div", { className: "dro-notice error", style: { gridColumn: "1/-1", marginBottom: 0 }, role: "alert" }, h(Icon, { name: "warning", size: 15 }), h("div", { className: "dro-notice-main" }, error)) : null
        )
      );
    }

    function isRemoteOpsRightbarVisible(ctx) {
      try {
        if (!ctx || typeof ctx.get !== "function") return false;
        const right = ctx.get("sidebarRight");
        if (!right) return false;
        const activeTab = typeof right.active === "function" ? right.active() : null;
        const expanded = typeof right.isExpanded === "function" ? right.isExpanded() : true;
        return expanded === true && Boolean(activeTab) && activeTab.kind === TAB_KIND;
      } catch {
        return false;
      }
    }

    function openRemoteOpsRightbar(ctx, returnToConversation) {
      try {
        if (!ctx || typeof ctx.get !== "function") return false;
        const right = ctx.get("sidebarRight");
        if (!right || typeof right.openTab !== "function") return false;
        const open = () => {
          try {
            right.openTab(TAB_KIND);
            return true;
          } catch (error) {
            flash("error", String((error && error.message) || error));
            return false;
          }
        };
        if (returnToConversation) {
          const layout = ctx.get("layout");
          let onGlobalPanel = false;
          try {
            onGlobalPanel = Boolean(
              layout && layout.panelInfo && typeof layout.panelInfo.getSnapshot === "function" &&
              layout.panelInfo.getSnapshot().activePanelId !== null
            );
          } catch {
            onGlobalPanel = false;
          }
          if (onGlobalPanel && layout && typeof layout.selectPanel === "function") {
            layout.selectPanel(null);
            window.setTimeout(open, 0);
            return true;
          }
        }
        return open();
      } catch (error) {
        flash("error", String((error && error.message) || error));
        return false;
      }
    }

    function RemoteOpsHeaderButton(props) {
      const ui = useUi();
      const t = makeT(ui.lang);
      const pending = ui.snap && Array.isArray(ui.snap.pendingApprovals) ? ui.snap.pendingApprovals.length : 0;
      const label = t("Open Remote Ops panel");
      return h(
        "button",
        {
          type: "button",
          className: "dro-header-trigger",
          title: label,
          "aria-label": label,
          onClick: () => openRemoteOpsRightbar(props.ctx, false),
        },
        h(Icon, { name: "remote", size: 15 }),
        h("span", { className: "dro-header-trigger-label" }, t("Remote Ops")),
        pending > 0 ? h("span", { className: "dro-header-pending", "aria-hidden": true }, pending > 9 ? "9+" : String(pending)) : null
      );
    }

    function RemoteOpsGuideIcon(props) {
      return h(Icon, { name: "remote", size: props && props.size ? props.size : 16 });
    }

    function RemoteOpsTabBody() {
      return h(RemoteOpsPage);
    }

    function RemoteOpsPage() {
      const ui = useUi();
      const t = makeT(ui.lang);
      const snapshot = ui.snap;
      const pendingCount = snapshot && Array.isArray(snapshot.pendingApprovals) ? snapshot.pendingApprovals.length : 0;
      const operations = snapshot && Array.isArray(snapshot.operations) ? snapshot.operations : [];
      const connections = snapshot && Array.isArray(snapshot.connections) ? snapshot.connections : [];
      const [tab, setTab] = React.useState("operations");
      const [settingsOpen, setSettingsOpen] = React.useState(false);
      const [refreshing, setRefreshing] = React.useState(false);

      async function manualRefresh() {
        if (refreshing) return;
        setRefreshing(true);
        await refreshState();
        setRefreshing(false);
      }

      const tabs = [
        { id: "operations", label: t("Operations"), count: operations.length, warn: pendingCount },
        { id: "connections", label: t("Connections"), count: connections.length },
      ];

      function handleTabKeyDown(event, index) {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const nextIndex =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        const next = tabs[nextIndex];
        setTab(next.id);
        window.setTimeout(() => {
          const target = document.getElementById("dro-tab-" + next.id);
          if (target) target.focus();
        }, 0);
      }

      let body = null;
      if (!snapshot) {
        body = ui.error
          ? h("div", { className: "dro-notice error", role: "alert" }, h(Icon, { name: "warning", size: 16 }), h("div", { className: "dro-notice-main" }, t("The host panel did not respond. Retry in a moment.") + (ui.error ? " (" + ui.error + ")" : "")))
          : h("div", { className: "dro-card dro-empty" }, h("div", { className: "dro-spinner", "aria-hidden": true }), t("Loading…"));
      } else if (tab === "connections") body = h(ConnectionsView, { snapshot, t, lang: ui.lang });
      else body = h(OperationsView, { snapshot, t, lang: ui.lang });

      return h(
        "div",
        { className: "dro-page dro-sidepanel" },
        h(
          "div",
          { className: "dro-shell" },
          h(
            "header",
            { className: "dro-header" },
            h("div", { className: "dro-logo" }, h(Icon, { name: "remote", size: 25 })),
            h(
              "div",
              null,
              h("h1", { className: "dro-title" }, t("Remote Ops")),
              h("div", { className: "dro-subtitle" }, t("Manage remote connections and review every operation."))
            ),
            h(
              "div",
              { className: "dro-head-actions" },
              pendingCount > 0 ? h("span", { className: "dro-chip warn" }, h(Icon, { name: "warning", size: 12 }), t("{count} pending", { count: pendingCount })) : null,
              snapshot && snapshot.settings ? h("span", { className: "dro-chip" }, snapshot.settings.approvalMode === "system" ? t("Approval: system") : snapshot.settings.approvalApprover === "auto" ? t("Approval: auto") : t("Approval: human")) : null,
              h("button", { type: "button", className: "dro-btn", onClick: manualRefresh, disabled: refreshing, title: t("Refresh") }, h(Icon, { name: "refresh", size: 15 }), t("Refresh")),
              h("button", { type: "button", className: "dro-btn", onClick: () => setSettingsOpen(true), title: t("Settings") }, h(Icon, { name: "settings", size: 15 }), t("Settings"))
            )
          ),
          ui.error && snapshot
            ? h(
                "div",
                { className: "dro-notice error", role: "alert" },
                h(Icon, { name: "warning", size: 16 }),
                h("div", { className: "dro-notice-main" }, t("Host unreachable") + ": " + ui.error),
                h("button", { type: "button", className: "dro-icon-btn dro-notice-close", "aria-label": t("Close"), onClick: () => setUi({ error: "" }) }, h(Icon, { name: "close", size: 15 }))
              )
            : null,
          ui.notice
            ? h(
                "div",
                { className: "dro-notice " + ui.notice.tone, role: ui.notice.tone === "error" ? "alert" : "status" },
                h(Icon, { name: ui.notice.tone === "error" ? "warning" : "check", size: 16 }),
                h("div", { className: "dro-notice-main" }, ui.notice.text),
                h("button", { type: "button", className: "dro-icon-btn dro-notice-close", "aria-label": t("Close"), onClick: () => setUi({ notice: null }) }, h(Icon, { name: "close", size: 15 }))
              )
            : null,
          h(
            "nav",
            { className: "dro-tabs", role: "tablist", "aria-label": t("Remote Ops") },
            ...tabs.map((item, index) =>
              h(
                "button",
                {
                  key: item.id,
                  id: "dro-tab-" + item.id,
                  type: "button",
                  role: "tab",
                  "aria-selected": tab === item.id ? "true" : "false",
                  "aria-controls": "dro-tabpanel-" + item.id,
                  tabIndex: tab === item.id ? 0 : -1,
                  className: "dro-tab" + (tab === item.id ? " on" : ""),
                  onClick: () => setTab(item.id),
                  onKeyDown: (event) => handleTabKeyDown(event, index),
                },
                item.label,
                h("span", { className: "dro-count" + (item.warn ? " warn" : "") }, item.id === "operations" && item.warn > 0 ? item.warn : item.count)
              )
            )
          ),
          pendingCount > 0 && tab !== "operations"
            ? h(
                "div",
                { className: "dro-notice warn", role: "status" },
                h(Icon, { name: "warning", size: 16 }),
                h("div", { className: "dro-notice-main" }, t("{count} pending", { count: pendingCount }) + " · " + t("Needs confirmation")),
                h("button", { type: "button", className: "dro-btn sm primary", onClick: () => setTab("operations") }, h(Icon, { name: "shield", size: 14 }), t("Review"))
              )
            : null,
          h("div", { role: "tabpanel", id: "dro-tabpanel-" + tab, "aria-labelledby": "dro-tab-" + tab }, body),
          settingsOpen && snapshot
            ? h(SettingsDialog, { settings: snapshot.settings, t, onClose: () => setSettingsOpen(false) })
            : null
        )
      );
    }

    function ApprovalToast(props) {
      const ui = useUi();
      const pending = ui.snap && Array.isArray(ui.snap.pendingApprovals) ? ui.snap.pendingApprovals : [];
      const t = makeT(ui.lang);
      const active = isRemoteOpsRightbarVisible(props.ctx);
      if (!pending.length || active) return null;
      const first = pending[0];
      const open = () => openRemoteOpsRightbar(props.ctx, true);
      return h(
        "div",
        { className: "dro-toast", role: "status", "aria-live": "polite" },
        h("div", { className: "dro-toast-icon" }, h(Icon, { name: "warning", size: 18 })),
        h(
          "div",
          { className: "dro-toast-main" },
          h("div", { className: "dro-toast-title" }, t("{count} pending", { count: pending.length }) + " · " + t("Needs confirmation")),
          h("div", { className: "dro-toast-sub" }, first.shortSummary || first.summary),
          h("div", { style: { marginTop: 8 } }, h("button", { type: "button", className: "dro-btn sm primary", onClick: open }, t("Review")))
        )
      );
    }

    function computeLang(localeService) {
      try {
        const snapshot = localeService && typeof localeService.getSnapshot === "function" ? localeService.getSnapshot() : null;
        const active = String((snapshot && snapshot.active) || (localeService && typeof localeService.getLocale === "function" && localeService.getLocale() && localeService.getLocale().active) || "en").toLowerCase();
        return active.startsWith("zh") ? "zh" : "en";
      } catch {
        return "en";
      }
    }

    function apply(ctx) {
      const locale = typeof ctx.get === "function" ? ctx.get("locale") : null;
      setUi({ lang: computeLang(locale) });
      if (locale && typeof locale.subscribe === "function") {
        ctx.effect(() => locale.subscribe(() => setUi({ lang: computeLang(locale) })));
      }
      ctx.effect(() => {
        const el = document.createElement("style");
        el.id = STYLE_ID;
        el.textContent = CSS;
        document.head.appendChild(el);
        return () => {
          if (el.parentNode) el.parentNode.removeChild(el);
        };
      });
      ctx.effect(() => {
        let stopped = false;
        let timer = null;
        const tick = async () => {
          if (stopped) return;
          try {
            await refreshState();
          } catch {
            // refreshState already maps failures to ui.error
          }
          if (!stopped) timer = window.setTimeout(tick, 900);
        };
        tick();
        return () => {
          stopped = true;
          if (timer) window.clearTimeout(timer);
          if (noticeTimer) {
            window.clearTimeout(noticeTimer);
            noticeTimer = null;
          }
        };
      });

      ctx.effect(
        () =>
          ctx.sidebarRightTabs.register({
            id: TAB_TYPE_ID,
            kind: TAB_KIND,
            title: () => makeT(currentLang())("Remote Ops"),
            guide: [
              {
                id: "remote-ops",
                order: 30,
                title: () => makeT(currentLang())("Remote Ops"),
                description: () => makeT(currentLang())("Manage remote connections and review every operation."),
                icon: RemoteOpsGuideIcon,
              },
            ],
          }),
        "dsh-remote-ops: rightbar tab type"
      );
      ctx.slots.inject("sidebar.right.pane.tab", () =>
        ctx.slots.register({ name: "sidebar.right.pane.tab", key: TAB_TYPE_ID }, RemoteOpsTabBody)
      );
      ctx.slots.inject("conversation.session.header.actions", () =>
        ctx.slots.register(
          { name: "conversation.session.header.actions", id: "remote-ops", order: 15 },
          function RemoteOpsHeaderSlot(props) {
            return h(RemoteOpsHeaderButton, { ...(props || {}), ctx });
          }
        )
      );
      ctx.slots.inject("shell.overlay", () =>
        ctx.slots.register(
          { name: "shell.overlay", id: "remote-ops-approval-toast", order: 80 },
          function ApprovalToastSlot(props) {
            return h(ApprovalToast, { ...(props || {}), ctx });
          }
        )
      );
    }

    return { name: "dsh-remote-ops", inject: ["slots", "sidebarRight", "sidebarRightTabs"], apply };
  },
});
