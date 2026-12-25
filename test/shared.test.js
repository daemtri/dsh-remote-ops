import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { classifyCommand, classifySql, classifyRedisCommand } from "../lib/shared/classify.js";
import { formatDbResult, formatExecResult, formatRedisResult, formatS3Result } from "../lib/shared/parse.js";
import { buildApprovalPrompt, parseApprovalDecision } from "../lib/shared/approval.js";

const require = createRequire(import.meta.url);
const commands = require("../lib/shared/commands.cjs");
const { redactSecrets } = require("../lib/shared/redact.cjs");
const { makeOutputSummary, pushAudit } = require("../lib/shared/audit.cjs");

test("shell classifier keeps confident reads and treats unknown or compound commands as writes", () => {
  assert.equal(classifyCommand("ls -la /var/log").readOnly, true);
  assert.equal(classifyCommand("cat /etc/hosts | grep localhost").readOnly, true);
  assert.equal(classifyCommand("git status").readOnly, true);
  assert.equal(classifyCommand("rm -rf /tmp/x").readOnly, false);
  assert.equal(classifyCommand("echo hi > /tmp/out").readOnly, false);
  assert.equal(classifyCommand("ls; rm -rf /").readOnly, false);
  assert.equal(classifyCommand("cat file >/dev/null 2>&1").readOnly, true);
});

test("SQL and Redis classifiers follow the conservative whitelist", () => {
  assert.equal(classifySql("SELECT * FROM users WHERE id = 1").readOnly, true);
  assert.equal(classifySql("SHOW TABLES").readOnly, true);
  assert.equal(classifySql("DELETE FROM users").readOnly, false);
  assert.equal(classifySql("WITH x AS (SELECT 1) SELECT * FROM x").readOnly, true);
  assert.equal(classifySql("SELECT 1; DROP TABLE users").readOnly, false);

  assert.equal(classifyRedisCommand(["GET", "key"]).readOnly, true);
  assert.equal(classifyRedisCommand(["SET", "key", "value"]).readOnly, false);
  assert.equal(classifyRedisCommand(["CONFIG", "GET", "requirepass"]).readOnly, false);
  const sub = classifyRedisCommand(["SUBSCRIBE", "channel"]);
  assert.equal(sub.rejected, true);
  const block = classifyRedisCommand(["XREAD", "BLOCK", "0", "STREAMS", "s", "$"]);
  assert.equal(block.rejected, true);
  assert.equal(classifyRedisCommand(["MULTI"]).rejected, true);
});

test("result formatters bound output and expose truncation", () => {
  const db = formatDbResult({
    sql: "SELECT * FROM t",
    columns: ["a", "b"],
    rows: [["x", "1"], ["y", "2"], ["z", "3"]],
    maxRows: 2,
    maxChars: 4096,
  });
  assert.match(db.text, /a \| b/);
  assert.match(db.text, /x \| 1/);
  assert.ok(!db.text.includes("z | 3"));
  assert.equal(db.truncated, true);
  assert.match(db.text, /1 more rows truncated/);

  const exec = formatExecResult({ exitCode: 0, stdout: "ok\n", stderr: "", durationMs: 12 });
  assert.match(exec.text, /exitCode: 0/);
  assert.match(exec.text, /stdout:\nok/);

  const redis = formatRedisResult({ args: ["GET", "key"], resultText: '"value"' });
  assert.match(redis.text, /command: GET key/);
  assert.match(redis.text, /result: "value"/);

  const s3 = formatS3Result({ action: "presign", result: { key: "a.txt", method: "GET", url: "https://x?sig=1", expiresIn: 3600 } });
  assert.match(s3.text, /url: https:\/\/x\?sig=1/);
  const list = formatS3Result({ action: "list", result: { objects: [{ key: "a", size: 2, lastModified: "d", etag: "e" }], isTruncated: true } });
  assert.match(list.text, /truncated: true/);
});

