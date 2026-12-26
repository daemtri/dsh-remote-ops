import test, { mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createFakeCredentials,
  createFakeDrivers,
  createFakeLlm,
  tempDir,
  sshConnectionInput,
} from "../test-support/fakes.mjs";
import { createRemoteOpsService } from "../lib/host/service.js";

function makeHarness(extra = {}) {
  const dataDir = tempDir();
  const credentials = createFakeCredentials();
  const drivers = createFakeDrivers();
  const llm = extra.llm;
  const ctx = {
    credentials,
    ...(extra.approval ? { approval: extra.approval } : {}),
    ...(extra.permissionPresets ? { permissionPresets: extra.permissionPresets } : {}),
    ...(llm ? { llm, agentDefaultModel: { currentSelection: () => ({ provider: "test-provider", model: "test-model" }) } } : {}),
  };
  const service = createRemoteOpsService({
    ctx,
    credentials,
    dataDir,
    sshDriver: drivers.ssh,
    dbDriver: drivers.db,
    redisDriver: drivers.redis,
    s3Driver: drivers.s3,
    ...extra.serviceOptions,
  });
  return { service, dataDir, credentials, drivers, ctx };
}

function createFakeApproval(outcome = "allowed-once") {
  const calls = [];
  return {
    calls,
    request(request) {
      calls.push(request);
      return Promise.resolve(typeof outcome === "function" ? outcome(request, calls.length) : outcome);
    },
  };
}

function approvalContext(overrides = {}) {
  return { agent: { id: "session-test" }, callId: "call-test-1", ...overrides };
}

function createFakePermissionPresets(value = "default") {
  const calls = [];
  return {
    calls,
    current(session) {
      calls.push(session);
      return typeof value === "function" ? value(session) : value;
    },
  };
}

async function waitFor(predicate, timeoutMs = 1000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("waitFor timed out");
}

test("connection metadata and secrets are stored separately", async () => {
  const { service, dataDir, credentials } = makeHarness();
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  assert.equal(saved.ok, true, saved.error);
  assert.equal(saved.connection.kind, "ssh");
  assert.equal(saved.connection.readOnly, false);
  assert.deepEqual(saved.connection.tags, ["prod", "linux"]);
  assert.equal(saved.connection.sshKey, undefined);
  assert.equal(saved.connection.sshPassphrase, undefined);
  assert.equal(saved.connection.sshKeyChunks, 1);

  const key = service.credentialKey(saved.connection.id);
  const record = credentials.records.get(key);
  assert.equal(record.kind, "grant");
  assert.ok(record.payload.sshKey.includes("OPENSSH PRIVATE KEY"));
  assert.equal(record.payload.sshPassphrase, "key-passphrase");

  const stateText = fs.readFileSync(path.join(dataDir, "state.json"), "utf8");
  assert.ok(!stateText.includes("OPENSSH PRIVATE KEY"));
  assert.ok(!stateText.includes("key-passphrase"));
  const snapshot = await service.buildSnapshot();
  assert.equal(snapshot.connections[0].hasSecrets, true);
  assert.ok(!JSON.stringify(snapshot).includes("key-passphrase"));

  // Editing with a blank secret keeps the existing one.
  const edited = await service.saveConnection({
    connection: {
      ...saved.connection,
      id: saved.connection.id,
      name: "prod-ssh-renamed",
      sshKey: "",
      sshPassphrase: "",
    },
  });
  assert.equal(edited.ok, true, edited.error);
  assert.equal(credentials.records.get(key).payload.sshPassphrase, "key-passphrase");
  assert.equal((await service.buildSnapshot()).connections[0].name, "prod-ssh-renamed");

  const deleted = await service.deleteConnection({ id: saved.connection.id });
  assert.equal(deleted.ok, true);
  assert.equal(credentials.records.has(key), false);
  assert.equal((await service.buildSnapshot()).connections.length, 0);
  service.dispose();
});

test("connection validation rejects duplicates and invalid edit kinds", async () => {
  const { service } = makeHarness();
  const first = await service.saveConnection({ connection: sshConnectionInput });
  assert.equal(first.ok, true);
  const duplicate = await service.saveConnection({ connection: { ...sshConnectionInput, name: " PROD-SSH " } });
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.error, /同名/);
  const changed = await service.saveConnection({
    connection: { ...first.connection, kind: "s3", sshKey: "" },
  });
  assert.equal(changed.ok, false);
  assert.match(changed.error, /类型不可修改/);
  const missing = await service.saveConnection({ connection: { ...sshConnectionInput, name: "new", id: "does-not-exist" } });
  assert.equal(missing.ok, false);
  service.dispose();
});

