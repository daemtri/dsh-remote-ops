// Small durable state store for non-sensitive Remote Ops metadata. Secrets are
// deliberately kept out of this file: they live in DSH credential records.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_SETTINGS = Object.freeze({
  approvalMode: "plugin",
  approvalApprover: "human",
  approvalScope: "writes",
  approvalModel: null,
  saveOutputSummary: true,
  approvalTimeoutSec: 60,
});

function defaultState() {
  return {
    version: 1,
    connections: [],
    settings: { ...DEFAULT_SETTINGS },
    audit: [],
  };
}

function normalizeSettings(raw) {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const mode = value.approvalMode === "system" ? "system" : "plugin";
  const approver = value.approvalApprover === "auto" ? "auto" : "human";
  const scope = value.approvalScope === "all" ? "all" : "writes";
  const timeout = Number(value.approvalTimeoutSec);
  const model = value.approvalModel && typeof value.approvalModel === "object"
    ? {
        providerId: String(value.approvalModel.providerId ?? "").trim().slice(0, 256),
        modelId: String(value.approvalModel.modelId ?? "").trim().slice(0, 256),
      }
    : null;
  return {
    approvalMode: mode,
    approvalApprover: approver,
    approvalScope: scope,
    approvalModel: model && model.providerId && model.modelId ? model : null,
    saveOutputSummary: value.saveOutputSummary !== false,
    approvalTimeoutSec: Number.isInteger(timeout) ? Math.min(900, Math.max(10, timeout)) : DEFAULT_SETTINGS.approvalTimeoutSec,
  };
}

function normalizeState(raw) {
  const base = defaultState();
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const connections = Array.isArray(value.connections)
    ? value.connections.filter((item) => item && typeof item === "object" && typeof item.id === "string")
    : [];
  const audit = Array.isArray(value.audit) ? value.audit.slice(-500) : [];
  return {
    version: 1,
    connections,
    settings: normalizeSettings(value.settings),
    audit,
  };
}

function resolveDataDir(explicit) {
  if (explicit) return path.resolve(String(explicit));
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim()
    ? process.env.DSH_HOME.trim()
    : path.join(os.homedir(), ".dsh");
  return path.join(home, "remote-ops");
}

export function createStateStore(options = {}) {
  const dataDir = resolveDataDir(options.dataDir);
  fs.mkdirSync(dataDir, { recursive: true });
  const statePath = path.join(dataDir, "state.json");
  const knownHostsPath = path.join(dataDir, "known_hosts");
  let state = defaultState();

  try {
    if (fs.existsSync(statePath)) {
      const parsed = JSON.parse(fs.readFileSync(statePath, "utf8"));
      state = normalizeState(parsed);
    }
  } catch {
    // Keep running with empty metadata. Move the unreadable file aside rather
    // than overwriting it, because it may contain an audit history the user
    // wants to inspect.
    try {
      fs.renameSync(statePath, `${statePath}.corrupt-${Date.now()}`);
    } catch {
      // ignore
    }
    state = defaultState();
  }

  function persist() {
    const tempPath = `${statePath}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    const body = JSON.stringify(state, null, 2);
    fs.writeFileSync(tempPath, body, { encoding: "utf8", mode: 0o600 });
    try {
      fs.renameSync(tempPath, statePath);
    } catch (error) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
      throw error;
    }
  }

  function getState() {
    return state;
  }

  function getSettings() {
    return state.settings;
  }

  function setSettings(patch) {
    const value = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {};
    const next = { ...state.settings };
    if (Object.prototype.hasOwnProperty.call(value, "approvalMode")) {
      next.approvalMode = value.approvalMode === "system" ? "system" : "plugin";
    }
    if (Object.prototype.hasOwnProperty.call(value, "approvalApprover")) {
      next.approvalApprover = value.approvalApprover === "auto" ? "auto" : "human";
    }
    if (Object.prototype.hasOwnProperty.call(value, "approvalScope")) {
      next.approvalScope = value.approvalScope === "all" ? "all" : "writes";
    }
    if (Object.prototype.hasOwnProperty.call(value, "saveOutputSummary")) {
      next.saveOutputSummary = value.saveOutputSummary === true;
    }
    if (Object.prototype.hasOwnProperty.call(value, "approvalTimeoutSec")) {
      const timeout = Number(value.approvalTimeoutSec);
      next.approvalTimeoutSec = Number.isFinite(timeout) ? Math.min(900, Math.max(10, Math.trunc(timeout))) : 60;
    }
    if (Object.prototype.hasOwnProperty.call(value, "approvalModel")) {
      const model = value.approvalModel && typeof value.approvalModel === "object"
        ? {
            providerId: String(value.approvalModel.providerId ?? "").trim().slice(0, 256),
            modelId: String(value.approvalModel.modelId ?? "").trim().slice(0, 256),
          }
        : null;
      next.approvalModel = model && model.providerId && model.modelId ? model : null;
    }
    state = { ...state, settings: normalizeSettings(next) };
    persist();
    return state.settings;
  }

  function setConnections(connections) {
    state = { ...state, connections: Array.isArray(connections) ? connections : [] };
    persist();
  }

  function setAudit(audit) {
    state = { ...state, audit: Array.isArray(audit) ? audit.slice(-500) : [] };
    persist();
  }

  function getKnownHosts() {
    try {
      return fs.readFileSync(knownHostsPath, "utf8");
    } catch {
      return "";
    }
  }

  function addKnownHost(line) {
    const text = String(line ?? "").trim();
    if (!text || /[\r\n]/.test(text)) return false;
    const current = getKnownHosts();
    if (current.split(/\r?\n/).some((existing) => existing.trim() === text)) return false;
    const prefix = current && !current.endsWith("\n") ? `${current}\n` : current;
    fs.writeFileSync(knownHostsPath, prefix + text + "\n", { encoding: "utf8", mode: 0o600 });
    return true;
  }

  return {
    dataDir,
    statePath,
    knownHostsPath,
    getState,
    getSettings,
    setSettings,
    setConnections,
    setAudit,
    persist,
    getKnownHosts,
    addKnownHost,
  };
}

export { DEFAULT_SETTINGS };
