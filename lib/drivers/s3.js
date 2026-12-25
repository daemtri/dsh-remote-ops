// Node S3 driver for the DSH Host half. Replaces Bun.S3Client with explicit
// AWS SDK v3 credentials and commands. Adapter factories are injectable so the
// result normalisation and lifecycle logic can be tested without a network.

const DEFAULT_REGION = "us-east-1";
const MAX_BINARY_BYTES = 256;
const MAX_KEY_CHARS = 1024;
const MAX_CONTENT_CHARS = 256 * 1024;
const S3_ACTIONS = new Set(["list", "stat", "read", "write", "delete", "presign"]);

function errorMessage(error) {
  if (error && typeof error.message === "string" && error.message) return error.message;
  if (error && typeof error === "object" && error.code !== undefined) return String(error.code);
  return String(error === undefined || error === null ? "S3 操作失败" : error);
}

function redactS3Error(message, secrets) {
  let text = message && typeof message.message === "string" ? message.message : String(message ?? "");
  const source = secrets && typeof secrets === "object" ? secrets : {};
  const candidates = new Set();
  for (const value of [source.secretAccessKey, source.sessionToken]) {
    if (value === undefined || value === null) continue;
    const secret = String(value);
    if (!secret) continue;
    candidates.add(secret);
    try {
      candidates.add(encodeURIComponent(secret));
    } catch {
      // ignore
    }
  }
  text = text.replace(/(\/\/)[^/\s@]*@/g, "$1[REDACTED]@");
  text = text.replace(
    /([?&](?:X-Amz-Security-Token|X-Amz-Credential|X-Amz-Signature|secretAccessKey|secret_access_key|sessionToken|session_token)=)[^&\s]*/gi,
    "$1[REDACTED]"
  );
  text = text.replace(
    /(\b(?:secretAccessKey|secret_access_key|sessionToken|session_token|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN)\s*[=:]\s*)[^\s,;&]+/gi,
    "$1[REDACTED]"
  );
  for (const candidate of candidates) if (candidate) text = text.split(candidate).join("[REDACTED]");
  return text;
}

function hasControlChars(value) {
  return /[\x00-\x1f\x7f]/.test(value);
}