test("read-only SSH connections reject writes but allow classified reads", async () => {
  const { service, drivers } = makeHarness();
  const saved = await service.saveConnection({
    connection: { ...sshConnectionInput, readOnly: true, name: "readonly-box", auth: "password", sshPassword: "pw" },
  });
  assert.equal(saved.ok, true, saved.error);
  const id = saved.connection.id;
  const write = await service.executeAction("ssh_exec", { connectionId: id, command: "rm -rf /tmp/remote-ops-test" });
  assert.equal(write.ok, false);
  assert.equal(write.status, "denied");
  assert.match(write.text, /只读|read-only/i);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);

  const read = await service.executeAction("ssh_exec", { connectionId: id, command: "ls -la /tmp" });
  assert.equal(read.ok, true, read.text);
  assert.match(read.text, /ran:ls -la \/tmp/);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
  const snapshot = await service.buildSnapshot();
  assert.equal(snapshot.audit.length, 2);
  assert.equal(snapshot.audit[0].status, "denied");
  assert.equal(snapshot.audit[1].status, "ok");
  service.dispose();
});

test("DSH native approval allows a write once and associates the tool call", async () => {
  const calls = [];
  let resolveApproval;
  const approval = {
    request(request) {
      calls.push(request);
      return new Promise((resolve) => {
        resolveApproval = resolve;
      });
    },
  };
  const { service, drivers } = makeHarness({ approval });
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  assert.equal(saved.ok, true, saved.error);
  const context = approvalContext();
  const pending = service.executeAction("ssh_exec", { connectionId: saved.connection.id, command: "touch /tmp/r" }, context);
  await waitFor(() => calls.length === 1);
  let snapshot = await service.buildSnapshot();
  assert.equal(snapshot.pendingApprovals, undefined);
  assert.equal(typeof service.decideApproval, "undefined");
  assert.equal(snapshot.operations[0].status, "waiting_confirm");
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
  const request = calls[0];
  assert.equal(request.agent, context.agent);
  assert.equal(request.toolName, "ssh_exec");
  assert.equal(request.callId, "call-test-1");
  assert.equal(request.signal instanceof AbortSignal, true);
  assert.equal(request.signal.aborted, false);
  assert.match(request.reason, /touch \/tmp\/r/);
  assert.match(request.displayReason.en, /prod-ssh/);
  assert.match(request.displayReason.zh, /prod-ssh/);
  assert.match(request.displayReason.zh, /touch \/tmp\/r/);
  assert.match(request.displayReason.zh, /命令预览/);
  resolveApproval("allowed-once");
  const result = await pending;
  assert.equal(result.ok, true, result.text);
  assert.equal(result.status, "ok");
  assert.match(result.text, /ran:touch \/tmp\/r/);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
  snapshot = await service.buildSnapshot();
  assert.equal("pendingApprovals" in snapshot, false);
  assert.equal(snapshot.operations[0].status, "ok");
  assert.equal(snapshot.operations[0].approvalSource, "human");
  assert.equal(snapshot.operations[0].approvalDecision, "approve");
  assert.equal(snapshot.audit[0].approvalSource, "human");
  service.dispose();
});

test("host approval rejections, cancellation and unavailable outcomes fail closed", async () => {
  const cases = [
    ["rejected", "denied", "deny"],
    ["cancelled", "cancelled", "cancel"],
    ["unavailable", "denied", "deny"],
  ];
  for (const [outcome, expectedStatus, expectedDecision] of cases) {
    const approval = createFakeApproval(outcome);
    const { service, drivers } = makeHarness({ approval });
    const saved = await service.saveConnection({ connection: sshConnectionInput });
    assert.equal(saved.ok, true, saved.error);
    const result = await service.executeAction(
      "ssh_exec",
      { connectionId: saved.connection.id, command: "touch /tmp/deny" },
      approvalContext()
    );
    assert.equal(result.ok, false);
    assert.equal(result.status, expectedStatus);
    if (outcome === "rejected") assert.match(result.text, /DSH/);
    assert.equal(approval.calls.length, 1);
    assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
    const snapshot = await service.buildSnapshot();
    assert.equal(snapshot.operations[0].approvalSource, "host");
    assert.equal(snapshot.operations[0].approvalDecision, expectedDecision);
    assert.equal(snapshot.audit[0].status, expectedStatus);
    service.dispose();
  }
});

