import test from "node:test";
import assert from "node:assert/strict";
import { createDbDriver, normalizeCell, redactError } from "../lib/drivers/db.js";
import { createRedisDriver } from "../lib/drivers/redis.js";
import { createS3Driver, buildS3ClientConfig } from "../lib/drivers/s3.js";
import { verifyHostKey } from "../lib/drivers/ssh.js";

const dbInput = {
  requestId: "db-test-1",
  kind: "mysql",
  host: "db.test",
  port: 3306,
  username: "user",
  password: "db-password-secret",
  database: "app",
  sql: "SELECT 1",
  timeoutSec: 5,
  maxRows: 2,
};

test("database driver normalises rows, truncates and closes its client", async () => {
  let closed = false;
  const driver = createDbDriver({
    mysqlFactory: async () => ({
      async query(sql) {
        assert.equal(sql, "SELECT 1");
        return { columns: ["name", "count"], rows: [["a", "1"], ["b", "2"], ["c", "3"]], affectedRows: 0 };
      },
      async close() {
        closed = true;
      },
    }),
  });
  const result = await driver.runQuery(dbInput);
  assert.equal(result.error, "");
  assert.deepEqual(result.columns, ["name", "count"]);
  assert.deepEqual(result.rows, [["a", "1"], ["b", "2"]]);
  assert.equal(result.truncated, true);
  assert.equal(closed, true);
  assert.equal(normalizeCell(BigInt(42)), "42");
  assert.equal(normalizeCell(new Date("2026-01-02T03:04:05.000Z")), "2026-01-02T03:04:05.000Z");
  assert.equal(normalizeCell(Uint8Array.from([0, 255])), "0x00ff");
  assert.equal(normalizeCell(null), null);
});

test("database driver redacts errors, handles timeout and cancellation", async () => {
  const failing = createDbDriver({
    mysqlFactory: async () => ({
      async query() {
        throw new Error(`login failed for ${dbInput.password} on mysql://u:${dbInput.password}@db.test/a`);
      },
      async close() {},
    }),
  });
  const failed = await failing.runQuery(dbInput);
  assert.equal(failed.error.includes(dbInput.password), false);
  assert.match(failed.error, /REDACTED/);
  assert.equal(redactError("mysql://user:secret@host/db", "secret"), "mysql://user:[REDACTED]@host/db");

  const closed = [];
  const pendingExecutor = () => ({ query: () => new Promise(() => {}), close: async (force) => closed.push(force) });
  const timed = createDbDriver({ mysqlFactory: async () => pendingExecutor(), timeoutMs: 20 });
  const timedResult = await timed.runQuery(dbInput);
  assert.equal(timedResult.timedOut, true);
  assert.equal(timedResult.cancelled, false);
  assert.deepEqual(closed, [true]);

  const cancellable = createDbDriver({ mysqlFactory: async () => pendingExecutor() });
  const running = cancellable.runQuery(dbInput);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(cancellable.cancelQuery(dbInput.requestId), true);
  const cancelled = await running;
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.timedOut, false);

  const invalid = await failing.runQuery({ ...dbInput, sql: " " });
  assert.match(invalid.error, /SQL/);
});

test("database driver times out and cancels even while a connection attempt is pending", async () => {
  const hangingFactory = () => new Promise(() => {});
  const timed = createDbDriver({ mysqlFactory: hangingFactory, timeoutMs: 20 });
  const timedResult = await timed.runQuery({ ...dbInput, requestId: "db-connect-timeout" });
  assert.equal(timedResult.timedOut, true);
  assert.equal(timedResult.cancelled, false);

  const cancellable = createDbDriver({ mysqlFactory: hangingFactory });
  const running = cancellable.runQuery({ ...dbInput, requestId: "db-connect-cancel" });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(cancellable.cancelQuery("db-connect-cancel"), true);
  const cancelled = await running;
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.timedOut, false);
});

test("Redis driver sends a single command, decodes buffers and redacts errors", async () => {
  const calls = [];
  let closed = 0;
  const driver = createRedisDriver({
    clientFactory: async () => ({
      async sendCommand(args, options) {
        calls.push({ args, options });
        return [Buffer.from("hello"), 42, null];
      },
      async close() {
        closed += 1;
      },
      destroy() {},
    }),
  });
  const input = { requestId: "redis-1", host: "redis.test", port: 6379, username: "", password: "redis-secret", database: "2", args: ["MGET", "a", "b"], timeoutSec: 5 };
  const result = await driver.runCommand(input);
  assert.equal(result.error, "");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args, ["MGET", "a", "b"]);
  assert.equal(calls[0].options.typeMapping[36], Buffer);
  assert.match(result.resultText, /hello/);
  assert.equal(closed, 1);

  let errorResult = null;
  const failing = createRedisDriver({
    clientFactory: async () => ({
      async sendCommand() {
        throw new Error(`ERR auth failed redis://:${input.password}@redis.test/2`);
      },
      async close() {},
      destroy() {},
    }),
  });
  errorResult = await failing.runCommand(input);
  assert.equal(errorResult.error.includes("redis-secret"), false);
  assert.match(errorResult.error, /REDACTED/);
});

