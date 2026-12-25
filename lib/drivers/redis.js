// Node Redis driver for the DSH Host half. This keeps the reference plugin's
// single-command, timeout/cancel, result-normalisation and redaction semantics,
// replacing Bun.RedisClient with node-redis.

import { createClient, RESP_TYPES } from "redis";

const MAX_RESULT_CHARS = 256 * 1024;
const MAX_BINARY_BYTES = 64;

function errorMessage(error) {
  if (error && typeof error.message === "string" && error.message) return error.message;
  if (error && typeof error === "object" && error.code !== undefined) return String(error.code);
  return String(error === undefined || error === null ? "Redis 命令执行失败" : error);
}

function redactRedisError(message, password) {
  let text = message && typeof message.message === "string" ? message.message : String(message ?? "");
  const secret = password === undefined || password === null ? "" : String(password);
  if (secret) {
    const candidates = new Set([secret]);
    try {
      candidates.add(encodeURIComponent(secret));
    } catch {
      // ignore
    }
    for (const candidate of candidates) if (candidate) text = text.split(candidate).join("[REDACTED]");
  }
  text = text.replace(/(\/\/)[^/\s@]*@/g, "$1[REDACTED]@");
  text = text.replace(/(\bpassword\s*=\s*)[^\s,;]+/gi, "$1[REDACTED]");
  return text;
}

function buildRedisUrl(input) {
  const c = input && typeof input === "object" ? input : {};
  const hostRaw = String(c.host ?? "").trim();
  if (!hostRaw) throw new Error("Redis 主机不能为空");
  const port = Number(c.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Redis 端口无效");
  const databaseRaw = c.database === undefined || c.database === null ? "" : String(c.database).trim();
  const databaseText = databaseRaw || "0";
  if (!/^\d+$/.test(databaseText)) throw new Error("Redis 数据库编号必须是 0..65535 的整数");
  const database = Number(databaseText);
  if (!Number.isInteger(database) || database < 0 || database > 65535) {
    throw new Error("Redis 数据库编号必须是 0..65535 的整数");
  }
  const username = String(c.username ?? "").trim();
  const password = String(c.password ?? "");
  const host = hostRaw.includes(":") && !hostRaw.startsWith("[") ? `[${hostRaw}]` : hostRaw;
  let auth = "";
  if (username || password) {
    auth = username ? encodeURIComponent(username) : "";
    if (password) auth += ":" + encodeURIComponent(password);
    auth += "@";
  }
  return `redis://${auth}${host}:${port}/${database}`;
}

function normalizeBytes(value) {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(value);
  } catch {
    const bytes = value.length > MAX_BINARY_BYTES ? value.slice(0, MAX_BINARY_BYTES) : value;
    let hex = "0x";
    for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
    return value.length > MAX_BINARY_BYTES ? hex + "…" : hex;
  }
}

function setOwn(out, key, value) {
  Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true });
}

function normalizeRedisValue(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "bigint") return String(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  if (value instanceof Uint8Array) return normalizeBytes(value);
  if (value instanceof ArrayBuffer) return normalizeBytes(new Uint8Array(value));
  if (typeof value !== "object") return String(value);
  if (depth >= 20) return "[MaxDepth]";
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  try {
    if (Array.isArray(value)) return value.map((item) => normalizeRedisValue(item, depth + 1, seen));
    if (value instanceof Set) return Array.from(value, (item) => normalizeRedisValue(item, depth + 1, seen));
    const out = {};
    if (value instanceof Map) {
      for (const [k, v] of value.entries()) setOwn(out, String(k), normalizeRedisValue(v, depth + 1, seen));
      return out;
    }
    for (const key of Object.keys(value)) setOwn(out, key, normalizeRedisValue(value[key], depth + 1, seen));
    return out;
  } finally {
    seen.delete(value);
  }
}

function formatResultText(value) {
  if (value === null) return { text: "(nil)", truncated: false };
  let text;
  try {
    text = JSON.stringify(value, null, 2);
  } catch {
    text = String(value);
  }
  if (typeof text !== "string") text = String(value);
  if (text.length > MAX_RESULT_CHARS) return { text: text.slice(0, MAX_RESULT_CHARS) + "…", truncated: true };
  return { text, truncated: false };
}

async function defaultClientFactory(url, timeoutSec) {
  const client = createClient({
    url,
    RESP: 2,
    disableOfflineQueue: true,
    disableClientInfo: true,
    socket: {
      connectTimeout: Math.max(1, Math.floor(Number(timeoutSec) * 1000)),
      reconnectStrategy: false,
    },
  });
  client.on("error", () => {});
  await client.connect();
  return client;
}

function emptyResult(overrides) {
  return {
    resultText: "",
    error: "",
    cancelled: false,
    timedOut: false,
    ...(overrides || {}),
  };
}