test("host approval fails closed without a service or agent, or when the host throws", async () => {
  {
    const { service, drivers } = makeHarness();
    const saved = await service.saveConnection({ connection: sshConnectionInput });
    const result = await service.executeAction(
      "ssh_exec",
      { connectionId: saved.connection.id, command: "touch /tmp/no-service" },
      approvalContext()
    );
    assert.equal(result.status, "denied");
    assert.match(result.text, /DSH/);
    assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
    service.dispose();
  }
  {
    const approval = createFakeApproval();
    const { service, drivers } = makeHarness({ approval });
    const saved = await service.saveConnection({ connection: sshConnectionInput });
    const result = await service.executeAction("ssh_exec", { connectionId: saved.connection.id, command: "touch /tmp/no-agent" }, { callId: "call-no-agent" });
    assert.equal(result.status, "denied");
    assert.match(result.text, /DSH/);
    assert.equal(approval.calls.length, 0);
    assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
    service.dispose();
  }
  {
    const approval = createFakeApproval(() => {
      throw new Error("host boom");
    });
    const { service, drivers } = makeHarness({ approval });
    const saved = await service.saveConnection({ connection: sshConnectionInput });
    const result = await service.executeAction(
      "ssh_exec",
      { connectionId: saved.connection.id, command: "touch /tmp/host-throws" },
      approvalContext()
    );
    assert.equal(result.status, "denied");
    assert.match(result.text, /host boom/);
    assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
    service.dispose();
  }
});

test("cancelling an operation aborts the native approval request without executing", async () => {
  const calls = [];
  const approval = {
    request(request) {
      calls.push(request);
      return new Promise((resolve) => {
        if (request.signal.aborted) resolve("cancelled");
        else request.signal.addEventListener("abort", () => resolve("cancelled"), { once: true });
      });
    },
  };
  const { service, drivers } = makeHarness({ approval });
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  const pending = service.executeAction(
    "ssh_exec",
    { connectionId: saved.connection.id, command: "touch /tmp/cancel" },
    approvalContext()
  );
  await waitFor(() => calls.length === 1);
  let snapshot = await service.buildSnapshot();
  assert.equal(snapshot.operations[0].status, "waiting_confirm");
  assert.equal(service.cancelOperation({ id: snapshot.operations[0].id }).ok, true);
  const result = await pending;
  assert.equal(result.status, "cancelled");
  assert.equal(calls[0].signal.aborted, true);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
  snapshot = await service.buildSnapshot();
  assert.equal(snapshot.operations[0].approvalSource, "host");
  assert.equal(snapshot.operations[0].approvalDecision, "cancel");
  assert.equal(snapshot.audit[0].status, "cancelled");
  service.dispose();
});

test("plugin timeout aborts the native approval request and records timeout", async () => {
  const calls = [];
  const approval = {
    request(request) {
      calls.push(request);
      return new Promise((resolve) => {
        request.signal.addEventListener("abort", () => resolve("cancelled"), { once: true });
      });
    },
  };
  const { service, drivers } = makeHarness({ approval });
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const pending = service.executeAction(
      "ssh_exec",
      { connectionId: saved.connection.id, command: "touch /tmp/timeout" },
      approvalContext()
    );
    assert.equal(calls.length, 1);
    mock.timers.tick(60_000);
    const result = await pending;
    assert.equal(result.ok, false);
    assert.equal(result.status, "timeout");
    assert.equal(calls[0].signal.aborted, true);
    assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
    const snapshot = await service.buildSnapshot();
    assert.equal(snapshot.operations[0].approvalDecision, "cancel");
    assert.equal(snapshot.audit[0].status, "timeout");
  } finally {
    mock.timers.reset();
    service.dispose();
  }
});

test("auto approval can approve via the default DSH model and records the reviewer", async () => {
  const llm = createFakeLlm(['{"decision":"approve","reason":"low risk"}']);
  const { service, drivers } = makeHarness({ llm });
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  const updated = service.updateSettings({ approvalApprover: "auto" });
  assert.equal(updated.ok, true);
  const result = await service.executeAction("ssh_exec", { connectionId: saved.connection.id, command: "touch /tmp/auto" });
  assert.equal(result.ok, true, result.text);
  assert.equal(llm.calls.length, 1);
  assert.equal(llm.calls[0].provider, "test-provider");
  assert.equal(llm.calls[0].model, "test-model");
  const snapshot = await service.buildSnapshot();
  assert.equal(snapshot.operations[0].autoReviewDecision, "approve");
  assert.equal(snapshot.operations[0].approvalSource, "ai");
  assert.equal(snapshot.audit[0].approvalDecision, "approve");
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
  service.dispose();
});

