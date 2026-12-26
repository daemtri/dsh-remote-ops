// DSH tool definitions. Each tool validates its JSON shape through the DSH
// registry and delegates the actual operation to the shared Host service.

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { redactSecrets } = require("../shared/redact.cjs");

const output = {
  schema: {
    type: "object",
    properties: {
      ok: { type: "boolean" },
      text: { type: "string" },
      status: { type: "string" },
      truncated: { type: "boolean" },
    },
    required: ["ok", "text"],
    additionalProperties: false,
  },
  render: (_args, value) => {
    const text = value && typeof value.text === "string"
      ? value.text
      : value && typeof value === "object"
        ? JSON.stringify(value, null, 2)
        : String(value ?? "");
    return [{ type: "text", text }];
  },
};

const connectionId = {
  type: "string",
  description: "来自 remote_list_connections 的连接 ID",
};

const timeout = (fallback) => ({
  type: "integer",
  minimum: 1,
  maximum: 3600,
  description: `超时秒数（1..3600，默认 ${fallback}）`,
});

function objectSchema(properties, required) {
  return {
    type: "object",
    properties,
    required: required || [],
    additionalProperties: false,
  };
}

async function resolveCwd(ctx, exec) {
  const working = ctx && typeof ctx.get === "function" ? ctx.get("workingDirectory") : undefined;
  if (working && exec && exec.agent && typeof working.ensure === "function") {
    try {
      const value = await working.ensure(exec.agent, exec.signal);
      if (typeof value === "string" && value) return value;
    } catch {
      // Fall back to an explicit agent cwd or the process cwd.
    }
  }
  if (exec && exec.agent && typeof exec.agent.cwd === "string" && exec.agent.cwd) return exec.agent.cwd;
  return process.cwd();
}