function validateInput(input) {
  const req = input && typeof input === "object" ? input : {};
  const requestId = String(req.requestId ?? "").trim();
  if (!requestId) return { error: "参数无效：requestId 不能为空" };
  if (requestId.length > 128) return { error: "参数无效：requestId 不能超过 128 个字符" };
  if (!Array.isArray(req.args) || !req.args.length) return { error: "参数无效：args 不能为空" };
  if (!req.args.every((item) => typeof item === "string")) {
    return { error: "参数无效：args 每一项都必须是字符串" };
  }
  if (req.args.length > 256) return { error: "参数无效：args 不能超过 256 项" };
  const command = req.args[0].trim();
  if (!command) return { error: "参数无效：命令名不能为空" };
  if (/[\x00-\x20\x7f]/.test(command)) return { error: "参数无效：命令名不能包含空白或控制字符" };
  if (req.args.join("").length > 64 * 1024) return { error: "参数无效：args 总长度不能超过 64K 字符" };
  const timeoutSec = Number(req.timeoutSec);
  if (!Number.isInteger(timeoutSec) || timeoutSec < 1 || timeoutSec > 3600) {
    return { error: "参数无效：timeoutSec 必须是 1..3600 的整数" };
  }
  let url;
  try {
    url = buildRedisUrl(req);
  } catch (error) {
    return { error: "参数无效：" + errorMessage(error) };
  }
  return {
    requestId,
    command,
    commandArgs: req.args.slice(1),
    args: req.args.slice(),
    timeoutSec,
    password: String(req.password ?? ""),
    url,
  };
}

export function createRedisDriver(options = {}) {
  const clientFactory =
    typeof options.clientFactory === "function"
      ? options.clientFactory
      : (url, timeoutSec) => defaultClientFactory(url, timeoutSec);
  const active = new Map();

  function runCommand(input) {
    const checked = validateInput(input);
    if (checked.error) return emptyResult({ error: checked.error });
    const { requestId, command, commandArgs, timeoutSec, password, url } = checked;
    if (active.has(requestId)) return emptyResult({ error: "requestId 正在执行中" });

    let client = null;
    let timer = null;
    let settled = false;
    let cancelled = false;
    let timedOut = false;
    let resolveDone = null;
    const done = new Promise((resolve) => {
      resolveDone = resolve;
    });

    function cleanup() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (active.get(requestId) === entry) active.delete(requestId);
    }

    function finish(result) {
      if (settled) return;
      settled = true;
      cleanup();
      resolveDone(result);
    }

    function close(force) {
      if (!client) return;
      try {
        if (force && typeof client.destroy === "function") client.destroy();
        else if (typeof client.close === "function") {
          const result = client.close();
          if (result && typeof result.catch === "function") result.catch(() => {});
        }
      } catch {
        // best-effort cleanup
      }
    }

    function abort(asTimedOut) {
      if (settled) return false;
      if (asTimedOut) timedOut = true;
      else cancelled = true;
      close(true);
      finish(emptyResult({ cancelled, timedOut }));
      return true;
    }

    const entry = {
      requestId,
      cancel() {
        if (settled) return false;
        return abort(false);
      },
    };
    active.set(requestId, entry);

    const timeoutMs =
      options.timeoutMs !== undefined && Number.isFinite(Number(options.timeoutMs))
        ? Math.max(1, Number(options.timeoutMs))
        : timeoutSec * 1000;
    timer = setTimeout(() => abort(true), timeoutMs);

    (async () => {
      try {
        const made = await Promise.resolve(clientFactory(url, timeoutSec));
        client = made;
        if (settled) {
          close(true);
          return;
        }
        if (!client || typeof client.sendCommand !== "function") throw new Error("Redis 驱动客户端无效");
        const value = await client.sendCommand([command, ...commandArgs], {
          typeMapping: { [RESP_TYPES.BLOB_STRING]: Buffer },
        });
        if (settled) return;
        close(false);
        const formatted = formatResultText(normalizeRedisValue(value));
        const output = emptyResult({ resultText: formatted.text, error: "" });
        if (formatted.truncated) output.truncated = true;
        finish(output);
      } catch (error) {
        if (settled) return;
        close(true);
        finish(emptyResult({ error: redactRedisError(errorMessage(error), password) }));
      }
    })();

    return done;
  }

  function cancelCommand(requestId) {
    const entry = active.get(String(requestId));
    return entry ? entry.cancel() : false;
  }

  function cancelAll() {
    let count = 0;
    for (const entry of Array.from(active.values())) if (entry.cancel()) count += 1;
    return count;
  }

  return { runCommand, cancelCommand, cancelAll };
}

export { buildRedisUrl, normalizeRedisValue, redactRedisError, validateInput };
