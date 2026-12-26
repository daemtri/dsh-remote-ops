import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { apply } from "../index.js";
import { createRemoteOpsHttpHandler } from "../lib/host/http.js";
import { createRemoteOpsService } from "../lib/host/service.js";
import { createRemoteOpsTools } from "../lib/host/tools.js";
import {
  createFakeCredentials,
  createFakeDrivers,
  tempDir,
  sshConnectionInput,
} from "../test-support/fakes.mjs";

const TOOL_NAMES = [
  "db_query",
  "db_schema",
  "redis_command",
  "remote_list_connections",
  "s3_delete",
  "s3_list",
  "s3_presign",
  "s3_read",
  "s3_stat",
  "s3_write",
  "ssh_download",
  "ssh_exec",
  "ssh_upload",
];

function makeHarness() {
  const dataDir = tempDir();
  const credentials = createFakeCredentials();
  const drivers = createFakeDrivers();
  const service = createRemoteOpsService({
    ctx: { credentials },
    credentials,
    dataDir,
    sshDriver: drivers.ssh,
    dbDriver: drivers.db,
    redisDriver: drivers.redis,
    s3Driver: drivers.s3,
  });
  return { service, dataDir, credentials, drivers };
}

function createReq(body, method = "POST") {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === "string" ? body : JSON.stringify(body))]);
  req.method = method;
  return req;
}

function createRes() {
  return {
    statusCode: 200,
    headers: {},
    body: "",
    writableEnded: false,
    setHeader(key, value) {
      this.headers[key.toLowerCase()] = value;
    },
    end(body) {
      this.body = String(body || "");
      this.writableEnded = true;
    },
  };
}

async function invoke(handler, body, options = {}) {
  const req = createReq(body, options.method);
  const res = createRes();
  await handler(req, res, options.peer === undefined ? { principal: { kind: "owner" } } : options.peer);
  return { status: res.statusCode, headers: res.headers, json: res.body ? JSON.parse(res.body) : null };
}

test("apply registers thirteen tools and the authenticated HTTP route", () => {
  const tools = new Map();
  const routes = [];
  const effects = [];
  const credentials = createFakeCredentials();
  const webServer = {
    register(route) {
      routes.push(route);
      return () => {};
    },
  };
  const ctx = {
    credentials,
    tools: {
      register(tool) {
        tools.set(tool.name, tool);
        return () => {};
      },
    },
    effect(disposer) {
      const result = disposer();
      if (typeof result === "function") effects.push(result);
      return result;
    },
    get(name) {
      if (name === "credentials") return credentials;
      if (name === "webServer") return webServer;
      return undefined;
    },
  };
  apply(ctx, { dataDir: tempDir() });
  assert.deepEqual([...tools.keys()].sort(), TOOL_NAMES.slice().sort());
  assert.equal(routes.length, 1);
  assert.equal(routes[0].kind, "exact");
  assert.equal(routes[0].path, "/api/remote-ops");
  assert.equal(routes[0].auth, "required");
  assert.equal(typeof routes[0].handler, "function");
  for (const tool of tools.values()) {
    assert.equal(typeof tool.execute, "function");
    assert.equal(tool.parameters.additionalProperties, false);
    const rendered = tool.output.render({}, { ok: true, text: "hello", status: "ok" });
    assert.deepEqual(rendered, [{ type: "text", text: "hello" }]);
  }
  for (const dispose of effects.reverse()) {
    try {
      dispose();
    } catch {
      // cleanup is best effort in this registration smoke test
    }
  }
});