function buildS3ClientConfig(input) {
  const c = input && typeof input === "object" ? input : {};
  const accessKeyId = c.accessKeyId === undefined || c.accessKeyId === null ? "" : String(c.accessKeyId).trim();
  if (!accessKeyId) throw new Error("S3 Access Key ID 不能为空");
  if (accessKeyId.length > 256) throw new Error("S3 Access Key ID 不能超过 256 个字符");
  if (/[\s\x00-\x1f\x7f]/.test(accessKeyId)) throw new Error("S3 Access Key ID 不能包含空白或控制字符");
  const secretAccessKey = c.secretAccessKey === undefined || c.secretAccessKey === null ? "" : String(c.secretAccessKey);
  if (typeof c.secretAccessKey !== "string" || !secretAccessKey.trim()) throw new Error("S3 Secret Access Key 不能为空");
  const bucketRaw = c.bucket === undefined || c.bucket === null ? "" : String(c.bucket);
  const bucket = bucketRaw.trim();
  if (!bucket) throw new Error("S3 Bucket 不能为空");
  if (/[\s\x00-\x1f\x7f]/.test(bucketRaw)) throw new Error("S3 Bucket 不能包含空白或控制字符");
  if (bucket.length > 255) throw new Error("S3 Bucket 不能超过 255 个字符");
  const regionRaw = c.region === undefined || c.region === null ? "" : String(c.region).trim();
  const region = regionRaw || DEFAULT_REGION;
  if (/[\s\x00-\x1f\x7f]/.test(region)) throw new Error("S3 Region 不能包含空白或控制字符");
  if (region.length > 64) throw new Error("S3 Region 不能超过 64 个字符");
  const endpointRaw = c.endpoint === undefined || c.endpoint === null ? "" : String(c.endpoint).trim();
  let endpoint = "";
  if (endpointRaw) {
    if (hasControlChars(endpointRaw)) throw new Error("Endpoint 不能包含控制字符");
    let url;
    try {
      url = new URL(endpointRaw);
    } catch {
      throw new Error("Endpoint 必须是合法的 http(s) URL");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Endpoint 仅支持 http:// 或 https://");
    if (!url.hostname) throw new Error("Endpoint 缺少主机名");
    const schemeIndex = endpointRaw.indexOf("://");
    const authority = endpointRaw.slice(schemeIndex + 3).split(/[/?#]/)[0];
    if (url.username || url.password || authority.includes("@")) throw new Error("Endpoint 不能包含用户信息");
    if (url.search || url.hash || endpointRaw.includes("?") || endpointRaw.includes("#")) {
      throw new Error("Endpoint 不能包含查询参数或片段");
    }
    endpoint = endpointRaw.replace(/\/+$/, "");
  }
  const sessionToken = c.sessionToken === undefined || c.sessionToken === null ? "" : String(c.sessionToken).trim();
  let virtualHostedStyle = false;
  if (c.virtualHostedStyle !== undefined && c.virtualHostedStyle !== null) {
    if (typeof c.virtualHostedStyle !== "boolean") throw new Error("virtualHostedStyle 必须是布尔值");
    virtualHostedStyle = c.virtualHostedStyle;
  }
  return { accessKeyId, secretAccessKey, sessionToken, bucket, region, endpoint, virtualHostedStyle };
}

function normalizeS3Date(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  if (typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
  }
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return "";
    const parsed = new Date(text);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  }
  return String(value);
}

function decodeUtf8(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

function trailingIncompleteUtf8Length(bytes) {
  if (!bytes.length) return 0;
  let continuations = 0;
  let index = bytes.length - 1;
  while (index >= 0 && continuations < 3 && bytes[index] >= 0x80 && bytes[index] <= 0xbf) {
    continuations += 1;
    index -= 1;
  }
  if (index < 0) return 0;
  const lead = bytes[index];
  let expected = 0;
  if (lead >= 0xc2 && lead <= 0xdf) expected = 2;
  else if (lead >= 0xe0 && lead <= 0xef) expected = 3;
  else if (lead >= 0xf0 && lead <= 0xf4) expected = 4;
  if (!expected) return 0;
  const available = continuations + 1;
  return available < expected ? available : 0;
}

function normalizeSize(value) {
  const size = Number(value);
  return Number.isFinite(size) && size >= 0 ? size : 0;
}

let awsPromise = null;
async function loadAws() {
  if (!awsPromise) {
    awsPromise = Promise.all([import("@aws-sdk/client-s3"), import("@aws-sdk/s3-request-presigner")]).then(
      ([s3, presigner]) => ({ ...s3, getSignedUrl: presigner.getSignedUrl })
    );
  }
  return awsPromise;
}

async function defaultS3ClientFactory(config) {
  const aws = await loadAws();
  const { S3Client, ListObjectsV2Command, HeadObjectCommand, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, getSignedUrl } = aws;
  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint || undefined,
    forcePathStyle: !config.virtualHostedStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      ...(config.sessionToken ? { sessionToken: config.sessionToken } : {}),
    },
  });
  const run = (command, signal) => client.send(command, signal ? { abortSignal: signal } : undefined);
  return {
    async list(params, signal) {
      const response = await run(
        new ListObjectsV2Command({
          Bucket: config.bucket,
          MaxKeys: params.maxKeys,
          ...(params.prefix ? { Prefix: params.prefix } : {}),
          ...(params.startAfter ? { StartAfter: params.startAfter } : {}),
        }),
        signal
      );
      const contents = Array.isArray(response.Contents) ? response.Contents : [];
      const objects = contents.map((item) => ({
        key: String(item.Key ?? ""),
        size: normalizeSize(item.Size),
        lastModified: normalizeS3Date(item.LastModified),
        etag: String(item.ETag ?? ""),
      }));
      const isTruncated = Boolean(response.IsTruncated);
      return {
        objects,
        isTruncated,
        ...(isTruncated && objects.length ? { nextStartAfter: objects[objects.length - 1].key } : {}),
      };
    },
    async stat(key, signal) {
      const response = await run(new HeadObjectCommand({ Bucket: config.bucket, Key: key }), signal);
      return {
        size: normalizeSize(response.ContentLength),
        etag: String(response.ETag ?? ""),
        type: String(response.ContentType ?? ""),
        lastModified: normalizeS3Date(response.LastModified),
      };
    },
    async read(key, offset, maxBytes, signal) {
      let response;
      try {
        response = await run(
          new GetObjectCommand({
            Bucket: config.bucket,
            Key: key,
            Range: `bytes=${offset}-${offset + maxBytes}`,
          }),
          signal
        );
      } catch (error) {
        const status = error && error.$metadata && error.$metadata.httpStatusCode;
        const name = String((error && error.name) || "");
        if (status === 416 || name === "InvalidRange") {
          try {
            const info = await this.stat(key, signal);
            if (offset >= info.size) {
              return { bytesRead: 0, binary: false, text: "", truncated: false };
            }
          } catch {
            // Preserve the original range error when stat also fails.
          }
        }
        throw error;
      }
      const raw = response.Body && typeof response.Body.transformToByteArray === "function"
        ? await response.Body.transformToByteArray()
        : new Uint8Array(0);
      const retained = raw.length > maxBytes ? raw.slice(0, maxBytes) : raw;
      const moreBytes = raw.length > maxBytes;
      let bytesRead = retained.length;
      let text = decodeUtf8(retained);
      if (text === null && moreBytes) {
        const trim = trailingIncompleteUtf8Length(retained);
        if (trim > 0) {
          const candidate = retained.slice(0, retained.length - trim);
          const decoded = decodeUtf8(candidate);
          if (decoded !== null) {
            text = decoded;
            bytesRead = candidate.length;
          }
        }
      }
      if (text !== null) {
        return { bytesRead, binary: false, text, truncated: moreBytes };
      }
      const preview = retained.length > MAX_BINARY_BYTES ? retained.slice(0, MAX_BINARY_BYTES) : retained;
      let hex = "0x";
      for (let i = 0; i < preview.length; i++) hex += preview[i].toString(16).padStart(2, "0");
      if (retained.length > MAX_BINARY_BYTES) hex += "…";
      return {
        bytesRead: retained.length,
        binary: true,
        hex,
        truncated: moreBytes || retained.length > MAX_BINARY_BYTES,
      };
    },
    async write(key, content, contentType, signal) {
      await run(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: content,
          ...(contentType ? { ContentType: contentType } : {}),
        }),
        signal
      );
      return { bytesWritten: Buffer.byteLength(content, "utf8") };
    },
    async delete(key, signal) {
      await run(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }), signal);
      return { deleted: true };
    },
    async presign(key, method, expiresIn, signal) {
      const command =
        method === "HEAD"
          ? new HeadObjectCommand({ Bucket: config.bucket, Key: key })
          : new GetObjectCommand({ Bucket: config.bucket, Key: key });
      return { url: await getSignedUrl(client, command, { expiresIn, abortSignal: signal }) };
    },
    async close() {
      try {
        client.destroy();
      } catch {
        // ignore
      }
    },
  };
}

