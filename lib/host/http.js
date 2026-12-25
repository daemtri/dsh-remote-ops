// Package-private HTTP bridge for the browser half. The route is registered on
// DSH's existing webserver with the default authenticated admission, so it uses
// the same owner session cookie as the rest of the GUI.

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { redactSecrets } = require("../shared/redact.cjs");

const MAX_BODY_BYTES = 2 * 1024 * 1024;

function send(res, status, value) {
  if (res.writableEnded) return;
  const body = JSON.stringify(value);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("请求体过大"));
        try {
          req.destroy();
        } catch {
          // ignore
        }
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        if (!text.trim()) return resolve({});
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return reject(new Error("请求体必须是 JSON 对象"));
        }
        resolve(parsed);
      } catch {
        reject(new Error("请求体不是合法 JSON"));
      }
    });
    req.on("error", () => reject(new Error("读取请求失败")));
  });
}

function safeError(error) {
  const message = error && error.message ? error.message : String(error);
  return redactSecrets(message).slice(0, 500);
}

export function createRemoteOpsHttpHandler(service) {
  const boundActions = {
    async state(body) {
      service.setUiLocale(body.locale);
      return { ok: true, state: await service.buildSnapshot() };
    },
    async saveConnection(body) {
      return service.saveConnection(body);
    },
    async deleteConnection(body) {
      return service.deleteConnection(body);
    },
    async testConnection(body) {
      return service.testConnection(body);
    },
    async updateSettings(body) {
      return service.updateSettings(body);
    },
    async clearAudit() {
      return service.clearAudit();
    },
    async clearOperations() {
      return service.clearOperations();
    },
    async cancelOperation(body) {
      return service.cancelOperation(body);
    },
    async approve(body) {
      return service.decideApproval(body);
    },
  };

  return async function remoteOpsHttpHandler(req, res, peer) {
    try {
      if (peer && peer.principal && peer.principal.kind && peer.principal.kind !== "owner") {
        return send(res, 403, { ok: false, error: "Remote Ops 仅允许本机所有者访问。" });
      }
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return send(res, 405, { ok: false, error: "仅支持 POST。" });
      }
      const body = await readJson(req);
      service.setUiLocale(body.locale);
      const action = typeof body.action === "string" ? body.action : "";
      if (!action || !Object.prototype.hasOwnProperty.call(boundActions, action)) {
        return send(res, 400, { ok: false, error: `未知操作：${action || "(空)"}` });
      }
      const result = await boundActions[action](body || {});
      const payload = result && typeof result === "object" ? result : { ok: false, error: "操作没有返回结果。" };
      if (action !== "state" && payload.ok === true && !payload.state) {
        try {
          payload.state = await service.buildSnapshot();
        } catch {
          // The action itself succeeded; the next poll will refresh state.
        }
      }
      return send(res, 200, payload);
    } catch (error) {
      return send(res, 400, { ok: false, error: safeError(error) });
    }
  };
}
