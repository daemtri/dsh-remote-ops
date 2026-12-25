// Node database driver used by the DSH Host half. The OpenCode original used
// Bun.SQL; this adapter keeps the same request/result contract but talks to
// mysql2 and pg, both isolated behind injected factories for tests.

const DEFAULT_MAX_ROWS = 200;
const MAX_RESULT_CHARS = 256 * 1024;
const MAX_CELL_CHARS = 64 * 1024;

function errorMessage(error) {
  if (error && typeof error.message === "string" && error.message) return error.message;
  if (error && typeof error === "object" && error.code !== undefined) return String(error.code);
  return String(error === undefined || error === null ? "数据库查询失败" : error);
}

function redactError(message, password) {
  let text = message && typeof message.message === "string" ? message.message : String(message ?? "");
  const secret = password === undefined || password === null ? "" : String(password);
  if (secret) text = text.split(secret).join("[REDACTED]");
  text = text.replace(/(\/\/[^:\s/?#]+:)[^/\s]*@/g, "$1[REDACTED]@");
  return text;
}

function normalizeCell(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  }
  if (value instanceof Uint8Array) {
    const bytes = value.length > 64 ? value.slice(0, 64) : value;
    let hex = "0x";
    for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
    return value.length > 64 ? hex + "…" : hex;
  }
  if (value instanceof ArrayBuffer) return normalizeCell(new Uint8Array(value));
  if (typeof value === "object") {
    try {
      const text = JSON.stringify(value);
      if (typeof text === "string") return text.length > 2000 ? text.slice(0, 2000) + "…" : text;
    } catch {
      // fall through
    }
  }
  return String(value);
}

function boundResult(columnsInput, rowsInput, affectedRowsInput, maxRows, maxChars) {
  const columns = Array.isArray(columnsInput) ? columnsInput.map(String) : [];
  const allRows = Array.isArray(rowsInput) ? rowsInput : [];
  const rowLimit = Math.min(allRows.length, Math.max(1, Number(maxRows) || DEFAULT_MAX_ROWS));
  const rows = [];
  let used = columns.join("").length;
  let truncated = allRows.length > rowLimit;
  for (let i = 0; i < rowLimit; i++) {
    const source = allRows[i];
    const cells = Array.isArray(source) ? source : [source];
    const outRow = [];
    let rowChars = 0;
    let fits = true;
    for (const raw of cells) {
      if (raw === null || raw === undefined) {
        if (used + rowChars + 4 > maxChars) {
          fits = false;
          break;
        }
        outRow.push(null);
        rowChars += 4;
        continue;
      }
      let text = String(raw);
      if (text.length > MAX_CELL_CHARS) {
        text = text.slice(0, MAX_CELL_CHARS) + "…";
        truncated = true;
      }
      if (used + rowChars + text.length > maxChars) {
        fits = false;
        break;
      }
      outRow.push(text);
      rowChars += text.length;
    }
    if (!fits) {
      truncated = true;
      break;
    }
    used += rowChars;
    rows.push(outRow);
  }
  const affectedRows = Number(affectedRowsInput);
  return {
    columns,
    rows,
    affectedRows: Number.isFinite(affectedRows) && affectedRows > 0 ? Math.floor(affectedRows) : 0,
    truncated,
  };
}

function emptyResult(overrides) {
  return {
    columns: [],
    rows: [],
    affectedRows: 0,
    error: "",
    cancelled: false,
    timedOut: false,
    truncated: false,
    ...(overrides || {}),
  };
}

function validateInput(input) {
  const req = input && typeof input === "object" ? input : {};
  const requestId = String(req.requestId ?? "").trim();
  if (!requestId) return { error: "参数无效：requestId 不能为空" };
  if (requestId.length > 128) return { error: "参数无效：requestId 不能超过 128 个字符" };
  const kind = req.kind === "postgres" ? "postgres" : req.kind === "mysql" ? "mysql" : "";
  if (!kind) return { error: "参数无效：数据库类型必须是 mysql 或 postgres" };
  const host = String(req.host ?? "").trim();
  if (!host || /[\s\x00-\x1f\x7f]/.test(host) || host.startsWith("-")) {
    return { error: "参数无效：数据库主机无效" };
  }
  const port = Number(req.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { error: "参数无效：数据库端口无效" };
  }
  const username = String(req.username ?? "").trim();
  if (!username || username.length > 128) return { error: "参数无效：数据库用户名无效" };
  const database = String(req.database ?? "").trim();
  if (!database) return { error: "参数无效：数据库名不能为空" };
  const sql = String(req.sql ?? "");
  if (!sql.trim()) return { error: "参数无效：SQL 不能为空" };
  const timeoutSec = Number(req.timeoutSec);
  if (!Number.isInteger(timeoutSec) || timeoutSec < 1 || timeoutSec > 3600) {
    return { error: "参数无效：timeoutSec 必须是 1..3600 的整数" };
  }
  let maxRows = DEFAULT_MAX_ROWS;
  if (req.maxRows !== undefined) {
    maxRows = Number(req.maxRows);
    if (!Number.isInteger(maxRows) || maxRows < 1 || maxRows > DEFAULT_MAX_ROWS) {
      return { error: "参数无效：maxRows 必须是 1..200 的整数" };
    }
  }
  return {
    requestId,
    kind,
    host,
    port,
    username,
    password: String(req.password ?? ""),
    database,
    sql,
    timeoutSec,
    maxRows,
  };
}

async function defaultMysqlFactory(connection, timeoutSec) {
  const mysql = await import("mysql2/promise");
  const client = await mysql.createConnection({
    host: connection.host,
    port: connection.port,
    user: connection.username,
    password: connection.password,
    database: connection.database,
    connectTimeout: Math.min(timeoutSec * 1000, 2147483647),
    multipleStatements: false,
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: false,
  });
  return {
    async query(sql) {
      const [result, fields] = await client.query({ sql, rowsAsArray: false });
      if (Array.isArray(result)) {
        const columns = Array.isArray(fields)
          ? fields.map((field) => String(field.name))
          : result[0] && typeof result[0] === "object"
            ? Object.keys(result[0])
            : [];
        const rows = result.map((row) => columns.map((col) => normalizeCell(row ? row[col] : undefined)));
        return { columns, rows, affectedRows: 0 };
      }
      return { columns: [], rows: [], affectedRows: Number(result && result.affectedRows) || 0 };
    },
    async close(force) {
      try {
        if (force) client.destroy();
        else await client.end();
      } catch {
        try {
          client.destroy();
        } catch {
          // already closed
        }
      }
    },
  };
}

async function defaultPgFactory(connection, timeoutSec) {
  const { Client } = await import("pg");
  const client = new Client({
    host: connection.host,
    port: connection.port,
    user: connection.username,
    password: connection.password,
    database: connection.database,
    connectionTimeoutMillis: Math.min(timeoutSec * 1000, 2147483647),
  });
  await client.connect();
  return {
    async query(sql) {
      const result = await client.query({ text: sql, rowMode: "array" });
      const fields = Array.isArray(result.fields) ? result.fields : [];
      const columns = fields.map((field) => String(field.name));
      const rows = (Array.isArray(result.rows) ? result.rows : []).map((row) =>
        columns.map((_, index) => normalizeCell(Array.isArray(row) ? row[index] : row && row[columns[index]]))
      );
      const affectedRows = result.command === "SELECT" || result.command === "SHOW" ? 0 : Number(result.rowCount) || 0;
      return { columns, rows, affectedRows };
    },
    async close(force) {
      if (force) {
        try {
          const stream = client.connection && client.connection.stream;
          if (stream && typeof stream.destroy === "function") stream.destroy();
        } catch {
          // best effort
        }
      }
      try {
        await client.end();
      } catch {
        // already closed
      }
    },
  };
}

export function createDbDriver(options = {}) {
  const mysqlFactory = typeof options.mysqlFactory === "function" ? options.mysqlFactory : defaultMysqlFactory;
  const pgFactory = typeof options.pgFactory === "function" ? options.pgFactory : defaultPgFactory;
  const active = new Map();

  function runQuery(input) {
    const checked = validateInput(input);
    if (checked.error) return emptyResult({ error: checked.error });
    const { requestId, kind, timeoutSec, maxRows, password } = checked;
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

    function abort(asTimedOut) {
      if (settled) return false;
      if (asTimedOut) timedOut = true;
      else cancelled = true;
      if (client && typeof client.close === "function") {
        Promise.resolve(client.close(true)).catch(() => {});
      }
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

    const connection = {
      host: checked.host,
      port: checked.port,
      username: checked.username,
      password,
      database: checked.database,
    };

    const timeoutMs =
      options.timeoutMs !== undefined && Number.isFinite(Number(options.timeoutMs))
        ? Math.max(1, Number(options.timeoutMs))
        : timeoutSec * 1000;
    timer = setTimeout(() => abort(true), timeoutMs);

    (async () => {
      try {
        const factory = kind === "postgres" ? pgFactory : mysqlFactory;
        client = await factory(connection, timeoutSec);
        if (settled) {
          if (client && typeof client.close === "function") Promise.resolve(client.close(true)).catch(() => {});
          return;
        }
        if (!client || typeof client.query !== "function") throw new Error("数据库驱动客户端无效");
        const raw = await client.query(checked.sql);
        if (settled) return;
        const normalized = boundResult(raw && raw.columns, raw && raw.rows, raw && raw.affectedRows, maxRows, MAX_RESULT_CHARS);
        try {
          if (client && typeof client.close === "function") Promise.resolve(client.close(false)).catch(() => {});
        } catch {
          // ignore close failures after a successful query
        }
        finish(emptyResult({ ...normalized, error: "" }));
      } catch (error) {
        if (settled) return;
        try {
          if (client && typeof client.close === "function") Promise.resolve(client.close(true)).catch(() => {});
        } catch {
          // ignore
        }
        finish(emptyResult({ error: redactError(errorMessage(error), password) }));
      }
    })();

    return done;
  }

  function cancelQuery(requestId) {
    const entry = active.get(String(requestId));
    return entry ? entry.cancel() : false;
  }

  function cancelAll() {
    let count = 0;
    for (const entry of Array.from(active.values())) if (entry.cancel()) count += 1;
    return count;
  }

  return { runQuery, cancelQuery, cancelAll };
}

export { normalizeCell, boundResult, redactError, validateInput };