function emptyResult(action, overrides) {
  return {
    action: typeof action === "string" ? action : "",
    result: null,
    error: "",
    cancelled: false,
    timedOut: false,
    ...(overrides || {}),
  };
}

function validateKeyField(value) {
  if (typeof value !== "string" || !value.trim()) return "key 不能为空";
  if (value.length > MAX_KEY_CHARS) return `key 不能超过 ${MAX_KEY_CHARS} 个字符`;
  if (hasControlChars(value)) return "key 不能包含控制字符";
  return "";
}

function integerParam(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "string" && value.trim() === "") return fallback;
  if (typeof value === "boolean") return Number.NaN;
  return Number(value);
}

function validateInput(input) {
  const req = input && typeof input === "object" ? input : {};
  const action = req.action === undefined || req.action === null ? "" : String(req.action).trim();
  const secrets = {
    secretAccessKey: req.secretAccessKey === undefined || req.secretAccessKey === null ? "" : String(req.secretAccessKey),
    sessionToken: req.sessionToken === undefined || req.sessionToken === null ? "" : String(req.sessionToken),
  };
  const requestId = String(req.requestId ?? "").trim();
  if (!requestId) return { action, secrets, error: "参数无效：requestId 不能为空" };
  if (requestId.length > 128) return { action, secrets, error: "参数无效：requestId 不能超过 128 个字符" };
  if (!S3_ACTIONS.has(action)) return { action, secrets, error: "参数无效：不支持的 S3 操作" };
  const timeoutSec = Number(req.timeoutSec);
  if (!Number.isInteger(timeoutSec) || timeoutSec < 1 || timeoutSec > 3600) {
    return { action, secrets, error: "参数无效：timeoutSec 必须是 1..3600 的整数" };
  }
  let clientConfig;
  try {
    clientConfig = buildS3ClientConfig(req);
  } catch (error) {
    return { action, secrets, error: "参数无效：" + errorMessage(error) };
  }
  const params = {};
  if (action === "list") {
    const maxKeys = integerParam(req.maxKeys, 200);
    if (!Number.isInteger(maxKeys) || maxKeys < 1 || maxKeys > 200) {
      return { action, secrets, error: "参数无效：maxKeys 必须是 1..200 的整数" };
    }
    params.maxKeys = maxKeys;
    for (const field of ["prefix", "startAfter"]) {
      const value = req[field];
      if (value === undefined || value === null) continue;
      if (typeof value !== "string") return { action, secrets, error: `参数无效：${field} 必须是字符串` };
      if (value.length > MAX_KEY_CHARS) return { action, secrets, error: `参数无效：${field} 不能超过 ${MAX_KEY_CHARS} 个字符` };
      if (hasControlChars(value)) return { action, secrets, error: `参数无效：${field} 不能包含控制字符` };
      if (value) params[field] = value;
    }
  } else {
    const keyError = validateKeyField(req.key);
    if (keyError) return { action, secrets, error: "参数无效：" + keyError };
    params.key = req.key;
  }
  if (action === "read") {
    const offset = integerParam(req.offset, 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return { action, secrets, error: "参数无效：offset 必须是非负整数" };
    const maxBytes = integerParam(req.maxBytes, 65536);
    if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > 65536) {
      return { action, secrets, error: "参数无效：maxBytes 必须是 1..65536 的整数" };
    }
    params.offset = offset;
    params.maxBytes = maxBytes;
  } else if (action === "write") {
    if (typeof req.content !== "string") return { action, secrets, error: "参数无效：content 必须是字符串" };
    if (req.content.length > MAX_CONTENT_CHARS) return { action, secrets, error: "参数无效：content 不能超过 262144 个字符" };
    params.content = req.content;
    if (req.contentType !== undefined && req.contentType !== null) {
      if (typeof req.contentType !== "string") return { action, secrets, error: "参数无效：contentType 必须是字符串" };
      const contentType = req.contentType.trim();
      if (contentType.length > 200) return { action, secrets, error: "参数无效：contentType 不能超过 200 个字符" };
      if (hasControlChars(contentType)) return { action, secrets, error: "参数无效：contentType 不能包含控制字符" };
      if (contentType) params.contentType = contentType;
    }
  } else if (action === "presign") {
    let method = "GET";
    if (req.method !== undefined && req.method !== null && req.method !== "") {
      if (typeof req.method !== "string") return { action, secrets, error: "参数无效：method 仅支持 GET 或 HEAD" };
      method = req.method.trim().toUpperCase();
    }
    if (method !== "GET" && method !== "HEAD") return { action, secrets, error: "参数无效：method 仅支持 GET 或 HEAD" };
    const expiresIn = integerParam(req.expiresIn, 3600);
    if (!Number.isInteger(expiresIn) || expiresIn < 60 || expiresIn > 604800) {
      return { action, secrets, error: "参数无效：expiresIn 必须是 60..604800 的整数" };
    }
    params.method = method;
    params.expiresIn = expiresIn;
  }
  return { requestId, action, timeoutSec, secrets, clientConfig, params };
}