test("Redis driver times out and cancels pending commands", async () => {
  const make = (timeoutMs) =>
    createRedisDriver({
      clientFactory: async () => ({
        sendCommand: () => new Promise(() => {}),
        close: async () => {},
        destroy() {},
      }),
      ...(timeoutMs ? { timeoutMs } : {}),
    });
  const input = { requestId: "redis-timeout", host: "redis.test", port: 6379, username: "", password: "", database: "0", args: ["GET", "x"], timeoutSec: 5 };
  const timed = await make(15).runCommand(input);
  assert.equal(timed.timedOut, true);
  const driver = make();
  const running = driver.runCommand({ ...input, requestId: "redis-cancel" });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(driver.cancelCommand("redis-cancel"), true);
  const cancelled = await running;
  assert.equal(cancelled.cancelled, true);
  assert.equal(driver.cancelAll(), 0);
});

test("Redis driver times out and cancels while a connection attempt is pending", async () => {
  const hangingFactory = () => new Promise(() => {});
  const input = { requestId: "redis-connect-timeout", host: "redis.test", port: 6379, username: "", password: "", database: "0", args: ["PING"], timeoutSec: 5 };
  const timed = await createRedisDriver({ clientFactory: hangingFactory, timeoutMs: 20 }).runCommand(input);
  assert.equal(timed.timedOut, true);
  assert.equal(timed.cancelled, false);

  const driver = createRedisDriver({ clientFactory: hangingFactory });
  const running = driver.runCommand({ ...input, requestId: "redis-connect-cancel" });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(driver.cancelCommand("redis-connect-cancel"), true);
  const cancelled = await running;
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.timedOut, false);
});

test("S3 driver validates explicit configuration and normalises all actions", async () => {
  const config = buildS3ClientConfig({
    accessKeyId: "AKIAEXAMPLE",
    secretAccessKey: "secret",
    bucket: "my-bucket",
    region: "us-east-1",
    endpoint: "https://s3.example.test/base",
    virtualHostedStyle: false,
    sessionToken: "token",
  });
  assert.equal(config.endpoint, "https://s3.example.test/base");
  assert.equal(config.virtualHostedStyle, false);
  assert.equal(config.sessionToken, "token");
  assert.throws(
    () => buildS3ClientConfig({ accessKeyId: "a", secretAccessKey: "s", bucket: "b", endpoint: "https://user:pass@example.test" }),
    /用户信息/
  );

  const calls = [];
  const factory = async () => ({
    async list(params) {
      calls.push(["list", params]);
      return { objects: [{ key: "a.txt", size: 12, lastModified: "2026-01-01T00:00:00.000Z", etag: "etag-1" }], isTruncated: false };
    },
    async stat(key) {
      calls.push(["stat", key]);
      return { size: 12, etag: "etag-1", type: "text/plain", lastModified: "2026-01-01T00:00:00.000Z" };
    },
    async read(key, offset, maxBytes) {
      calls.push(["read", key, offset, maxBytes]);
      return { bytesRead: 3, binary: false, text: "abc", truncated: false };
    },
    async write(key, content, contentType) {
      calls.push(["write", key, content, contentType]);
      return { bytesWritten: Buffer.byteLength(content) };
    },
    async delete(key) {
      calls.push(["delete", key]);
      return { deleted: true };
    },
    async presign(key, method, expiresIn) {
      calls.push(["presign", key, method, expiresIn]);
      return { url: "https://signed.example.test/a.txt?sig=secret" };
    },
    async close() {
      calls.push(["close"]);
    },
  });
  const driver = createS3Driver({ clientFactory: factory });
  const base = {
    requestId: "s3-1",
    endpoint: "https://s3.example.test",
    region: "us-east-1",
    bucket: "bucket",
    accessKeyId: "AK",
    secretAccessKey: "super-secret-key",
    sessionToken: "",
    virtualHostedStyle: false,
    timeoutSec: 5,
  };
  const list = await driver.runAction({ ...base, action: "list", maxKeys: 10, prefix: "pre/" });
  assert.equal(list.error, "");
  assert.equal(list.result.objects[0].key, "a.txt");
  const read = await driver.runAction({ ...base, requestId: "s3-2", action: "read", key: "a.txt", offset: 2, maxBytes: 4 });
  assert.equal(read.result.text, "abc");
  assert.equal(read.result.key, "a.txt");
  assert.equal(read.result.offset, 2);
  const write = await driver.runAction({ ...base, requestId: "s3-3", action: "write", key: "a.txt", content: "hello 中文", contentType: "text/plain" });
  assert.equal(write.result.bytesWritten, Buffer.byteLength("hello 中文"));
  assert.equal(write.result.contentType, "text/plain");
  const stat = await driver.runAction({ ...base, requestId: "s3-4", action: "stat", key: "a.txt" });
  assert.equal(stat.result.key, "a.txt");
  assert.equal(stat.result.size, 12);
  const del = await driver.runAction({ ...base, requestId: "s3-5", action: "delete", key: "a.txt" });
  assert.equal(del.result.deleted, true);
  const signed = await driver.runAction({ ...base, requestId: "s3-6", action: "presign", key: "a.txt", method: "HEAD", expiresIn: 120 });
  assert.equal(signed.result.method, "HEAD");
  assert.match(signed.result.url, /signed\.example/);
  assert.ok(calls.some((call) => call[0] === "close"));

  const bad = await driver.runAction({ ...base, requestId: "s3-7", action: "presign", key: "a", method: "PUT" });
  assert.match(bad.error, /GET 或 HEAD/);
  const secretFail = createS3Driver({
    clientFactory: async () => ({
      async stat() {
        throw new Error(`denied for super-secret-key and ${encodeURIComponent("super-secret-key")}`);
      },
      async close() {},
    }),
  });
  const failed = await secretFail.runAction({ ...base, action: "stat", key: "a" });
  assert.equal(failed.error.includes("super-secret-key"), false);
  assert.match(failed.error, /REDACTED/);
});