test("HTTP state and connection endpoints round-trip without returning secrets", async () => {
  const { service, credentials } = makeHarness();
  const handler = createRemoteOpsHttpHandler(service);
  const empty = await invoke(handler, { action: "state", locale: "zh" });
  assert.equal(empty.status, 200);
  assert.equal(empty.json.ok, true);
  assert.equal(empty.json.state.connections.length, 0);
  assert.equal(empty.json.state.settings.approvalMode, "plugin");
  assert.equal(empty.json.state.settings.approvalApprover, "human");

  const saved = await invoke(handler, { action: "saveConnection", connection: sshConnectionInput });
  assert.equal(saved.json.ok, true, saved.json.error);
  const connectionId = saved.json.id;
  assert.ok(connectionId);
  const savedBody = JSON.stringify(saved.json);
  assert.ok(!savedBody.includes("OPENSSH PRIVATE KEY"));
  assert.ok(!savedBody.includes("key-passphrase"));
  assert.equal(saved.json.state.connections[0].hasSecrets, true);

  const state = await invoke(handler, { action: "state", locale: "zh" });
  assert.equal(state.json.state.connections[0].name, "prod-ssh");
  assert.ok(!JSON.stringify(state.json).includes("OPENSSH PRIVATE KEY"));
  assert.equal(credentials.records.size, 1);

  const tested = await invoke(handler, { action: "testConnection", connection: { id: connectionId, ...saved.json.connection } });
  assert.equal(tested.json.ok, true, tested.json.error);

  const updated = await invoke(handler, { action: "updateSettings", settings: { approvalMode: "system", approvalApprover: "auto", approvalScope: "all" } });
  assert.equal(updated.json.ok, true);
  assert.equal(updated.json.state.settings.approvalMode, "system");
  assert.equal(updated.json.state.settings.approvalApprover, "auto");

  const cleared = await invoke(handler, { action: "clearAudit" });
  assert.equal(cleared.json.ok, true);

  const deleted = await invoke(handler, { action: "deleteConnection", id: connectionId });
  assert.equal(deleted.json.ok, true);
  assert.equal(deleted.json.state.connections.length, 0);
  assert.equal(credentials.records.size, 0);

  const forbidden = await invoke(handler, { action: "state" }, { peer: { principal: { kind: "viewer" } } });
  assert.equal(forbidden.status, 403);
  const wrongMethod = await invoke(handler, undefined, { method: "GET" });
  assert.equal(wrongMethod.status, 405);
  const badJson = await invoke(handler, "{not json");
  assert.equal(badJson.status, 400);
  const unknown = await invoke(handler, { action: "dropDatabase" });
  assert.equal(unknown.status, 400);
  service.dispose();
});

test("tools delegate through the service and enforce read-only policy", async () => {
  const { service, drivers } = makeHarness();
  const ctx = { credentials: service._internals.store ? undefined : undefined };
  const tools = createRemoteOpsTools(ctx, service);
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const saved = await service.saveConnection({
    connection: { ...sshConnectionInput, readOnly: true, auth: "password", sshPassword: "pw" },
  });
  const listed = await byName.get("remote_list_connections").execute({}, { signal: new AbortController().signal });
  assert.equal(listed.ok, true);
  assert.match(listed.text, /prod-ssh/);
  const denied = await byName.get("ssh_exec").execute(
    { connectionId: saved.connection.id, command: "rm /tmp/blocked" },
    { signal: new AbortController().signal }
  );
  assert.equal(denied.ok, false);
  assert.equal(denied.status, "denied");
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 0);
  const invalid = await byName.get("db_query").execute({}, { signal: new AbortController().signal });
  assert.equal(invalid.ok, false);
  assert.match(invalid.text, /connectionId/);
  service.dispose();
});

test("agent tools forward the caller agent and call id to system approval", async () => {
  const credentials = createFakeCredentials();
  const drivers = createFakeDrivers();
  const calls = [];
  const approval = {
    request(request) {
      calls.push(request);
      return Promise.resolve("allowed-once");
    },
  };
  const service = createRemoteOpsService({
    ctx: { credentials, approval },
    credentials,
    dataDir: tempDir(),
    sshDriver: drivers.ssh,
    dbDriver: drivers.db,
    redisDriver: drivers.redis,
    s3Driver: drivers.s3,
  });
  const tools = createRemoteOpsTools({}, service);
  const sshExec = tools.find((tool) => tool.name === "ssh_exec");
  const saved = await service.saveConnection({
    connection: { ...sshConnectionInput, readOnly: false, auth: "password", sshPassword: "pw" },
  });
  assert.equal(saved.ok, true, saved.error);
  const updated = service.updateSettings({ approvalMode: "system", approvalScope: "writes" });
  assert.equal(updated.ok, true);
  const agent = { id: "agent-tool-test" };
  const result = await sshExec.execute(
    { connectionId: saved.connection.id, command: "touch /tmp/tool-system-approval" },
    { agent, callId: "call-tool-1", signal: new AbortController().signal }
  );
  assert.equal(result.ok, true, result.text);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].agent, agent);
  assert.equal(calls[0].callId, "call-tool-1");
  assert.equal(calls[0].toolName, "ssh_exec");
  assert.equal(drivers.calls.filter((call) => call.method === "exec").length, 1);
  service.dispose();
});