test("auto review escalates confirm and unavailable results to DSH native approval", async () => {
  for (const decisionText of ['{"decision":"confirm","reason":"destructive"}', "not-json"]) {
    const llm = createFakeLlm([decisionText]);
    const approval = createFakeApproval();
    const { service, drivers } = makeHarness({ llm, approval });
    const saved = await service.saveConnection({ connection: sshConnectionInput });
    service.updateSettings({ approvalApprover: "auto" });
    const result = await service.executeAction(
      "ssh_exec",
      { connectionId: saved.connection.id, command: "touch /tmp/escalate" },
      approvalContext()
    );
    assert.equal(result.ok, true, result.text);
    assert.equal(approval.calls.length, 1);
    const request = approval.calls[0];
    assert.match(request.displayReason.zh, decisionText === "not-json" ? /不可用|unavailable/i : /destructive|人工确认/);
    assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
    const snapshot = await service.buildSnapshot();
    assert.equal(snapshot.operations[0].autoReviewDecision, decisionText === "not-json" ? "unavailable" : "confirm");
    assert.equal(snapshot.operations[0].approvalSource, "human");
    assert.equal(snapshot.operations[0].approvalDecision, "approve");
    service.dispose();
  }
});

test("Auto permission preset delegates writes to native Auto review without plugin review or approval", async () => {
  const llm = createFakeLlm([]);
  const approval = createFakeApproval();
  const permissionPresets = createFakePermissionPresets("auto");
  const { service, drivers } = makeHarness({ llm, approval, permissionPresets });
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  const session = { id: "session-auto" };
  const context = approvalContext({ agent: { id: "agent-auto", session } });
  service.updateSettings({ approvalApprover: "auto", approvalScope: "all" });
  const result = await service.executeAction(
    "ssh_exec",
    { connectionId: saved.connection.id, command: "touch /tmp/native-auto" },
    context
  );
  assert.equal(result.ok, true, result.text);
  assert.equal(result.status, "ok");
  assert.equal(llm.calls.length, 0);
  assert.equal(approval.calls.length, 0);
  assert.equal(permissionPresets.calls.length, 1);
  assert.equal(permissionPresets.calls[0], session);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
  const snapshot = await service.buildSnapshot();
  assert.equal(snapshot.operations[0].approvalSource, "dsh-auto");
  assert.equal(snapshot.operations[0].approvalDecision, "approve");
  assert.equal(snapshot.operations[0].approvalApprover, "dsh-auto");
  assert.equal(snapshot.operations[0].approvalReason, "Authorized by DSH native Auto review before tool execution.");
  assert.equal(snapshot.operations[0].autoReviewDecision, "");
  assert.equal(snapshot.audit[0].approvalSource, "dsh-auto");
  assert.equal(snapshot.audit[0].approvalApprover, "dsh-auto");
  service.dispose();
});

test("Auto permission preset also skips plugin human confirmation", async () => {
  const llm = createFakeLlm([]);
  const approval = createFakeApproval();
  const permissionPresets = createFakePermissionPresets("auto");
  const { service, drivers } = makeHarness({ llm, approval, permissionPresets });
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  service.updateSettings({ approvalApprover: "human", approvalScope: "writes" });
  const result = await service.executeAction(
    "ssh_exec",
    { connectionId: saved.connection.id, command: "touch /tmp/native-auto-human" },
    approvalContext({ agent: { id: "agent-auto-human", session: { id: "session-auto-human" } } })
  );
  assert.equal(result.ok, true, result.text);
  assert.equal(llm.calls.length, 0);
  assert.equal(approval.calls.length, 0);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
  const snapshot = await service.buildSnapshot();
  assert.equal(snapshot.operations[0].approvalSource, "dsh-auto");
  assert.equal(snapshot.operations[0].approvalDecision, "approve");
  service.dispose();
});

