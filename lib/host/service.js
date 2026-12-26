// The single business entry point for both the agent tools and the Remote Ops
// panel. Tools call executeAction(); the panel calls the connection/settings,
// approval and snapshot methods through the package-private HTTP route.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { classifyCommand, classifySql, classifyRedisCommand } from "../shared/classify.js";
import { buildApprovalPrompt, parseApprovalDecision } from "../shared/approval.js";
import {
  formatDbResult,
  formatExecResult,
  formatRedisResult,
  formatS3Result,
  formatSshTransferResult,
} from "../shared/parse.js";
import { buildSchemaSql } from "../shared/schema-sql.js";
import { createStateStore } from "./store.js";
import { createSshDriver } from "../drivers/ssh.js";
import { createDbDriver } from "../drivers/db.js";
import { createRedisDriver } from "../drivers/redis.js";
import { createS3Driver } from "../drivers/s3.js";

const require = createRequire(import.meta.url);
const commands = require("../shared/commands.cjs");
const messages = require("../shared/messages.cjs");
const { redactSecrets } = require("../shared/redact.cjs");
const { pushAudit, makeOutputSummary, AUDIT_LIMIT } = require("../shared/audit.cjs");
const MESSAGE_CATALOGS = {
  en: JSON.parse(fs.readFileSync(new URL("../shared/messages-en.json", import.meta.url), "utf8")),
  zh: JSON.parse(fs.readFileSync(new URL("../shared/messages-zh.json", import.meta.url), "utf8")),
};

const MAX_OUTPUT_CHARS = 65536;
const MAX_OPERATIONS = 100;
const MAX_S3_CONTENT_CHARS = 256 * 1024;
const MAX_S3_KEY_CHARS = 1024;
const MAX_S3_LIST_KEYS = 200;
const MAX_S3_READ_BYTES = 64 * 1024;
const MAX_S3_CONTENT_TYPE_CHARS = 200;
const MAX_REDIS_ARGS = 256;
const MAX_REDIS_ARGS_CHARS = 64 * 1024;
const MAX_SSH_COMMAND_CHARS = 64 * 1024;
const MAX_PATH_CHARS = 4096;
const SECRET_KEY_PREFIX = "dsh-remote-ops/connection-";
const S3_ACTIONS = {
  s3_list: "list",
  s3_stat: "stat",
  s3_read: "read",
  s3_write: "write",
  s3_delete: "delete",
  s3_presign: "presign",
};
const S3_PAYLOAD_FIELDS = {
  list: ["prefix", "maxKeys", "startAfter"],
  stat: ["key"],
  read: ["key", "offset", "maxBytes"],
  write: ["key", "content", "contentType"],
  delete: ["key"],
  presign: ["key", "method", "expiresIn"],
};
const CONNECTION_KIND_ACTIONS = {
  ssh_exec: ["ssh"],
  ssh_upload: ["ssh"],
  ssh_download: ["ssh"],
  db_query: ["mysql", "postgres"],
  db_schema: ["mysql", "postgres"],
  redis_command: ["redis"],
  s3_list: ["s3"],
  s3_stat: ["s3"],
  s3_read: ["s3"],
  s3_write: ["s3"],
  s3_delete: ["s3"],
  s3_presign: ["s3"],
};

function errorText(error) {
  if (error && typeof error.message === "string" && error.message) return error.message;
  return String(error === undefined || error === null ? "操作失败" : error);
}

function isAbsoluteLocalPath(value) {
  const text = String(value ?? "");
  return /^[A-Za-z]:[\\/]/.test(text) || text.startsWith("\\\\") || text.startsWith("/");
}

function resolveLocalPath(raw, cwd) {
  const value = String(raw ?? "");
  if (!value.trim()) return "";
  if (isAbsoluteLocalPath(value)) return value;
  if (!cwd) return "";
  return path.resolve(String(cwd), value);
}

function validatePathField(field, value) {
  const text = String(value ?? "");
  if (!text.trim()) throw new Error(`${field} 不能为空`);
  if (/[\x00-\x1f\x7f]/.test(text)) throw new Error(`${field} 不能包含控制字符`);
  if (text.length > MAX_PATH_CHARS) throw new Error(`${field} 不能超过 ${MAX_PATH_CHARS} 个字符`);
  return text;
}

function readTimeout(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value) || value < 1 || value > 3600) {
    throw new Error("timeoutSec 必须是 1..3600 的整数");
  }
  return value;
}