export function createRemoteOpsTools(ctx, service) {
  async function run(action, args, exec) {
    try {
      const cwd = action === "ssh_upload" || action === "ssh_download" ? await resolveCwd(ctx, exec) : undefined;
      const result = await service.executeAction(action, args, {
        signal: exec && exec.signal,
        cwd,
        agent: exec && exec.agent,
        callId: exec && exec.callId,
      });
      return {
        ok: result.ok === true,
        text: String(result.text ?? ""),
        status: String(result.status || (result.ok ? "ok" : "error")),
        ...(result.truncated === true ? { truncated: true } : {}),
      };
    } catch (error) {
      const message = redactSecrets(error && error.message ? error.message : String(error));
      return { ok: false, text: `error: ${message}`, status: "error" };
    }
  }

  const definitions = [
    {
      name: "remote_list_connections",
      description:
        "列出 Remote Ops 插件中已保存的 SSH / MySQL / PostgreSQL / Redis / S3 连接（仅安全元数据，不含密码、私钥或 S3 密钥，包含连接标签）。" +
        "执行远程操作前先调用它获取 connectionId；操作工具会在需要时按需连接，无需用户手动点连接。",
      parameters: objectSchema({}, []),
      output,
      async execute(args, exec) {
        return run("remote_list_connections", args || {}, exec);
      },
    },
    {
      name: "ssh_exec",
      description:
        "在已保存的 SSH 连接上执行命令；操作时按需连接（失败会返回连接错误）。" +
        "只读命令直接执行，写操作按 Remote Ops 的审批设置要求确认；只读连接直接拒绝写操作。" +
        "timeoutSec 为 1..3600 秒（默认 60）。输出上限约 64KB。",
      parameters: objectSchema(
        {
          connectionId,
          command: { type: "string", description: "要在远端执行的 shell 命令" },
          timeoutSec: timeout(60),
        },
        ["connectionId", "command"]
      ),
      output,
      async execute(args, exec) {
        return run("ssh_exec", args || {}, exec);
      },
    },
    {
      name: "ssh_upload",
      description:
        "将本地文件上传到已保存 SSH 连接的远端路径（单文件 SFTP）；按需自动连接。" +
        "上传会写远端文件，始终需要确认；只读连接直接拒绝。localPath 为相对路径时基于当前会话工作区解析；timeoutSec 默认 300。",
      parameters: objectSchema(
        {
          connectionId,
          localPath: { type: "string", description: "本地文件路径（相对路径基于当前会话工作区）" },
          remotePath: { type: "string", description: "远端目标文件路径" },
          timeoutSec: timeout(300),
        },
        ["connectionId", "localPath", "remotePath"]
      ),
      output,
      async execute(args, exec) {
        return run("ssh_upload", args || {}, exec);
      },
    },
    {
      name: "ssh_download",
      description:
        "从已保存 SSH 连接的远端路径下载文件到本地路径（单文件 SFTP）；按需自动连接。" +
        "下载读取远端并写入本地文件，始终需要确认；只读连接允许下载。localPath 为相对路径时基于当前会话工作区解析；timeoutSec 默认 300。",
      parameters: objectSchema(
        {
          connectionId,
          remotePath: { type: "string", description: "远端源文件路径" },
          localPath: { type: "string", description: "本地目标文件路径（相对路径基于当前会话工作区）" },
          timeoutSec: timeout(300),
        },
        ["connectionId", "remotePath", "localPath"]
      ),
      output,
      async execute(args, exec) {
        return run("ssh_download", args || {}, exec);
      },
    },
    {
      name: "db_query",
      description:
        "在已保存的 MySQL / PostgreSQL 连接上执行 SQL；按需连接（必要时自动建立其 SSH 隧道）。" +
        "只读查询直接执行，写操作按 Remote Ops 的审批设置要求确认；只读连接直接拒绝写操作。" +
        "maxRows 为 1..200（默认 200），输出上限约 64KB。",
      parameters: objectSchema(
        {
          connectionId,
          sql: { type: "string", description: "要执行的 SQL 语句" },
          maxRows: { type: "integer", minimum: 1, maximum: 200, description: "最多返回的行数（1..200，默认 200）" },
        },
        ["connectionId", "sql"]
      ),
      output,
      async execute(args, exec) {
        return run("db_query", args || {}, exec);
      },
    },
    {
      name: "db_schema",
      description:
        "查看已保存的 MySQL / PostgreSQL 数据库表结构（始终只读；按需自动连接）。" +
        "table 留空列出所有表；传入表名列出该表的字段。",
      parameters: objectSchema(
        {
          connectionId,
          table: { type: "string", description: "可选：要查看字段的表名" },
        },
        ["connectionId"]
      ),
      output,
      async execute(args, exec) {
        return run("db_schema", args || {}, exec);
      },
    },
    {
      name: "redis_command",
      description:
        "在已保存的 Redis 连接上执行单条 Redis 命令；args 是命令和参数数组，例如 [\"GET\", \"key\"]。" +
        "只读白名单命令直接执行，其余命令按 Remote Ops 的审批设置要求确认；只读连接直接拒绝写/敏感命令。" +
        "不支持 SUBSCRIBE/MONITOR/BLPOP/MULTI 等订阅、阻塞或事务命令。timeoutSec 默认 60，输出上限约 64KB。",
      parameters: objectSchema(
        {
          connectionId,
          args: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: 256,
            description: "命令名与参数数组，如 [\"GET\", \"key\"]",
          },
          timeoutSec: timeout(60),
        },
        ["connectionId", "args"]
      ),
      output,
      async execute(args, exec) {
        return run("redis_command", args || {}, exec);
      },
    },
    {
      name: "s3_list",
      description:
        "列出已保存的 S3 连接（Bucket）中的对象；按需连接（直接连接 S3，不使用 SSH 隧道）。始终只读。" +
        "maxKeys 为 1..200（默认 200），可选 prefix 前缀与 startAfter 游标；输出上限约 64KB。",
      parameters: objectSchema(
        {
          connectionId,
          prefix: { type: "string", description: "可选：对象 key 前缀" },
          maxKeys: { type: "integer", minimum: 1, maximum: 200, description: "最多返回的对象数（1..200）" },
          startAfter: { type: "string", description: "可选：从该 key 之后开始列出" },
          timeoutSec: timeout(60),
        },
        ["connectionId"]
      ),
      output,
      async execute(args, exec) {
        return run("s3_list", args || {}, exec);
      },
    },
    {
      name: "s3_stat",
      description: "查看已保存 S3 连接中单个对象的元数据（大小、ETag、类型、最后修改时间）；始终只读。",
      parameters: objectSchema(
        {
          connectionId,
          key: { type: "string", description: "对象 key" },
          timeoutSec: timeout(60),
        },
        ["connectionId", "key"]
      ),
      output,
      async execute(args, exec) {
        return run("s3_stat", args || {}, exec);
      },
    },
    {
      name: "s3_read",
      description:
        "读取已保存 S3 连接中的对象内容（文本优先，最多 64KB）；支持 offset/maxBytes 范围读取；" +
        "非 UTF-8 内容返回最多 256 字节的十六进制预览并标记 binary。始终只读。",
      parameters: objectSchema(
        {
          connectionId,
          key: { type: "string", description: "对象 key" },
          offset: { type: "integer", minimum: 0, description: "起始字节偏移（默认 0）" },
          maxBytes: { type: "integer", minimum: 1, maximum: 65536, description: "最多读取的字节数（1..65536，默认 65536）" },
          timeoutSec: timeout(60),
        },
        ["connectionId", "key"]
      ),
      output,
      async execute(args, exec) {
        return run("s3_read", args || {}, exec);
      },
    },
    {
      name: "s3_write",
      description:
        "向已保存的 S3 连接写入 UTF-8 文本对象（最多 256K 字符）；" +
        "写操作按 Remote Ops 的审批设置要求确认，只读连接直接拒绝写操作。",
      parameters: objectSchema(
        {
          connectionId,
          key: { type: "string", description: "对象 key" },
          content: { type: "string", description: "要写入的 UTF-8 文本内容" },
          contentType: { type: "string", description: "可选：Content-Type，如 text/plain" },
          timeoutSec: timeout(60),
        },
        ["connectionId", "key", "content"]
      ),
      output,
      async execute(args, exec) {
        return run("s3_write", args || {}, exec);
      },
    },
    {
      name: "s3_delete",
      description:
        "删除已保存 S3 连接中的单个对象；删除操作按 Remote Ops 的审批设置要求确认；只读连接直接拒绝写操作。",
      parameters: objectSchema(
        {
          connectionId,
          key: { type: "string", description: "要删除的对象 key" },
          timeoutSec: timeout(60),
        },
        ["connectionId", "key"]
      ),
      output,
      async execute(args, exec) {
        return run("s3_delete", args || {}, exec);
      },
    },
    {
      name: "s3_presign",
      description:
        "为已保存 S3 连接中的对象生成预签名 URL；仅支持 GET / HEAD（默认 GET），有效期 60..604800 秒（默认 3600）。按只读操作处理。",
      parameters: objectSchema(
        {
          connectionId,
          key: { type: "string", description: "对象 key" },
          method: { type: "string", enum: ["GET", "HEAD"], description: "HTTP 方法（仅 GET 或 HEAD，默认 GET）" },
          expiresIn: { type: "integer", minimum: 60, maximum: 604800, description: "有效期秒数（60..604800，默认 3600）" },
          timeoutSec: timeout(60),
        },
        ["connectionId", "key"]
      ),
      output,
      async execute(args, exec) {
        return run("s3_presign", args || {}, exec);
      },
    },
  ];

  return definitions;
}

export { output as toolOutput };
