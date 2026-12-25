import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function createFakeCredentials() {
  const records = new Map();
  return {
    records,
    async readRecord(key) {
      return records.get(key);
    },
    async describeRecord(key) {
      const value = records.get(key);
      return { configured: Boolean(value), kind: value && value.kind, writable: true };
    },
    async listRecords() {
      return Array.from(records.keys()).map((key) => ({ key, kind: records.get(key).kind }));
    },
    async modifyRecord(key, mutate) {
      const current = records.get(key);
      const next = await mutate(current);
      if (next === undefined) return current;
      records.set(key, next);
      return next;
    },
    async deleteRecord(key) {
      records.delete(key);
    },
  };
}

export function createFakeDrivers() {
  const calls = [];
  const state = { sshError: "", dbError: "", redisError: "", s3Error: "" };
  const ssh = {
    calls,
    state,
    async probe(input) {
      calls.push({ driver: "ssh", method: "probe", input });
      return { ok: !state.sshError, error: state.sshError, hostKeyLine: "host.test ssh-ed25519 AAAA" };
    },
    async exec(input) {
      calls.push({ driver: "ssh", method: "exec", input });
      if (input.command === "hang") {
        return { error: "", cancelled: false, timedOut: false, exitCode: 0, stdout: "", stderr: "" };
      }
      return { error: state.sshError, exitCode: state.sshError ? null : 0, stdout: `ran:${input.command}`, stderr: "", cancelled: false, timedOut: false };
    },
    async transfer(input) {
      calls.push({ driver: "ssh", method: "transfer", input });
      return { error: state.sshError, hostKeyLine: "host.test ssh-ed25519 AAAA", cancelled: false, timedOut: false };
    },
    async tunnelStart(input) {
      calls.push({ driver: "ssh", method: "tunnelStart", input });
      return { ok: !state.sshError, tunnelId: "tun-test", port: 45678, error: state.sshError, hostKeyLine: "" };
    },
    tunnelStop(id) {
      calls.push({ driver: "ssh", method: "tunnelStop", id });
      return true;
    },
    cancelAction(id) {
      calls.push({ driver: "ssh", method: "cancel", id });
      return true;
    },
    cancelAll() {},
  };
  const db = {
    calls,
    state,
    async runQuery(input) {
      calls.push({ driver: "db", method: "runQuery", input });
      return {
        columns: ["name", "count"],
        rows: [["alpha", "3"]],
        affectedRows: 0,
        error: state.dbError,
        cancelled: false,
        timedOut: false,
        truncated: false,
      };
    },
    cancelQuery(id) {
      calls.push({ driver: "db", method: "cancel", id });
      return true;
    },
    cancelAll() {},
  };
  const redis = {
    calls,
    state,
    async runCommand(input) {
      calls.push({ driver: "redis", method: "runCommand", input });
      return { resultText: '"PONG"', error: state.redisError, cancelled: false, timedOut: false, truncated: false };
    },
    cancelCommand(id) {
      calls.push({ driver: "redis", method: "cancel", id });
      return true;
    },
    cancelAll() {},
  };
  const s3 = {
    calls,
    state,
    async runAction(input) {
      calls.push({ driver: "s3", method: "runAction", input });
      return {
        action: input.action,
        result: input.action === "list" ? { objects: [{ key: "a.txt", size: 1, lastModified: "2026-01-01T00:00:00.000Z", etag: "e" }], isTruncated: false } : { key: input.key, offset: 0, bytesRead: 1, binary: false, text: "x", truncated: false },
        error: state.s3Error,
        cancelled: false,
        timedOut: false,
      };
    },
    cancelAction(id) {
      calls.push({ driver: "s3", method: "cancel", id });
      return true;
    },
    cancelAll() {},
  };
  return { ssh, db, redis, s3, calls, state };
}

export function tempDir(prefix = "dsh-remote-ops-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function createFakeLlm(decisions = []) {
  const calls = [];
  return {
    calls,
    stream(options) {
      calls.push(options);
      const decision = decisions.shift() || '{"decision":"approve","reason":"low risk"}';
      return (async function* () {
        yield { type: "text-delta", index: 0, text: decision };
        yield { type: "finish", reason: { kind: "stop" } };
      })();
    },
  };
}

export const sshConnectionInput = {
  name: "prod-ssh",
  kind: "ssh",
  tags: ["prod", "linux"],
  readOnly: false,
  approvalScope: "inherit",
  host: "prod.example.test",
  port: 2222,
  username: "deploy",
  auth: "key",
  sshKey: "-----BEGIN OPENSSH PRIVATE KEY-----\nfake-base64-body\n-----END OPENSSH PRIVATE KEY-----",
  sshPassphrase: "key-passphrase",
};