test("non-Auto presets and failed preset lookups keep plugin approval behavior", async () => {
  const llm = createFakeLlm(['{"decision":"approve","reason":"low risk"}']);
  const approval = createFakeApproval();
  const permissionPresets = createFakePermissionPresets("default");
  const { service, drivers } = makeHarness({ llm, approval, permissionPresets });
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  service.updateSettings({ approvalApprover: "auto", approvalScope: "all" });
  const result = await service.executeAction(
    "ssh_exec",
    { connectionId: saved.connection.id, command: "touch /tmp/plugin-auto" },
    approvalContext({ agent: { id: "agent-default", session: { id: "session-default" } } })
  );
  assert.equal(result.ok, true, result.text);
  assert.equal(llm.calls.length, 1);
  assert.equal(approval.calls.length, 0);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
  assert.equal((await service.buildSnapshot()).operations[0].approvalSource, "ai");
  service.dispose();

  const failingPresets = createFakePermissionPresets(() => {
    throw new Error("preset lookup failed");
  });
  const fallbackApproval = createFakeApproval("rejected");
  const fallback = makeHarness({ approval: fallbackApproval, permissionPresets: failingPresets });
  const fallbackSaved = await fallback.service.saveConnection({ connection: sshConnectionInput });
  const fallbackResult = await fallback.service.executeAction(
    "ssh_exec",
    { connectionId: fallbackSaved.connection.id, command: "touch /tmp/plugin-fallback" },
    approvalContext({ agent: { id: "agent-custom", session: { id: "session-custom" } } })
  );
  assert.equal(fallbackResult.status, "denied");
  assert.equal(fallbackApproval.calls.length, 1);
  assert.equal(fallback.drivers.calls.filter((call) => call.method === "exec").length, 0);
  assert.equal((await fallback.service.buildSnapshot()).operations[0].approvalSource, "host");
  fallback.service.dispose();
});

test("Auto permission preset does not bypass read-only connection enforcement", async () => {
  const llm = createFakeLlm([]);
  const approval = createFakeApproval();
  const permissionPresets = createFakePermissionPresets("auto");
  const { service, drivers } = makeHarness({ llm, approval, permissionPresets });
  const saved = await service.saveConnection({
    connection: { ...sshConnectionInput, readOnly: true, auth: "password", sshPassword: "pw" },
  });
  assert.equal(saved.ok, true, saved.error);
  service.updateSettings({ approvalApprover: "auto", approvalScope: "all" });
  const result = await service.executeAction(
    "ssh_exec",
    { connectionId: saved.connection.id, command: "rm -f /tmp/blocked-by-readonly" },
    approvalContext({ agent: { id: "agent-readonly", session: { id: "session-readonly" } } })
  );
  assert.equal(result.ok, false);
  assert.equal(result.status, "denied");
  assert.match(result.text, /只读|read-only/i);
  assert.equal(llm.calls.length, 0);
  assert.equal(approval.calls.length, 0);
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
  const snapshot = await service.buildSnapshot();
  assert.equal(snapshot.operations[0].approvalSource, "policy");
  service.dispose();
});

test("database, Redis and S3 operations use saved credentials and an SSH tunnel when configured", async () => {
  const { service, drivers, credentials } = makeHarness();
  const ssh = await service.saveConnection({ connection: sshConnectionInput });
  assert.equal(ssh.ok, true, ssh.error);
  const mysql = await service.saveConnection({
    connection: {
      name: "app-db",
      kind: "mysql",
      dbHost: "db.internal",
      dbPort: 3306,
      dbName: "app",
      dbUser: "appuser",
      dbPassword: "db-secret",
      sshTunnel: ssh.connection.id,
    },
  });
  assert.equal(mysql.ok, true, mysql.error);
  const mysqlId = mysql.connection.id;
  assert.equal(JSON.stringify(mysql.connection).includes("db-secret"), false);

  const db = await service.executeAction("db_query", { connectionId: mysqlId, sql: "SELECT name, count FROM things" });
  assert.equal(db.ok, true, db.text);
  assert.match(db.text, /alpha \| 3/);
  const dbCall = drivers.calls.find((call) => call.driver === "db" && call.method === "runQuery");
  assert.equal(dbCall.input.host, "127.0.0.1");
  assert.equal(dbCall.input.port, 45678);
  assert.equal(dbCall.input.password, "db-secret");
  assert.equal(dbCall.input.kind, "mysql");
  assert.equal(drivers.calls.filter((call) => call.method === "tunnelStart").length, 1);
  assert.equal(drivers.calls.filter((call) => call.method === "tunnelStop").length, 1);

  const schema = await service.executeAction("db_schema", { connectionId: mysqlId });
  assert.equal(schema.ok, true, schema.text);
  assert.ok(drivers.calls.some((call) => call.driver === "db" && /information_schema\.tables/.test(call.input.sql)));

  const redis = await service.saveConnection({
    connection: { name: "cache", kind: "redis", dbHost: "redis.internal", dbPort: 6379, dbName: "2", dbUser: "", dbPassword: "redis-secret" },
  });
  assert.equal(redis.ok, true, redis.error);
  const redisResult = await service.executeAction("redis_command", { connectionId: redis.connection.id, args: ["GET", "key"] });
  assert.equal(redisResult.ok, true, redisResult.text);
  const redisCall = drivers.calls.find((call) => call.driver === "redis" && call.method === "runCommand");
  assert.equal(redisCall.input.password, "redis-secret");
  assert.equal(redisCall.input.database, "2");
  assert.match(redisResult.text, /PONG|\(nil\)/);

  const s3 = await service.saveConnection({
    connection: {
      name: "bucket",
      kind: "s3",
      s3Endpoint: "",
      s3Region: "us-east-1",
      s3Bucket: "example-bucket",
      s3AccessKeyId: "AKIAEXAMPLE",
      s3SecretAccessKey: "s3-super-secret",
      s3VirtualHostedStyle: false,
    },
  });
  assert.equal(s3.ok, true, s3.error);
  assert.ok(credentials.records.get(service.credentialKey(s3.connection.id)).payload.s3SecretAccessKey === "s3-super-secret");
  const listed = await service.executeAction("s3_list", { connectionId: s3.connection.id });
  assert.equal(listed.ok, true, listed.text);
  assert.match(listed.text, /a\.txt \| 1/);
  const s3Call = drivers.calls.find((call) => call.driver === "s3" && call.method === "runAction");
  assert.equal(s3Call.input.secretAccessKey, "s3-super-secret");
  assert.equal(s3Call.input.bucket, "example-bucket");
  service.dispose();
});