test("S3 driver times out and cancels pending actions", async () => {
  const make = (timeoutMs) =>
    createS3Driver({
      clientFactory: async () => ({
        stat: () => new Promise(() => {}),
        async close() {},
      }),
      ...(timeoutMs ? { timeoutMs } : {}),
    });
  const input = {
    requestId: "s3-timeout",
    action: "stat",
    bucket: "b",
    region: "us-east-1",
    accessKeyId: "AK",
    secretAccessKey: "SK",
    timeoutSec: 5,
    key: "a",
  };
  const timed = await make(15).runAction(input);
  assert.equal(timed.timedOut, true);
  const driver = make();
  const running = driver.runAction({ ...input, requestId: "s3-cancel" });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(driver.cancelAction("s3-cancel"), true);
  const cancelled = await running;
  assert.equal(cancelled.cancelled, true);
});

test("S3 default AWS SDK adapter signs a presigned URL offline", async () => {
  const driver = createS3Driver();
  const result = await driver.runAction({
    requestId: "s3-default-presign",
    action: "presign",
    endpoint: "",
    region: "us-east-1",
    bucket: "example-bucket",
    accessKeyId: "AKIAEXAMPLE",
    secretAccessKey: "example-secret",
    sessionToken: "",
    virtualHostedStyle: false,
    timeoutSec: 5,
    key: "folder/a b.txt",
    method: "GET",
    expiresIn: 120,
  });
  assert.equal(result.error, "");
  assert.equal(result.timedOut, false);
  assert.match(result.result.url, /example-bucket/);
  assert.match(result.result.url, /X-Amz-Signature=/);
  assert.equal(result.result.expiresIn, 120);
});

test("SSH host key verification accepts new hosts, matches existing keys and rejects mismatches", () => {
  const key = Buffer.concat([Buffer.from([0, 0, 0, 7]), Buffer.from("ssh-rsa"), Buffer.from([0, 0, 0, 1, 7])]);
  const first = verifyHostKey("", "example.test", 2222, key);
  assert.equal(first.ok, true);
  assert.match(first.newLine, /^\[example\.test\]:2222 ssh-rsa /);
  const known = first.newLine + "\n";
  assert.deepEqual(verifyHostKey(known, "example.test", 2222, key), { ok: true });
  const other = Buffer.concat([Buffer.from([0, 0, 0, 7]), Buffer.from("ssh-rsa"), Buffer.from([0, 0, 0, 1, 8])]);
  const mismatch = verifyHostKey(known, "example.test", 2222, other);
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.error, /mismatch/);
});