function readInteger(value, fallback, min, max, label) {
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${label} 必须是 ${min}..${max} 的整数`);
  }
  return value;
}

function readConnectionId(data) {
  const id = typeof data.connectionId === "string" ? data.connectionId.trim() : "";
  if (!id) throw new Error("connectionId 不能为空：请先调用 remote_list_connections 获取可用的连接 ID");
  if (id.length > 128) throw new Error("connectionId 不能超过 128 个字符");
  return id;
}

function readOptionalString(data, field, maxChars) {
  const value = data[field];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new Error(`${field} 必须是字符串`);
  if (value.length > maxChars) throw new Error(`${field} 不能超过 ${maxChars} 个字符`);
  if (/[\x00-\x1f\x7f]/.test(value)) throw new Error(`${field} 不能包含控制字符`);
  return value;
}

function prepareJob(action, rawInput) {
  const data = rawInput && typeof rawInput === "object" && !Array.isArray(rawInput) ? rawInput : {};
  const connectionId = readConnectionId(data);

  if (action === "ssh_exec") {
    const command = typeof data.command === "string" ? data.command : "";
    if (!command.trim()) throw new Error("命令不能为空");
    if (command.length > MAX_SSH_COMMAND_CHARS) throw new Error("命令不能超过 64K 字符");
    if (command.includes("\x00")) throw new Error("命令不能包含 NUL 字符");
    const timeoutSec = readTimeout(data.timeoutSec, 60);
    const verdict = classifyCommand(command);
    return {
      connectionId,
      payload: { command, timeoutSec },
      readOnly: verdict.readOnly === true,
      write: verdict.readOnly !== true,
      needsConfirm: verdict.readOnly !== true,
      reason: verdict.reason || "",
      timeoutSec,
      summary: `ssh: ${firstLine(command, 180)}`,
      command,
    };
  }

  if (action === "ssh_upload" || action === "ssh_download") {
    const localPath = validatePathField("localPath", data.localPath);
    const remotePath = validatePathField("remotePath", data.remotePath);
    const timeoutSec = readTimeout(data.timeoutSec, 300);
    const upload = action === "ssh_upload";
    return {
      connectionId,
      payload: { localPath, remotePath, timeoutSec },
      readOnly: !upload,
      write: upload,
      needsConfirm: true,
      reason: upload ? "upload writes a remote file" : "download writes a local file",
      timeoutSec,
      summary: upload ? `ssh upload: ${localPath} -> ${remotePath}` : `ssh download: ${remotePath} -> ${localPath}`,
      command: upload ? `upload ${localPath} -> ${remotePath}` : `download ${remotePath} -> ${localPath}`,
    };
  }

  if (action === "db_query") {
    const sql = typeof data.sql === "string" ? data.sql : "";
    if (!sql.trim()) throw new Error("SQL 不能为空");
    if (sql.length > 512 * 1024) throw new Error("SQL 不能超过 512K 字符");
    const maxRows = readInteger(data.maxRows, 200, 1, 200, "maxRows");
    const verdict = classifySql(sql);
    return {
      connectionId,
      payload: { sql, maxRows, timeoutSec: 60 },
      readOnly: verdict.readOnly === true,
      write: verdict.readOnly !== true,
      needsConfirm: verdict.readOnly !== true,
      reason: verdict.reason || "",
      timeoutSec: 60,
      summary: `db: ${firstLine(sql, 180)}`,
      command: sql,
    };
  }

  if (action === "db_schema") {
    const rawTable = typeof data.table === "string" ? data.table : "";
    if (/[\x00-\x1f\x7f]/.test(rawTable)) throw new Error("表名不能包含控制字符");
    if (rawTable.length > 256) throw new Error("表名不能超过 256 个字符");
    const table = rawTable.trim();
    return {
      connectionId,
      payload: { table, timeoutSec: 60 },
      readOnly: true,
      write: false,
      needsConfirm: false,
      reason: "schema introspection",
      timeoutSec: 60,
      summary: `db schema: ${table || "(all tables)"}`,
      command: table || "(all tables)",
    };
  }

  if (action === "redis_command") {
    if (!Array.isArray(data.args) || data.args.length < 1 || data.args.length > MAX_REDIS_ARGS || !data.args.every((item) => typeof item === "string")) {
      throw new Error(`args 必须是包含 1..${MAX_REDIS_ARGS} 项字符串的数组`);
    }
    const args = data.args.slice();
    const commandName = args[0].trim();
    if (!commandName) throw new Error("命令名不能为空");
    if (/[\x00-\x20\x7f]/.test(commandName)) throw new Error("命令名不能包含空白或控制字符");
    if (args.join("").length > MAX_REDIS_ARGS_CHARS) throw new Error("args 总长度不能超过 64K 字符");
    const timeoutSec = readTimeout(data.timeoutSec, 60);
    const verdict = classifyRedisCommand(args);
    if (verdict.rejected) throw new Error(verdict.reason || "不支持的 Redis 命令");
    return {
      connectionId,
      payload: { args, timeoutSec },
      readOnly: verdict.readOnly === true,
      write: verdict.readOnly !== true,
      needsConfirm: verdict.readOnly !== true,
      reason: verdict.reason || "",
      timeoutSec,
      summary: `redis: ${firstLine(args.join(" "), 180)}`,
      command: args.join(" "),
    };
  }

  if (Object.prototype.hasOwnProperty.call(S3_ACTIONS, action)) {
    const s3Action = S3_ACTIONS[action];
    const timeoutSec = readTimeout(data.timeoutSec, 60);
    const payload = { timeoutSec };
    if (s3Action === "list") {
      payload.maxKeys = readInteger(data.maxKeys, MAX_S3_LIST_KEYS, 1, MAX_S3_LIST_KEYS, "maxKeys");
      for (const field of ["prefix", "startAfter"]) {
        const value = readOptionalString(data, field, MAX_S3_KEY_CHARS);
        if (value) payload[field] = value;
      }
    } else {
      if (typeof data.key !== "string" || !data.key.trim()) throw new Error("key 不能为空");
      if (data.key.length > MAX_S3_KEY_CHARS) throw new Error("key 不能超过 1024 个字符");
      if (/[\x00-\x1f\x7f]/.test(data.key)) throw new Error("key 不能包含控制字符");
      payload.key = data.key;
    }
    if (s3Action === "read") {
      payload.offset = data.offset === undefined || data.offset === null ? 0 : data.offset;
      if (!Number.isSafeInteger(payload.offset) || payload.offset < 0) throw new Error("offset 必须是非负整数");
      payload.maxBytes = readInteger(data.maxBytes, MAX_S3_READ_BYTES, 1, MAX_S3_READ_BYTES, "maxBytes");
    } else if (s3Action === "write") {
      if (typeof data.content !== "string") throw new Error("content 必须是字符串");
      if (data.content.length > MAX_S3_CONTENT_CHARS) throw new Error("content 不能超过 262144 个字符");
      payload.content = data.content;
      if (data.contentType !== undefined && data.contentType !== null) {
        if (typeof data.contentType !== "string") throw new Error("contentType 必须是字符串");
        if (/[\x00-\x1f\x7f]/.test(data.contentType)) throw new Error("contentType 不能包含控制字符");
        const contentType = data.contentType.trim();
        if (contentType.length > MAX_S3_CONTENT_TYPE_CHARS) throw new Error("contentType 不能超过 200 个字符");
        if (contentType) payload.contentType = contentType;
      }
    } else if (s3Action === "presign") {
      let method = "GET";
      if (data.method !== undefined && data.method !== null && data.method !== "") {
        if (typeof data.method !== "string") throw new Error("method 仅支持 GET 或 HEAD");
        method = data.method.trim().toUpperCase();
      }
      if (method !== "GET" && method !== "HEAD") throw new Error("method 仅支持 GET 或 HEAD");
      payload.method = method;
      const expiresIn = data.expiresIn === undefined || data.expiresIn === null ? 3600 : data.expiresIn;
      if (!Number.isInteger(expiresIn) || expiresIn < 60 || expiresIn > 604800) {
        throw new Error("expiresIn 必须是 60..604800 的整数");
      }
      payload.expiresIn = expiresIn;
    }
    const readOnly = s3Action === "list" || s3Action === "stat" || s3Action === "read" || s3Action === "presign";
    const target = s3Action === "list" ? payload.prefix || "(all)" : payload.key || "";
    return {
      connectionId,
      payload,
      readOnly,
      write: !readOnly,
      needsConfirm: !readOnly,
      reason: readOnly ? "" : `s3 ${s3Action}`,
      timeoutSec,
      summary: `s3 ${s3Action}: ${firstLine(target, 180)}`,
      command: `s3 ${s3Action} ${payload.prefix ?? payload.key ?? ""}`.trim(),
    };
  }

  throw new Error(`不支持的操作：${String(action)}`);
}

function firstLine(value, max = 200) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + "…";
}

function defaultPortFor(kind) {
  if (kind === "mysql") return 3306;
  if (kind === "postgres") return 5432;
  if (kind === "redis") return 6379;
  if (kind === "ssh") return 22;
  return 0;
}

function connectionTarget(conn) {
  return commands.connectionTarget(conn);
}

function normalizeLocale(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || raw.length > 35 || !/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(raw)) return "";
  return raw;
}

function optionalService(ctx, name) {
  if (!ctx) return undefined;
  if (typeof ctx.get === "function") return ctx.get(name);
  return Object.prototype.hasOwnProperty.call(ctx, name) ? ctx[name] : undefined;
}

function isChineseLocale(locale) {
  return String(locale || "").toLowerCase().startsWith("zh");
}

function useMessageLocale(locale) {
  const catalog = isChineseLocale(locale) ? MESSAGE_CATALOGS.zh : MESSAGE_CATALOGS.en;
  messages.setTranslator((key, args) => {
    const template = catalog[key];
    if (typeof template !== "string") return undefined;
    if (!args) return template;
    return template.replace(/\{\{(\w+)\}\}/g, (_match, name) => {
      const value = args[name];
      return value === undefined || value === null ? "" : String(value);
    });
  });
}

function allowedSecretFields(conn) {
  if (!conn) return [];
  if (conn.kind === "ssh") return conn.auth === "password" ? ["sshPassword"] : ["sshKey", "sshPassphrase"];
  if (conn.kind === "mysql" || conn.kind === "postgres" || conn.kind === "redis") return ["dbPassword"];
  if (conn.kind === "s3") return ["s3SecretAccessKey", "s3SessionToken"];
  return [];
}

function mergeRawSecrets(raw, existing, conn) {
  const next = {};
  const prev = existing && typeof existing === "object" ? existing : {};
  for (const field of allowedSecretFields(conn)) {
    const value = raw[field];
    if (typeof value === "string" && value.length > 0 && (field === "sshKey" || field === "sshPassphrase" ? value.trim().length > 0 : true)) {
      next[field] = value;
    } else if (typeof prev[field] === "string" && prev[field].length > 0) {
      next[field] = prev[field];
    }
  }
  return next;
}

function missingCredential(conn, secrets) {
  if (conn.kind === "ssh") {
    if (conn.auth === "password") return !secrets.sshPassword ? "未找到 SSH 密码，请在 Remote Ops 面板重新保存连接凭据。" : "";
    return !secrets.sshKey ? "未找到 SSH 私钥，请在 Remote Ops 面板重新保存连接凭据。" : "";
  }
  if (conn.kind === "mysql" || conn.kind === "postgres") {
    return secrets.dbPassword === undefined || secrets.dbPassword === "" ? "未找到数据库密码，请在 Remote Ops 面板重新保存连接凭据。" : "";
  }
  if (conn.kind === "s3") return !secrets.s3SecretAccessKey ? "未找到 S3 Secret Access Key，请在 Remote Ops 面板重新保存连接凭据。" : "";
  return "";
}

function formatOutcome(action, prepared, result) {
  if (action === "ssh_exec") {
    return formatExecResult(result, { maxChars: MAX_OUTPUT_CHARS });
  }
  if (action === "ssh_upload" || action === "ssh_download") {
    return formatSshTransferResult({
      action,
      localPath: result.localPath || prepared.payload.localPath,
      remotePath: result.remotePath || prepared.payload.remotePath,
      result,
      maxChars: MAX_OUTPUT_CHARS,
    });
  }
  if (action === "db_query" || action === "db_schema") {
    if (result.error) return { text: `error: ${result.error}`, truncated: false };
    if (result.cancelled) return { text: "status: cancelled", truncated: false };
    if (result.timedOut) return { text: "status: timed out", truncated: false };
    return formatDbResult({
      sql: result.sql || prepared.payload.sql || "",
      columns: result.columns,
      rows: result.rows,
      maxRows: action === "db_schema" ? 200 : prepared.payload.maxRows || 200,
      maxChars: MAX_OUTPUT_CHARS,
      truncated: result.truncated === true,
    });
  }
  if (action === "redis_command") {
    if (result.error) return { text: `error: ${result.error}`, truncated: false };
    if (result.cancelled) return { text: "status: cancelled", truncated: false };
    if (result.timedOut) return { text: "status: timed out", truncated: false };
    return formatRedisResult({
      args: prepared.payload.args,
      resultText: result.resultText,
      truncated: result.truncated === true,
      maxChars: MAX_OUTPUT_CHARS,
    });
  }
  if (Object.prototype.hasOwnProperty.call(S3_ACTIONS, action)) {
    if (result.error) return { text: `error: ${result.error}`, truncated: false };
    if (result.cancelled) return { text: "status: cancelled", truncated: false };
    if (result.timedOut) return { text: "status: timed out", truncated: false };
    return formatS3Result({
      action: S3_ACTIONS[action],
      result: result.result,
      truncated: result.truncated === true,
      maxChars: MAX_OUTPUT_CHARS,
    });
  }
  return { text: `error: 不支持的操作：${action}`, truncated: false };
}

export function createRemoteOpsService(options = {}) {
  const ctx = options.ctx || {};
  const store = options.store || createStateStore({ dataDir: options.dataDir });
  try {
    const loaded = store.getState().connections.map((connection) => commands.sanitizeConnection(connection));
    if (JSON.stringify(loaded) !== JSON.stringify(store.getState().connections)) store.setConnections(loaded);
  } catch {
    // A malformed legacy record must not prevent the plugin from starting.
  }
  const sshDriver = options.sshDriver || createSshDriver();
  const dbDriver = options.dbDriver || createDbDriver();
  const redisDriver = options.redisDriver || createRedisDriver();
  const s3Driver = options.s3Driver || createS3Driver();
  const credentials = options.credentials || optionalService(ctx, "credentials");
  const operations = [];
  const operationsById = new Map();
  const pendingApprovals = new Map();
  let uiLocale = "zh";
  let disposed = false;

  function uiText(zh, en) {
    return isChineseLocale(uiLocale) ? zh : en;
  }

  function getLlm() {
    return optionalService(ctx, "llm");
  }

  function getDefaultModel() {
    const service = optionalService(ctx, "agentDefaultModel");
    try {
      return service && typeof service.currentSelection === "function" ? service.currentSelection() : null;
    } catch {
      return null;
    }
  }

  function getApproval() {
    return optionalService(ctx, "approval");
  }

  function credentialKey(id) {
    return `${SECRET_KEY_PREFIX}${String(id)}`;
  }

  async function readRecord(id) {
    if (!credentials || typeof credentials.readRecord !== "function") return undefined;
    return credentials.readRecord(credentialKey(id));
  }

  async function readSecrets(id) {
    const record = await readRecord(id);
    if (!record || record.kind !== "grant" || !record.payload || typeof record.payload !== "object") return {};
    return { ...record.payload };
  }

  async function writeSecrets(id, payload) {
    if (!credentials || typeof credentials.modifyRecord !== "function") {
      throw new Error("DSH credentials 服务不可用，无法安全保存连接凭据");
    }
    const key = credentialKey(id);
    if (!payload || Object.keys(payload).length === 0) {
      if (typeof credentials.deleteRecord === "function") await credentials.deleteRecord(key);
      return;
    }
    const result = await credentials.modifyRecord(key, async () => ({ kind: "grant", payload }));
    if (result === undefined) {
      // deleteRecord is the only way to remove, so an undefined result means no
      // change; make sure the record is actually present for a new connection.
      const current = await credentials.readRecord(key);
      if (!current) await credentials.modifyRecord(key, async () => ({ kind: "grant", payload }));
    }
  }

  async function restoreSecret(id, previous) {
    try {
      const key = credentialKey(id);
      if (previous && previous.kind === "grant" && previous.payload) {
        await credentials.modifyRecord(key, async () => previous);
      } else if (typeof credentials.deleteRecord === "function") {
        await credentials.deleteRecord(key);
      }
    } catch {
      // Best effort rollback. The caller still sees the original save error.
    }
  }

  function findConnection(id) {
    return store.getState().connections.find((conn) => conn.id === String(id)) || null;
  }

  function formatConnectionList() {
    const list = store.getState().connections;
    if (!list.length) {
      return "没有已保存的连接。请让用户在左侧栏打开 Remote Ops 面板并新建连接（AI 调用工具时会自动连接）。";
    }
    const lines = [
      `已保存连接（共 ${list.length} 个）。直接用 connectionId 操作即可：操作时按需连接；只读连接会拒绝写操作，写操作按插件审批设置请求确认。`,
    ];
    for (const conn of list) {
      const access = conn.readOnly ? "只读" : "可写";
      const tags = Array.isArray(conn.tags) && conn.tags.length ? ` | tags=${conn.tags.join(",")}` : "";
      lines.push(`- ${conn.name || "(未命名)"} | id=${conn.id} | ${conn.kind} | on-demand | ${access} | ${connectionTarget(conn)}${tags}`);
    }
    return lines.join("\n");
  }

  function createOperation(prepared, conn, settings, action) {
    const now = Date.now();
    const approvalMode = settings.approvalMode === "system" ? "system" : "plugin";
    const op = {
      id: `op-${now.toString(36)}-${crypto.randomBytes(4).toString("hex")}`,
      ts: now,
      connectionId: conn.id,
      connectionName: conn.name || "",
      kind: conn.kind,
      tool: action,
      summary: redactSecrets(prepared.summary || action).slice(0, 200),
      command: redactSecrets(prepared.command || "").slice(0, MAX_SSH_COMMAND_CHARS),
      readOnly: prepared.readOnly === true,
      write: prepared.write === true,
      needsConfirm: prepared.needsConfirm === true,
      status: "queued",
      exitCode: null,
      startedAt: 0,
      finishedAt: 0,
      error: "",
      stdout: "",
      stderr: "",
      approvalMode,
      approvalApprover: approvalMode === "system" ? "system" : settings.approvalApprover || "human",
      approvalScope: commands.effectiveApprovalScope(settings.approvalScope, conn.approvalScope),
      approvalSource: "",
      approvalDecision: "",
      approvalReason: "",
      autoReviewDecision: "",
      autoReviewReason: "",
    };
    operations.unshift(op);
    if (operations.length > MAX_OPERATIONS) operations.length = MAX_OPERATIONS;
    return op;
  }

  function combinedOutput(stdout, stderr) {
    const out = String(stdout || "");
    const err = String(stderr || "");
    if (!err) return out;
    if (!out) return err;
    return out + (out.endsWith("\n") ? "" : "\n") + err;
  }

  function writeAudit(rec, errorMessage) {
    if (rec.auditWritten) return;
    rec.auditWritten = true;
    const op = rec.op;
    const settings = store.getSettings();
    const durationMs = op.startedAt > 0 ? Math.max(0, (op.finishedAt || Date.now()) - op.startedAt) : 0;
    const entry = {
      id: op.id,
      ts: op.ts,
      connectionId: op.connectionId,
      connectionName: op.connectionName,
      kind: op.kind,
      tool: op.tool,
      summary: op.summary,
      readOnly: op.readOnly === true,
      write: op.write === true,
      status: op.status,
      exitCode: op.exitCode === undefined ? null : op.exitCode,
      durationMs,
    };
    if (errorMessage) entry.error = redactSecrets(String(errorMessage)).slice(0, 500);
    if (op.approvalMode) entry.approvalMode = op.approvalMode;
    if (op.approvalApprover) entry.approvalApprover = op.approvalApprover;
    if (op.approvalScope) entry.approvalScope = op.approvalScope;
    if (op.approvalSource) {
      entry.approvalSource = op.approvalSource;
      entry.approvalDecision = op.approvalDecision;
      if (op.approvalReason) entry.approvalReason = redactSecrets(op.approvalReason).slice(0, 300);
    }
    if (op.autoReviewDecision) {
      entry.autoReviewDecision = op.autoReviewDecision;
      if (op.autoReviewReason) entry.autoReviewReason = redactSecrets(op.autoReviewReason).slice(0, 300);
    }
    if (settings.saveOutputSummary) {
      const output = combinedOutput(op.stdout, op.stderr);
      if (output) entry.outputSummary = makeOutputSummary(output, 2000);
    }
    try {
      store.setAudit(pushAudit(store.getState().audit, entry, AUDIT_LIMIT));
    } catch {
      // Audit persistence is best effort; a failed write must not lose the
      // operation outcome or expose a secret in an error string.
    }
  }

  function settleOperation(rec, result) {
    if (rec.outcome) return rec.outcome;
    const op = rec.op;
    const action = rec.action;
    const prepared = rec.prepared;
    const status = result.status || (result.cancelled ? "cancelled" : result.timedOut ? "timeout" : result.error ? "error" : "ok");
    let formatted = result.formatted;
    if (!formatted) {
      try {
        formatted = formatOutcome(action, prepared, { ...result, status });
      } catch {
        formatted = { text: result.error ? `error: ${result.error}` : String(result.text || ""), truncated: false };
      }
    }
    op.status = status;
    op.exitCode = Number.isInteger(result.exitCode) ? result.exitCode : null;
    op.error = redactSecrets(result.error || "").slice(0, 1000);
    op.finishedAt = Date.now();
    if (status === "ok") {
      if (action === "ssh_exec") op.stdout = result.stdout || "";
      else if (action === "ssh_upload" || action === "ssh_download") op.stdout = "";
      else op.stdout = result.outputText || formatted.text || "";
      op.stderr = action === "ssh_exec" || action === "ssh_upload" || action === "ssh_download" ? result.stderr || "" : "";
    }
    rec.outcome = {
      ok: status === "ok",
      text: formatted.text,
      status,
      ...(formatted.truncated ? { truncated: true } : {}),
    };
    writeAudit(rec, result.auditError || result.error || "");
    operationsById.delete(op.id);
    return rec.outcome;
  }

  function resolveLocale(context) {
    return normalizeLocale(context && context.locale) || normalizeLocale(uiLocale) || "en";
  }

  function localizedReason(kind, locale, detail) {
    const zh = isChineseLocale(locale);
    const detailText = String(detail || "").trim().slice(0, 240);
    if (kind === "confirm") {
      if (detailText) return zh ? `模型要求人工确认：${detailText}` : `Model requested human confirmation: ${detailText}`;
      return zh ? "该操作需要人工确认。" : "This operation requires human confirmation.";
    }
    if (kind === "unavailable") {
      const prefix = zh ? "自动审批不可用，请人工确认" : "Automatic review is unavailable; please confirm manually";
      return detailText ? `${prefix}：${detailText}` : prefix;
    }
    if (kind === "systemUnavailable") {
      const prefix = zh ? "DSH 没有可用的授权渠道，操作未执行。" : "DSH has no available approval channel; the operation was not executed.";
      return detailText ? prefix + (zh ? "（" : " (") + detailText + (zh ? "）" : ")") : prefix;
    }
    if (kind === "systemRejected") {
      return zh
        ? "DSH 未批准该操作（会话审批策略可能为 never，或用户/应答方拒绝了请求）。"
        : "DSH did not approve the operation (the session approval policy may be never, or the request was rejected).";
    }
    if (kind === "denied") return zh ? "操作被拒绝。" : "The operation was denied.";
    if (kind === "timeout") return zh ? "等待人工确认超时。" : "Timed out waiting for human confirmation.";
    return zh ? "操作已取消。" : "The operation was cancelled.";
  }

  function waitForHumanApproval(rec, reason) {
    if (rec.controller.signal.aborted) return Promise.resolve({ allowed: false, cancelled: true, reason: localizedReason("cancelled", resolveLocale(rec.localeContext)) });
    const op = rec.op;
    const settings = store.getSettings();
    const timeoutMs = Math.max(10, Math.min(900, Number(settings.approvalTimeoutSec) || 60)) * 1000;
    const id = `approval-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
    return new Promise((resolve) => {
      let done = false;
      const entry = {
        id,
        operationId: op.id,
        action: rec.action,
        connectionId: op.connectionId,
        connectionName: op.connectionName,
        kind: op.kind,
        summary: op.summary,
        command: op.command,
        reason: redactSecrets(reason || "").slice(0, 500),
        readOnly: op.readOnly === true,
        write: op.write === true,
        needsConfirm: op.needsConfirm === true,
        createdAt: Date.now(),
        expiresAt: Date.now() + timeoutMs,
      };
      let timer = null;
      const finish = (decision) => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        pendingApprovals.delete(id);
        if (rec.pendingApprovalId === id) rec.pendingApprovalId = null;
        rec.controller.signal.removeEventListener("abort", onAbort);
        resolve(decision);
      };
      const onAbort = () => finish({ allowed: false, cancelled: true, reason: localizedReason("cancelled", rec.localeContext) });
      entry.resolve = (decision) => finish(decision);
      pendingApprovals.set(id, entry);
      rec.pendingApprovalId = id;
      op.status = "waiting_confirm";
      timer = setTimeout(() => finish({ allowed: false, timedOut: true, reason: localizedReason("timeout", rec.localeContext) }), timeoutMs);
      rec.controller.signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  function systemApprovalTexts(rec, conn) {
    const name = conn.name || conn.id;
    const kind = conn.kind;
    const summary = rec.op.summary || rec.action;
    const baseEn = `Remote Ops requests approval for ${rec.action} on ${name} (${kind}): ${summary}.`;
    const baseZh = `Remote Ops 请求在「${name}」（${kind}）上执行 ${rec.action}：${summary}。`;
    const preview = redactSecrets(String(rec.op.command || "")).replace(/\s+/g, " ").trim().slice(0, 300);
    const en = preview ? `${baseEn} Command preview: ${preview}` : baseEn;
    const zh = preview ? `${baseZh} 命令预览：${preview}` : baseZh;
    return {
      reason: redactSecrets(baseEn).slice(0, 800),
      displayReason: {
        en: redactSecrets(en).slice(0, 1600),
        zh: redactSecrets(zh).slice(0, 1600),
      },
    };
  }

  async function requestSystemApproval(rec, conn, context) {
    const op = rec.op;
    const locale = resolveLocale(rec.localeContext);
    const deny = (outcome, reason) => {
      op.approvalSource = "system";
      op.approvalDecision = outcome === "cancelled" ? "cancel" : "deny";
      op.approvalReason = redactSecrets(reason).slice(0, 300);
      return { allowed: false, outcome, reason };
    };
    if (rec.controller.signal.aborted) return deny("cancelled", localizedReason("cancelled", locale));
    const approval = getApproval();
    if (!approval || typeof approval.request !== "function") {
      return deny("unavailable", localizedReason("systemUnavailable", locale));
    }
    const agent = context && context.agent;
    if (!agent) {
      const detail = isChineseLocale(locale) ? "当前工具调用没有可用的 Agent 上下文" : "the tool call has no Agent context";
      return deny("unavailable", localizedReason("systemUnavailable", locale, detail));
    }
    const texts = systemApprovalTexts(rec, conn);
    const requestController = new AbortController();
    const onAbort = () => requestController.abort();
    rec.controller.signal.addEventListener("abort", onAbort, { once: true });
    const request = {
      agent,
      toolName: rec.action,
      reason: texts.reason,
      displayReason: texts.displayReason,
      signal: requestController.signal,
    };
    if (context.callId) request.callId = context.callId;
    op.status = "waiting_confirm";
    let outcome = "unavailable";
    let failureDetail = "";
    try {
      const value = await approval.request(request);
      outcome = value === "allowed-once" || value === "rejected" || value === "cancelled" ? value : "unavailable";
    } catch (error) {
      failureDetail = redactSecrets(errorText(error)).slice(0, 240);
      outcome = "unavailable";
    } finally {
      rec.controller.signal.removeEventListener("abort", onAbort);
    }
    if (rec.controller.signal.aborted || outcome === "cancelled") return deny("cancelled", localizedReason("cancelled", locale));
    if (outcome === "allowed-once") {
      op.approvalSource = "system";
      op.approvalDecision = "approve";
      return { allowed: true, outcome };
    }
    if (outcome === "rejected") return deny("rejected", localizedReason("systemRejected", locale));
    return deny("unavailable", localizedReason("systemUnavailable", locale, failureDetail));
  }

  async function reviewOperation(rec, conn, context) {
    const llm = getLlm();
    const settings = store.getSettings();
    const configured = settings.approvalModel;
    const fallback = getDefaultModel();
    const selection = configured
      ? { provider: configured.providerId, model: configured.modelId }
      : fallback && (fallback.provider || fallback.providerId) && (fallback.model || fallback.modelId)
        ? { provider: fallback.provider || fallback.providerId, model: fallback.model || fallback.modelId }
        : null;
    if (!llm || typeof llm.stream !== "function") return { decision: "unavailable", reason: "", error: "DSH LLM 服务不可用" };
    if (!selection) return { decision: "unavailable", reason: "", error: "未找到可用的默认模型" };
    const locale = resolveLocale(context);
    const prompt = buildApprovalPrompt({
      action: rec.action,
      connectionKind: conn.kind,
      connectionName: conn.name || "",
      connectionReadOnly: conn.readOnly === true,
      readOnly: rec.op.readOnly === true,
      write: rec.op.write === true,
      locale,
      summary: rec.op.summary,
      command: rec.op.command,
    });
    const controller = new AbortController();
    let abortReason = "";
    const timeoutMs = Math.max(5000, Math.min(30000, (store.getSettings().approvalTimeoutSec || 60) * 1000));
    const timer = setTimeout(() => {
      abortReason = "timeout";
      controller.abort();
    }, timeoutMs);
    const onParentAbort = () => {
      abortReason = "cancel";
      controller.abort();
    };
    if (rec.controller.signal.aborted) onParentAbort();
    else rec.controller.signal.addEventListener("abort", onParentAbort, { once: true });
    let text = "";
    let failure = "";
    try {
      const stream = llm.stream({
        provider: selection.provider,
        model: selection.model,
        messages: [{ role: "user", content: [{ type: "text", text: prompt }] }],
        maxTokens: 350,
        temperature: 0,
        signal: controller.signal,
      });
      for await (const chunk of stream) {
        if (!chunk || typeof chunk !== "object") continue;
        if (chunk.type === "text-delta" && typeof chunk.text === "string") text += chunk.text;
        else if (chunk.type === "finish" && chunk.reason && (chunk.reason.kind === "error" || chunk.reason.kind === "aborted")) {
          const reason = chunk.reason.failure || chunk.reason;
          failure = reason && (reason.message || reason.kind) ? String(reason.message || reason.kind) : "model request failed";
        }
      }
    } catch (error) {
      failure = errorText(error);
    } finally {
      clearTimeout(timer);
      rec.controller.signal.removeEventListener("abort", onParentAbort);
    }
    if (abortReason === "cancel" || rec.controller.signal.aborted) return { decision: "unavailable", reason: "", error: "审批已取消" };
    if (abortReason === "timeout") return { decision: "unavailable", reason: "", error: "审批模型调用超时" };
    if (failure) return { decision: "unavailable", reason: "", error: redactSecrets(failure).slice(0, 200) };
    const parsed = parseApprovalDecision(text);
    if (!parsed) return { decision: "unavailable", reason: "", error: "审批模型返回结果无效" };
    return { decision: parsed.decision, reason: parsed.reason || "" };
  }

  function sshSession(conn, secrets, requestId, timeoutSec) {
    const session = {
      requestId,
      host: conn.host,
      port: Number(conn.port) || 22,
      username: conn.username,
      knownHosts: store.getKnownHosts(),
      timeoutSec,
    };
    if (conn.auth === "password") session.password = secrets.sshPassword || "";
    else {
      session.privateKey = secrets.sshKey || "";
      if (secrets.sshPassphrase) session.passphrase = secrets.sshPassphrase;
    }
    return session;
  }

  function persistHostKey(line) {
    if (typeof line === "string" && line.trim()) {
      try {
        store.addKnownHost(line.trim());
      } catch {
        // Known-hosts persistence is best effort.
      }
    }
  }

  function assertCredentials(conn, secrets) {
    const missing = missingCredential(conn, secrets);
    if (missing) throw new Error(missing);
  }

  function cancelDriver(kind, requestId) {
    if (!requestId) return;
    try {
      if (kind === "ssh") sshDriver.cancelAction(requestId);
      else if (kind === "db") dbDriver.cancelQuery(requestId);
      else if (kind === "redis") redisDriver.cancelCommand(requestId);
      else if (kind === "s3") s3Driver.cancelAction(requestId);
    } catch {
      // best effort
    }
  }

  async function withTunnel(conn, timeoutSec, requestId, signal, run) {
    const targetHost = conn.dbHost;
    const targetPort = Number(conn.dbPort) || defaultPortFor(conn.kind);
    if (!conn.sshTunnel) return run(targetHost, targetPort);
    const tunnelConn = findConnection(conn.sshTunnel);
    if (!tunnelConn || tunnelConn.kind !== "ssh") throw new Error("SSH 隧道连接不存在或类型不正确，请检查连接设置。");
    const tunnelSecrets = await readSecrets(tunnelConn.id);
    assertCredentials(tunnelConn, tunnelSecrets);
    const tunnelRequestId = `${requestId}-tunnel`;
    const onAbort = () => {
      try {
        sshDriver.cancelAction(tunnelRequestId);
      } catch {
        // ignore
      }
    };
    if (signal.aborted) throw new Error("操作已取消");
    signal.addEventListener("abort", onAbort, { once: true });
    let started;
    try {
      const tunnelTimeout = Math.max(5, Math.min(20, Number(timeoutSec) || 10));
      started = await sshDriver.tunnelStart({
        ...sshSession(tunnelConn, tunnelSecrets, tunnelRequestId, tunnelTimeout),
        targetHost,
        targetPort,
        timeoutSec: tunnelTimeout,
      });
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
    persistHostKey(started && started.hostKeyLine);
    if (!started || started.ok !== true || !Number.isInteger(started.port)) {
      throw new Error(`SSH 隧道启动失败：${(started && started.error) || "未知错误"}`);
    }
    try {
      return await run("127.0.0.1", started.port);
    } finally {
      try {
        sshDriver.tunnelStop(started.tunnelId);
      } catch {
        // ignore
      }
    }
  }

  async function runOperation(rec, conn, secrets, prepared, context) {
    const action = rec.action;
    const started = Date.now();
    const requestId = `${conn.kind}-${rec.op.id}-${crypto.randomBytes(3).toString("hex")}`;
    const driverKind = conn.kind === "ssh" ? "ssh" : conn.kind === "mysql" || conn.kind === "postgres" ? "db" : conn.kind === "redis" ? "redis" : "s3";
    rec.requestId = requestId;
    rec.driverKind = driverKind;
    const onAbort = () => cancelDriver(driverKind, requestId);
    if (rec.controller.signal.aborted) onAbort();
    else rec.controller.signal.addEventListener("abort", onAbort, { once: true });
    try {
      if (action === "ssh_exec") {
        const r = await sshDriver.exec({
          ...sshSession(conn, secrets, requestId, prepared.timeoutSec),
          command: prepared.payload.command,
        });
        persistHostKey(r.hostKeyLine);
        const durationMs = Date.now() - started;
        const error = r.error || "";
        const timedOut = r.timedOut === true;
        const cancelled = r.cancelled === true;
        const exitCode = Number.isInteger(r.exitCode) ? r.exitCode : null;
        const status = cancelled ? "cancelled" : timedOut ? "timeout" : error ? "error" : exitCode === 0 ? "ok" : "error";
        return {
          status,
          exitCode,
          stdout: r.stdout || "",
          stderr: r.stderr || "",
          durationMs,
          timedOut,
          cancelled,
          error,
          auditError: error || (status === "error" ? String(r.stderr || "").trim().slice(0, 500) : ""),
        };
      }
      if (action === "ssh_upload" || action === "ssh_download") {
        const localPath = resolveLocalPath(prepared.payload.localPath, context && context.cwd);
        if (!localPath) throw new Error("相对本地路径需要会话工作区；请提供绝对路径或在会话中调用。");
        const r = await sshDriver.transfer({
          ...sshSession(conn, secrets, requestId, prepared.timeoutSec),
          direction: action === "ssh_upload" ? "upload" : "download",
          localPath,
          remotePath: prepared.payload.remotePath,
        });
        persistHostKey(r.hostKeyLine);
        const error = r.error || "";
        const timedOut = r.timedOut === true;
        const cancelled = r.cancelled === true;
        return {
          status: cancelled ? "cancelled" : timedOut ? "timeout" : error ? "error" : "ok",
          action,
          localPath,
          remotePath: prepared.payload.remotePath,
          exitCode: cancelled || timedOut || error ? null : 0,
          stdout: "",
          stderr: "",
          durationMs: Date.now() - started,
          timedOut,
          cancelled,
          error,
        };
      }
      if (action === "db_query" || action === "db_schema") {
        if (conn.kind !== "mysql" && conn.kind !== "postgres") throw new Error("该工具仅支持 MySQL / PostgreSQL 连接。");
        const sql = action === "db_schema" ? buildSchemaSql(conn.kind, prepared.payload.table || "") : prepared.payload.sql;
        const maxRows = action === "db_schema" ? 200 : prepared.payload.maxRows || 200;
        const timeoutSec = prepared.timeoutSec;
        const r = await withTunnel(conn, timeoutSec, requestId, rec.controller.signal, (host, port) =>
          dbDriver.runQuery({
            requestId,
            kind: conn.kind,
            host,
            port,
            username: conn.dbUser,
            password: secrets.dbPassword || "",
            database: conn.dbName,
            sql,
            timeoutSec,
            maxRows,
          })
        );
        const timedOut = r.timedOut === true;
        const cancelled = r.cancelled === true;
        const error = r.error || "";
        const status = cancelled ? "cancelled" : timedOut ? "timeout" : error ? "error" : "ok";
        const result = {
          status,
          sql,
          columns: Array.isArray(r.columns) ? r.columns : [],
          rows: Array.isArray(r.rows) ? r.rows : [],
          affectedRows: Number.isInteger(r.affectedRows) ? r.affectedRows : 0,
          exitCode: status === "ok" ? 0 : null,
          stderr: "",
          timedOut,
          cancelled,
          error,
          durationMs: Date.now() - started,
          truncated: r.truncated === true,
        };
        if (status === "ok") {
          result.outputText = formatDbResult({
            sql,
            columns: result.columns,
            rows: result.rows,
            maxRows,
            maxChars: MAX_OUTPUT_CHARS,
            truncated: result.truncated,
          }).text;
        }
        return result;
      }
      if (action === "redis_command") {
        if (conn.kind !== "redis") throw new Error("该工具仅支持 Redis 连接。");
        const args = prepared.payload.args;
        const timeoutSec = prepared.timeoutSec;
        const r = await withTunnel(conn, timeoutSec, requestId, rec.controller.signal, (host, port) =>
          redisDriver.runCommand({
            requestId,
            host,
            port,
            username: conn.dbUser || "",
            password: secrets.dbPassword || "",
            database: conn.dbName || "0",
            args,
            timeoutSec,
          })
        );
        const timedOut = r.timedOut === true;
        const cancelled = r.cancelled === true;
        const error = r.error || "";
        const status = cancelled ? "cancelled" : timedOut ? "timeout" : error ? "error" : "ok";
        return {
          status,
          command: args,
          resultText: r.resultText || "",
          outputText: r.resultText || "",
          exitCode: status === "ok" ? 0 : null,
          stderr: "",
          timedOut,
          cancelled,
          error,
          durationMs: Date.now() - started,
          truncated: r.truncated === true,
        };
      }
      if (Object.prototype.hasOwnProperty.call(S3_ACTIONS, action)) {
        if (conn.kind !== "s3") throw new Error("该工具仅支持 S3 连接。");
        const s3Action = S3_ACTIONS[action];
        const input = {
          requestId,
          action: s3Action,
          endpoint: conn.s3Endpoint || "",
          region: conn.s3Region || "us-east-1",
          bucket: conn.s3Bucket || "",
          accessKeyId: conn.s3AccessKeyId || "",
          secretAccessKey: secrets.s3SecretAccessKey || "",
          sessionToken: secrets.s3SessionToken || "",
          virtualHostedStyle: conn.s3VirtualHostedStyle === true,
          timeoutSec: prepared.timeoutSec,
        };
        for (const field of S3_PAYLOAD_FIELDS[s3Action] || []) {
          if (Object.prototype.hasOwnProperty.call(prepared.payload, field) && prepared.payload[field] !== undefined) input[field] = prepared.payload[field];
        }
        const r = await s3Driver.runAction(input);
        const timedOut = r.timedOut === true;
        const cancelled = r.cancelled === true;
        const error = r.error || "";
        const status = cancelled ? "cancelled" : timedOut ? "timeout" : error ? "error" : "ok";
        const result = {
          status,
          action,
          result: r.result === undefined ? null : r.result,
          outputText: "",
          exitCode: status === "ok" ? 0 : null,
          stderr: "",
          timedOut,
          cancelled,
          error,
          durationMs: Date.now() - started,
          truncated: r.truncated === true,
        };
        if (status === "ok") {
          const formatted = formatS3Result({ action: s3Action, result: result.result, maxChars: MAX_OUTPUT_CHARS });
          result.outputText = formatted.text;
          result.truncated = formatted.truncated;
        }
        return result;
      }
      throw new Error(`不支持的操作：${action}`);
    } finally {
      rec.controller.signal.removeEventListener("abort", onAbort);
      rec.requestId = null;
      rec.driverKind = null;
    }
  }

  async function executeAction(action, input, context = {}) {
    if (action === "remote_list_connections") {
      return { ok: true, status: "ok", text: formatConnectionList() };
    }
    let prepared;
    try {
      prepared = prepareJob(action, input);
    } catch (error) {
      return { ok: false, status: "error", text: `error: ${redactSecrets(errorText(error))}` };
    }
    const conn = findConnection(prepared.connectionId);
    if (!conn) return { ok: false, status: "error", text: `error: 未找到连接 "${prepared.connectionId}"，请先调用 remote_list_connections。` };
    const allowedKinds = CONNECTION_KIND_ACTIONS[action] || [];
    if (!allowedKinds.includes(conn.kind)) {
      return { ok: false, status: "error", text: `error: 连接 "${conn.name || conn.id}" 的类型是 ${conn.kind}，不能用于 ${action}。` };
    }
    const settings = store.getSettings();
    const op = createOperation(prepared, conn, settings, action);
    const rec = {
      op,
      prepared,
      action,
      connection: conn,
      controller: new AbortController(),
      requestId: null,
      driverKind: null,
      pendingApprovalId: null,
      outcome: null,
      auditWritten: false,
      localeContext: { locale: resolveLocale(context) },
    };
    operationsById.set(op.id, rec);
    const outerSignal = context && context.signal;
    const onOuterAbort = () => rec.controller.abort();
    if (outerSignal) {
      if (outerSignal.aborted) rec.controller.abort();
      else outerSignal.addEventListener("abort", onOuterAbort, { once: true });
    }
    try {
      if (rec.controller.signal.aborted) {
        return settleOperation(rec, { status: "cancelled", error: localizedReason("cancelled", rec.localeContext.locale) });
      }
      if (prepared.write && conn.readOnly) {
        const message = isChineseLocale(rec.localeContext.locale)
          ? "连接为只读，拒绝写操作。"
          : "Connection is read-only; write operations are rejected.";
        op.approvalSource = "policy";
        op.approvalDecision = "deny";
        op.approvalReason = message;
        return settleOperation(rec, { status: "denied", error: message });
      }
      const policy = commands.approvalPolicy(settings.approvalApprover, settings.approvalScope, conn.approvalScope, prepared.needsConfirm);
      op.approvalApprover = settings.approvalApprover || "human";
      op.approvalScope = commands.effectiveApprovalScope(settings.approvalScope, conn.approvalScope);
      const needsApproval = policy !== "none";
      if (needsApproval && settings.approvalMode === "system") {
        op.approvalApprover = "system";
        const decision = await requestSystemApproval(rec, conn, context);
        if (!decision.allowed) {
          const status = decision.outcome === "cancelled" ? "cancelled" : "denied";
          return settleOperation(rec, { status, error: decision.reason || localizedReason("systemRejected", rec.localeContext.locale) });
        }
      } else if (needsApproval) {
        let decision;
        if (policy === "ai") {
          op.status = "approving";
          const auto = await reviewOperation(rec, conn, context);
          if (rec.controller.signal.aborted) {
            decision = { allowed: false, cancelled: true, reason: localizedReason("cancelled", rec.localeContext.locale) };
          } else if (auto.decision === "approve") {
            op.autoReviewDecision = "approve";
            op.autoReviewReason = auto.reason || "";
            op.approvalSource = "ai";
            op.approvalDecision = "approve";
            op.approvalReason = auto.reason || "";
            decision = { allowed: true };
          } else if (auto.decision === "confirm") {
            const reason = auto.reason || localizedReason("confirm", rec.localeContext.locale);
            op.autoReviewDecision = "confirm";
            op.autoReviewReason = auto.reason || "";
            decision = await waitForHumanApproval(rec, reason);
          } else {
            op.autoReviewDecision = "unavailable";
            op.autoReviewReason = auto.error || auto.reason || "";
            const reason = localizedReason("unavailable", rec.localeContext.locale, auto.error || auto.reason || "");
            decision = await waitForHumanApproval(rec, reason);
          }
        } else {
          decision = await waitForHumanApproval(rec, "");
        }
        if (!decision.allowed) {
          const status = decision.cancelled ? "cancelled" : decision.timedOut ? "timeout" : "denied";
          if (!op.approvalSource) op.approvalSource = "human";
          if (!op.approvalDecision) op.approvalDecision = "deny";
          op.approvalReason = redactSecrets(decision.reason || "").slice(0, 300);
          return settleOperation(rec, { status, error: decision.reason || localizedReason("denied", rec.localeContext.locale) });
        }
      }
      if (rec.controller.signal.aborted) {
        return settleOperation(rec, { status: "cancelled", error: localizedReason("cancelled", rec.localeContext.locale) });
      }
      op.status = "running";
      op.startedAt = Date.now();
      const secrets = await readSecrets(conn.id);
      assertCredentials(conn, secrets);
      const result = await runOperation(rec, conn, secrets, prepared, { ...context, locale: rec.localeContext.locale });
      if (rec.controller.signal.aborted && !result.cancelled) {
        return settleOperation(rec, { ...result, status: "cancelled", error: localizedReason("cancelled", rec.localeContext.locale), cancelled: true });
      }
      return settleOperation(rec, result);
    } catch (error) {
      if (rec.outcome) return rec.outcome;
      const message = redactSecrets(errorText(error)).slice(0, 1000);
      const cancelled = rec.controller.signal.aborted;
      return settleOperation(rec, {
        status: cancelled ? "cancelled" : "error",
        error: cancelled ? localizedReason("cancelled", rec.localeContext.locale) : message,
      });
    } finally {
      if (outerSignal) outerSignal.removeEventListener("abort", onOuterAbort);
      if (!rec.outcome) operationsById.delete(op.id);
    }
  }

  async function buildSnapshot() {
    let present = new Set();
    try {
      if (credentials && typeof credentials.listRecords === "function") {
        const records = await credentials.listRecords();
        for (const entry of records || []) {
          const key = typeof entry === "string" ? entry : entry && entry.key;
          if (typeof key === "string" && key.startsWith(SECRET_KEY_PREFIX)) present.add(key);
        }
      } else if (credentials && typeof credentials.describeRecord === "function") {
        for (const conn of store.getState().connections) {
          const info = await credentials.describeRecord(credentialKey(conn.id));
          if (info && info.configured) present.add(credentialKey(conn.id));
        }
      }
    } catch {
      present = new Set();
    }
    const connections = store.getState().connections.map((conn) => ({
      ...commands.sanitizeConnection(conn),
      hasSecrets: present.has(credentialKey(conn.id)),
    }));
    return {
      connections,
      settings: { ...store.getSettings() },
      audit: store.getState().audit.map((entry) => ({ ...entry })),
      operations: operations.map((op) => ({ ...op })),
      pendingApprovals: Array.from(pendingApprovals.values()).map((entry) => ({
        id: entry.id,
        operationId: entry.operationId,
        action: entry.action,
        connectionId: entry.connectionId,
        connectionName: entry.connectionName,
        kind: entry.kind,
        summary: entry.summary,
        command: entry.command,
        reason: entry.reason,
        readOnly: entry.readOnly,
        write: entry.write,
        needsConfirm: entry.needsConfirm,
        createdAt: entry.createdAt,
        expiresAt: entry.expiresAt,
      })),
      capabilities: {
        node: process.version,
        ssh: true,
        mysql: true,
        postgres: true,
        redis: true,
        s3: true,
        credentialStore: "DSH credentials",
        autoApprovalModel: Boolean(getLlm()) && Boolean(getDefaultModel() || store.getSettings().approvalModel),
      },
      updatedAt: Date.now(),
    };
  }

  async function saveConnection(input) {
    useMessageLocale(uiLocale);
    const fail = (message) => ({ ok: false, errors: [message], error: message });
    const raw = input && input.connection && typeof input.connection === "object" ? input.connection : input;
    const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const existingId = typeof data.id === "string" ? data.id.trim() : "";
    const prev = existingId ? findConnection(existingId) : null;
    if (existingId && !prev) return fail(uiText("要编辑的连接不存在。", "The connection being edited no longer exists."));
    if (prev && data.kind !== prev.kind) return fail(uiText("连接类型不可修改。", "The connection type cannot be changed."));
    const validation = commands.validateConnectionInput(data, prev);
    if (!validation.ok) return { ok: false, errors: validation.errors, error: validation.errors.join(" ") };
    const duplicate = commands.findDuplicateConnectionName(store.getState().connections, data, existingId);
    if (duplicate) {
      return fail(uiText(
        `已存在同名 ${duplicate.kind} 连接：“${duplicate.name}”。`,
        `A ${duplicate.kind} connection named "${duplicate.name}" already exists.`
      ));
    }
    if (data.kind !== "ssh" && data.kind !== "s3") {
      const tunnelId = String(data.sshTunnel || "").trim();
      if (tunnelId) {
        const tunnelConn = findConnection(tunnelId);
        if (!tunnelConn || tunnelConn.kind !== "ssh") {
          return fail(uiText("SSH 隧道必须选择一个已保存的 SSH 连接。", "The SSH tunnel must be a saved SSH connection."));
        }
      }
    }
    const sanitized = commands.sanitizeConnection(data);
    if (!sanitized.id) sanitized.id = `conn-${crypto.randomUUID()}`;
    if (sanitized.kind === "ssh" && sanitized.auth === "key") {
      const hasKey = (typeof data.sshKey === "string" && data.sshKey.trim()) || (prev && prev.kind === "ssh" && Number(prev.sshKeyChunks) > 0);
      sanitized.sshKeyChunks = hasKey ? 1 : 0;
    }
    const existingSecrets = prev ? await readSecrets(prev.id) : {};
    const nextSecrets = mergeRawSecrets(data, existingSecrets, sanitized);
    if (sanitized.kind === "ssh") {
      if (sanitized.auth === "password" && !nextSecrets.sshPassword) {
        return fail(uiText("SSH 密码必填。", "SSH password is required."));
      }
      if (sanitized.auth === "key" && !nextSecrets.sshKey) {
        return fail(uiText("SSH 私钥内容必填。", "SSH private key is required."));
      }
    } else if (sanitized.kind === "mysql" || sanitized.kind === "postgres") {
      if (!nextSecrets.dbPassword) return fail(uiText("数据库密码必填。", "Database password is required."));
    } else if (sanitized.kind === "s3") {
      if (!nextSecrets.s3SecretAccessKey) return fail(uiText("Secret Access Key 必填。", "Secret Access Key is required."));
    }
    const previousRecord = prev ? await readRecord(prev.id) : undefined;
    try {
      await writeSecrets(sanitized.id, nextSecrets);
    } catch (error) {
      return fail(uiText("保存凭据失败：", "Could not save credentials: ") + redactSecrets(errorText(error)));
    }
    const nextConnections = prev
      ? store.getState().connections.map((conn) => (conn.id === prev.id ? sanitized : conn))
      : [...store.getState().connections, sanitized];
    try {
      store.setConnections(nextConnections);
    } catch (error) {
      await restoreSecret(sanitized.id, previousRecord);
      return fail(uiText("保存连接失败：", "Could not save the connection: ") + redactSecrets(errorText(error)));
    }
    const next = sanitized;
    return { ok: true, id: next.id, connection: next, state: await buildSnapshot() };
  }

  async function deleteConnection(input) {
    useMessageLocale(uiLocale);
    const id = typeof input === "string" ? input : String((input && input.id) || "");
    const conn = findConnection(id);
    if (!conn) return { ok: false, error: uiText("连接不存在。", "The connection does not exist.") };
    cancelOperationsForConnection(id);
    try {
      store.setConnections(store.getState().connections.filter((item) => item.id !== id));
    } catch (error) {
      return { ok: false, error: uiText("删除连接失败：", "Could not delete the connection: ") + redactSecrets(errorText(error)) };
    }
    let warning = "";
    try {
      if (credentials && typeof credentials.deleteRecord === "function") await credentials.deleteRecord(credentialKey(id));
    } catch (error) {
      warning = uiText("连接已删除，但清除凭据失败：", "The connection was deleted, but clearing its credentials failed: ") + redactSecrets(errorText(error));
    }
    return { ok: true, ...(warning ? { warning } : {}), state: await buildSnapshot() };
  }

  async function testConnection(input) {
    useMessageLocale(uiLocale);
    const raw = input && input.connection && typeof input.connection === "object" ? input.connection : input;
    const data = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const existingId = typeof data.id === "string" ? data.id.trim() : "";
    const prev = existingId ? findConnection(existingId) : null;
    if (existingId && !prev) return { ok: false, error: uiText("要测试的连接不存在。", "The connection to test no longer exists.") };
    if (prev && data.kind !== prev.kind) return { ok: false, error: uiText("连接类型不可修改。", "The connection type cannot be changed.") };
    const validation = commands.validateConnectionInput(data, prev);
    if (!validation.ok) return { ok: false, error: validation.errors.join(" "), errors: validation.errors };
    if (data.kind !== "ssh" && data.kind !== "s3") {
      const tunnelId = String(data.sshTunnel || "").trim();
      if (tunnelId) {
        const tunnel = findConnection(tunnelId);
        if (!tunnel || tunnel.kind !== "ssh") return { ok: false, error: uiText("SSH 隧道必须选择一个已保存的 SSH 连接。", "The SSH tunnel must be a saved SSH connection.") };
      }
    }
    const conn = commands.sanitizeConnection(data);
    conn.id = prev ? prev.id : "__connection_test__";
    const existingSecrets = prev ? await readSecrets(prev.id) : {};
    const secrets = mergeRawSecrets(data, existingSecrets, conn);
    const missing = missingCredential(conn, secrets);
    if (missing) return { ok: false, error: uiText(missing, "A required credential is missing. Edit the connection and enter its secret again.") };
    const requestId = `test-${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
    const controller = new AbortController();
    const started = Date.now();
    const timeoutSec = 10;
    try {
      if (conn.kind === "ssh") {
        const r = await sshDriver.probe({ ...sshSession(conn, secrets, requestId, timeoutSec) });
        persistHostKey(r && r.hostKeyLine);
        if (!r || !r.ok) return { ok: false, error: redactSecrets((r && r.error) || "SSH 连接失败") };
      } else if (conn.kind === "mysql" || conn.kind === "postgres") {
        const r = await withTunnel(conn, timeoutSec, requestId, controller.signal, (host, port) =>
          dbDriver.runQuery({
            requestId,
            kind: conn.kind,
            host,
            port,
            username: conn.dbUser,
            password: secrets.dbPassword || "",
            database: conn.dbName,
            sql: "SELECT 1 AS ok",
            timeoutSec,
            maxRows: 1,
          })
        );
        if (!r || r.error || r.cancelled || r.timedOut) return { ok: false, error: redactSecrets((r && r.error) || "数据库连接测试失败") };
      } else if (conn.kind === "redis") {
        const r = await withTunnel(conn, timeoutSec, requestId, controller.signal, (host, port) =>
          redisDriver.runCommand({
            requestId,
            host,
            port,
            username: conn.dbUser || "",
            password: secrets.dbPassword || "",
            database: conn.dbName || "0",
            args: ["PING"],
            timeoutSec,
          })
        );
        if (!r || r.error || r.cancelled || r.timedOut) return { ok: false, error: redactSecrets((r && r.error) || "Redis 连接测试失败") };
      } else if (conn.kind === "s3") {
        const r = await s3Driver.runAction({
          requestId,
          action: "list",
          endpoint: conn.s3Endpoint || "",
          region: conn.s3Region || "us-east-1",
          bucket: conn.s3Bucket || "",
          accessKeyId: conn.s3AccessKeyId || "",
          secretAccessKey: secrets.s3SecretAccessKey || "",
          sessionToken: secrets.s3SessionToken || "",
          virtualHostedStyle: conn.s3VirtualHostedStyle === true,
          timeoutSec,
          maxKeys: 1,
        });
        if (!r || r.error || r.cancelled || r.timedOut) return { ok: false, error: redactSecrets((r && r.error) || "S3 连接测试失败") };
      } else {
        return { ok: false, error: uiText("不支持的连接类型。", "Unsupported connection type.") };
      }
      return { ok: true, message: uiText("连接测试成功。", "Connection test succeeded."), elapsedMs: Date.now() - started };
    } catch (error) {
      return { ok: false, error: redactSecrets(errorText(error)) };
    }
  }

  function updateSettings(input) {
    const patch = input && input.settings && typeof input.settings === "object" ? input.settings : input;
    try {
      const settings = store.setSettings(patch || {});
      return { ok: true, settings: { ...settings } };
    } catch (error) {
      return { ok: false, error: uiText("保存设置失败：", "Could not save settings: ") + redactSecrets(errorText(error)) };
    }
  }

  function clearAudit() {
    try {
      store.setAudit([]);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: uiText("清除审计失败：", "Could not clear audit: ") + redactSecrets(errorText(error)) };
    }
  }

  function clearOperations() {
    for (let i = operations.length - 1; i >= 0; i--) {
      const op = operations[i];
      if (op.finishedAt > 0) operations.splice(i, 1);
    }
    return { ok: true };
  }

  function decideApproval(input) {
    const id = String((input && input.id) || "");
    const entry = pendingApprovals.get(id);
    if (!entry) return { ok: false, error: uiText("待确认请求不存在或已过期。", "The pending approval no longer exists or has expired.") };
    const allow = input && input.allow === true;
    const reason = input && typeof input.reason === "string" ? input.reason.trim().slice(0, 500) : "";
    const rec = operationsById.get(entry.operationId);
    if (rec) {
      rec.op.approvalSource = "human";
      rec.op.approvalDecision = allow ? "approve" : "deny";
      if (reason) rec.op.approvalReason = redactSecrets(reason).slice(0, 300);
    }
    entry.resolve({
      allowed: allow,
      ...(allow ? {} : { reason: reason || localizedReason("denied", rec ? resolveLocale(rec.localeContext) : uiLocale) }),
    });
    return { ok: true };
  }

  function cancelOperationsForConnection(id) {
    for (const rec of Array.from(operationsById.values())) {
      if (rec.op.connectionId === String(id)) rec.controller.abort();
    }
  }

  function cancelOperation(input) {
    const id = typeof input === "string" ? input : String((input && input.id) || "");
    const rec = operationsById.get(id);
    if (!rec) return { ok: false, error: uiText("操作不存在或已结束。", "The operation does not exist or has already finished.") };
    if (rec.requestId) cancelDriver(rec.driverKind, rec.requestId);
    rec.controller.abort();
    return { ok: true };
  }

  function setUiLocale(value) {
    const next = normalizeLocale(value);
    if (next) uiLocale = next;
    return uiLocale;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const rec of Array.from(operationsById.values())) {
      if (rec.pendingApprovalId) {
        const entry = pendingApprovals.get(rec.pendingApprovalId);
        if (entry) entry.resolve({ allowed: false, cancelled: true, reason: localizedReason("cancelled", rec.localeContext) });
      }
      rec.controller.abort();
    }
    for (const driver of [sshDriver, dbDriver, redisDriver, s3Driver]) {
      try {
        if (typeof driver.cancelAll === "function") driver.cancelAll();
      } catch {
        // ignore shutdown cleanup
      }
    }
    pendingApprovals.clear();
    operationsById.clear();
  }

  return {
    executeAction,
    buildSnapshot,
    saveConnection,
    deleteConnection,
    testConnection,
    updateSettings,
    clearAudit,
    clearOperations,
    decideApproval,
    cancelOperation,
    cancelOperationsForConnection,
    setUiLocale,
    formatConnectionList,
    credentialKey,
    dispose,
    // Exposed for focused tests and diagnostics; no secrets are held here.
    _internals: { getLlm, getDefaultModel, prepareJob, formatOutcome, store },
  };
}