test("testConnection probes the selected protocol and returns a safe result", async () => {
  const { service, drivers } = makeHarness();
  const ssh = await service.testConnection({ connection: sshConnectionInput });
  assert.equal(ssh.ok, true, ssh.error);
  const mysql = await service.testConnection({
    connection: { name: "db", kind: "postgres", dbHost: "pg.test", dbPort: 5432, dbName: "postgres", dbUser: "u", dbPassword: "pw" },
  });
  assert.equal(mysql.ok, true, mysql.error);
  assert.match(drivers.calls.find((call) => call.driver === "db").input.sql, /SELECT 1/);
  const redis = await service.testConnection({
    connection: { name: "r", kind: "redis", dbHost: "redis.test", dbPort: 6379, dbName: "0", dbUser: "", dbPassword: "" },
  });
  assert.equal(redis.ok, true, redis.error);
  assert.deepEqual(drivers.calls.find((call) => call.driver === "redis").input.args, ["PING"]);
  const s3 = await service.testConnection({
    connection: {
      name: "s", kind: "s3", s3Region: "us-east-1", s3Bucket: "b", s3AccessKeyId: "AK", s3SecretAccessKey: "SK", s3VirtualHostedStyle: false,
    },
  });
  assert.equal(s3.ok, true, s3.error);
  assert.equal(drivers.calls.find((call) => call.driver === "s3").input.action, "list");
  service.dispose();
});

test("settings, audit clearing and operation clearing behave as expected", async () => {
  const { service } = makeHarness();
  const saved = await service.saveConnection({ connection: sshConnectionInput });
  service.updateSettings({ approvalApprover: "auto", approvalScope: "all", approvalTimeoutSec: 30, saveOutputSummary: false });
  let snapshot = await service.buildSnapshot();
  assert.equal(snapshot.settings.approvalApprover, "auto");
  assert.equal(snapshot.settings.approvalScope, "all");
  assert.equal(snapshot.settings.approvalTimeoutSec, 30);
  assert.equal(snapshot.settings.saveOutputSummary, false);
  service.updateSettings({ approvalApprover: "human", approvalScope: "writes" });
  await service.executeAction("ssh_exec", { connectionId: saved.connection.id, command: "ls" });
  snapshot = await service.buildSnapshot();
  assert.equal(snapshot.audit.length, 1);
  assert.equal(snapshot.audit[0].outputSummary, undefined);
  assert.equal(service.clearOperations().ok, true);
  snapshot = await service.buildSnapshot();
  assert.equal(snapshot.operations.length, 0);
  assert.equal(snapshot.audit.length, 1);
  assert.equal(service.clearAudit().ok, true);
  snapshot = await service.buildSnapshot();
  assert.equal(snapshot.audit.length, 0);
  service.dispose();
});