async function executeAction(client, action, params, signal) {
  if (!client || typeof client !== "object") throw new Error("S3 驱动客户端无效");
  if (action === "list") {
    if (typeof client.list !== "function") throw new Error("S3 驱动客户端无效");
    return client.list(params, signal);
  }
  if (action === "stat") {
    if (typeof client.stat !== "function") throw new Error("S3 驱动客户端无效");
    const info = await client.stat(params.key, signal);
    return { key: params.key, ...info };
  }
  if (action === "read") {
    if (typeof client.read !== "function") throw new Error("S3 驱动客户端无效");
    const result = await client.read(params.key, params.offset, params.maxBytes, signal);
    return { key: params.key, offset: params.offset, ...result };
  }
  if (action === "write") {
    if (typeof client.write !== "function") throw new Error("S3 驱动客户端无效");
    const result = await client.write(params.key, params.content, params.contentType, signal);
    return { key: params.key, bytesWritten: result.bytesWritten, ...(params.contentType ? { contentType: params.contentType } : {}) };
  }
  if (action === "delete") {
    if (typeof client.delete !== "function") throw new Error("S3 驱动客户端无效");
    await client.delete(params.key, signal);
    return { key: params.key, deleted: true };
  }
  if (action === "presign") {
    if (typeof client.presign !== "function") throw new Error("S3 驱动客户端无效");
    const result = await client.presign(params.key, params.method, params.expiresIn, signal);
    return { key: params.key, method: params.method, url: result.url, expiresIn: params.expiresIn };
  }
  throw new Error("不支持的 S3 操作");
}