test("approval prompt is strict JSON and parse never turns invalid/deny text into approval", () => {
  const prompt = buildApprovalPrompt({
    action: "ssh_exec",
    connectionKind: "ssh",
    connectionName: "prod",
    connectionReadOnly: false,
    readOnly: false,
    write: true,
    locale: "zh-CN",
    summary: "touch x",
    command: "touch x",
  });
  assert.match(prompt, /security reviewer/);
  assert.match(prompt, /Simplified Chinese/);
  assert.deepEqual(parseApprovalDecision('```json\n{"decision":"approve","reason":"low risk"}\n```'), { decision: "approve", reason: "low risk" });
  assert.equal(parseApprovalDecision('{"decision":"deny","reason":"no"}').decision, "confirm");
  assert.equal(parseApprovalDecision("sure, go ahead"), null);
  assert.equal(parseApprovalDecision("not json"), null);
});

test("secret redaction covers common credential shapes and output summaries", () => {
  const text = redactSecrets("Authorization: Bearer abcdef123456 password=hello mysql://u:pw@host/db https://x.test/a?X-Amz-Signature=abc");
  assert.ok(!text.includes("abcdef123456"));
  assert.ok(!text.includes("hello"));
  assert.ok(!text.includes("pw@host"));
  assert.ok(!text.includes("Signature=abc"));
  const summary = makeOutputSummary("password=topsecret\n" + "x".repeat(100), 40);
  assert.ok(!summary.includes("topsecret"));
  assert.ok(summary.length <= 40);
  assert.ok(summary.endsWith("…"));
  let audit = [];
  for (let i = 0; i < 505; i++) audit = pushAudit(audit, { id: i });
  assert.equal(audit.length, 500);
  assert.equal(audit[0].id, 5);
});

test("connection sanitisation and validation gate metadata and credential requirements", () => {
  const dirty = {
    name: " Prod ",
    kind: "ssh",
    host: "10.0.0.1",
    port: 2222,
    username: "deploy",
    auth: "key",
    sshKey: "-----BEGIN OPENSSH PRIVATE KEY-----secret",
    sshPassphrase: "pass",
    sshKeyChunks: 1,
    tags: [" prod ", "Prod", "web"],
    unknown: "drop",
  };
  const safe = commands.sanitizeConnection(dirty);
  assert.equal(safe.sshKey, undefined);
  assert.equal(safe.sshPassphrase, undefined);
  assert.equal(safe.unknown, undefined);
  assert.deepEqual(safe.tags, ["prod", "web"]);
  assert.equal(commands.connectionTarget(safe), "deploy@10.0.0.1:2222");
  const validInput = { ...dirty, tags: ["prod", "web"] };
  assert.equal(commands.validateConnectionInput(validInput).ok, true);
  const missingKey = commands.validateConnectionInput({ ...validInput, sshKey: "" });
  assert.equal(missingKey.ok, false);
  const existing = { ...safe, sshKeyChunks: 1 };
  assert.equal(commands.validateConnectionInput({ ...validInput, sshKey: "" }, existing).ok, true);
  assert.equal(commands.validateConnectionInput({ ...validInput, host: "-oProxyCommand=bad" }).ok, false);
  assert.equal(commands.findDuplicateConnectionName([safe], { ...dirty, name: "prod" }, "").name.trim().toLowerCase(), "prod");

  const s3 = {
    name: "s3",
    kind: "s3",
    s3Region: "us-east-1",
    s3Bucket: "bucket",
    s3AccessKeyId: "AK",
    s3SecretAccessKey: "SK",
    s3VirtualHostedStyle: false,
  };
  assert.equal(commands.validateConnectionInput(s3).ok, true);
  assert.equal(commands.validateConnectionInput({ ...s3, s3Endpoint: "https://user:pw@example.test" }).ok, false);
  assert.equal(commands.approvalPolicy("human", "writes", "inherit", false), "none");
  assert.equal(commands.approvalPolicy("human", "writes", "inherit", true), "human");
  assert.equal(commands.approvalPolicy("auto", "all", "writes", false), "ai");
  assert.equal(commands.effectiveApprovalScope("writes", "all"), "all");
});