export function createS3Driver(options = {}) {
  const clientFactory = typeof options.clientFactory === "function" ? options.clientFactory : defaultS3ClientFactory;
  const active = new Map();

  async function runAction(input) {
    const checked = validateInput(input);
    if (checked.error) return emptyResult(checked.action, { error: checked.error });
    const { requestId, action, timeoutSec, secrets, clientConfig, params } = checked;
    if (active.has(requestId)) return emptyResult(action, { error: "requestId 正在执行中" });

    let client = null;
    let timer = null;
    let settled = false;
    let cancelled = false;
    let timedOut = false;
    let resolveDone = null;
    const done = new Promise((resolve) => {
      resolveDone = resolve;
    });
    const controller = new AbortController();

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

    function close() {
      if (client && typeof client.close === "function") {
        try {
          Promise.resolve(client.close()).catch(() => {});
        } catch {
          // ignore
        }
      }
    }

    function abort(asTimedOut) {
      if (settled) return false;
      if (asTimedOut) timedOut = true;
      else cancelled = true;
      controller.abort();
      close();
      finish(emptyResult(action, { cancelled, timedOut }));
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

    try {
      client = await Promise.resolve(clientFactory(clientConfig, controller.signal));
      if (settled) {
        close();
        return done;
      }
    } catch (error) {
      if (!settled) {
        close();
        finish(emptyResult(action, { error: redactS3Error(errorMessage(error), secrets) }));
      }
      return done;
    }

    Promise.resolve()
      .then(() => executeAction(client, action, params, controller.signal))
      .then(
        (result) => {
          if (settled) return;
          close();
          finish(emptyResult(action, { result: result === undefined ? null : result }));
        },
        (error) => {
          if (settled) return;
          close();
          finish(emptyResult(action, { error: redactS3Error(errorMessage(error), secrets) }));
        }
      );
    return done;
  }

  function cancelAction(requestId) {
    const entry = active.get(String(requestId));
    return entry ? entry.cancel() : false;
  }

  function cancelAll() {
    let count = 0;
    for (const entry of Array.from(active.values())) if (entry.cancel()) count += 1;
    return count;
  }

  return { runAction, cancelAction, cancelAll };
}

export { buildS3ClientConfig, redactS3Error, validateInput, decodeUtf8, trailingIncompleteUtf8Length };
