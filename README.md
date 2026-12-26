# dsh-remote-ops

**Remote operations for DeepSeek Harness (DSH)**: manage SSH, MySQL, PostgreSQL, Redis and S3 connections in a native DSH panel, and let the agent run controlled remote operations through 13 tools.

This is a DSH port of the OpenCode v2 plugin [`opencode-remote-ops`](https://github.com/daemtri/opencode-remote-ops) 0.7.0. The drivers and host integration use DSH's Node runtime, credential service and slots (see [Differences from the OpenCode version](#differences-from-the-opencode-version)).

## Features

- **Connections**: SSH, MySQL, PostgreSQL, Redis, S3; safe metadata persistence; search and type filter; create/edit/delete; test connection; tags, read-only flag and per-connection approval scope.
- **13 agent tools**: SSH commands and SFTP transfers, SQL queries and schema inspection, single Redis commands, and S3 list/stat/range-read/write/delete/presign.
- **Built-in Node drivers**: `ssh2`, `mysql2`, `pg`, `redis` (node-redis), AWS SDK v3. No external `ssh`, `scp`, `mysql`, `psql`, `redis-cli`, `aws` or `mc` executable is invoked.
- **Credential isolation**: passwords, private keys, passphrases, S3 secret/session tokens live only in DSH `credentials` records (kind `grant`). They never enter connection metadata, the state file, audit, logs, panel snapshots or tool results.
- **Read/write policy**: read-only connections reject writes outright. Classified write commands/SQL/Redis commands, uploads/downloads, and S3 writes/deletes require confirmation according to approval settings. SSH host keys use `accept-new` and persist to the plugin's `known_hosts`.
- **Approvals**: human confirmation uses **DSH's native approval card** (`ctx.approval.request`) and the session's DSH approval policy: `ask` delegates to the native prompt, while `never` rejects without prompting; approval is one-shot. Automatic review uses DSH's current default model and can only return `approve` or `confirm`; missing models, timeouts, errors and invalid JSON escalate to a human. When the current DSH session's permission preset is **Auto**, DSH's native Auto review takes over before the tool runs; Remote Ops skips its own automatic review and human confirmation (read-only connection enforcement still applies first).
- **Operations and audit**: running operations can be cancelled; audit still persists the newest 500 entries with an optional redacted output summary (up to 2000 characters). Audit no longer has its own tab: the end of the operations stream offers **Export audit** (JSON) and confirmed **Clear audit**. Restarting clears the in-memory stream, while persisted audit remains available for export.
- **Native DSH UI**: a **Remote Ops** right-sidebar tab (Operations stream / Connections, with the operations stream shown by default) that stays beside the current conversation, using `--dsw-alias-*` theme tokens. The operations stream uses compact rows for summary, status and time; **clicking a row expands or collapses its command and output**, and the row's context menu offers **Copy command** and **Copy output**. Details, clear-finished, export-audit and clear-audit links sit at the end of each row/list, and the Connections tab comes last. A session-header button and the right sidebar's guide open it. Human authorization is shown by DSH's native approval card in the current conversation; Remote Ops no longer renders its own confirmation card, pending notice or `shell.overlay`.
- **English and Simplified Chinese**: UI follows the DSH locale; bundle metadata is available in `locale/en.json` and `locale/zh.json`.

## Supported connections and tools

| Tool | Access | Description |
|---|---|---|
| `remote_list_connections` | Read-only | List safe saved connection metadata and `connectionId`. |
| `ssh_exec` | Read/write | Run an SSH command. Confident reads run directly; writes follow the approval policy. `timeoutSec` 1..3600, default 60. |
| `ssh_upload` | Write (confirm) | Single-file SFTP upload; always needs confirmation and is rejected on read-only connections; default timeout 300 s. |
| `ssh_download` | Read (writes local, confirm) | Single-file SFTP download; always needs confirmation and is allowed on read-only connections; default timeout 300 s. Relative local paths resolve against the session workspace. |
| `db_query` | Read/write | MySQL / PostgreSQL SQL. Read-only SQL runs directly; write SQL follows the approval policy. `maxRows` 1..200. |
| `db_schema` | Read-only | List tables, or inspect columns of a named table, on MySQL / PostgreSQL. |
| `redis_command` | Read/write | One Redis command, `args` = `[command, ...args]`. Whitelisted read-only commands run directly; others follow the approval policy. Subscription, blocking and transaction commands are rejected. |
| `s3_list` | Read-only | List S3 objects; `prefix`, `maxKeys` 1..200, `startAfter`. |
| `s3_stat` | Read-only | Object size, ETag, Content-Type and last-modified time. |
| `s3_read` | Read-only | Range read (`offset`, `maxBytes` 1..65536). Valid UTF-8 is returned as text; non-UTF-8 returns a hex preview of up to 256 bytes with `binary`. |
| `s3_write` | Write (confirm) | Write a UTF-8 text object (up to 256K characters), optional `contentType`. |
| `s3_delete` | Write (confirm) | Delete one object. |
| `s3_presign` | Read-only | Presign a GET or HEAD URL (default GET, `expiresIn` 60..604800, default 3600). |

Connection fields:

| Type | Main fields | Default port |
|---|---|---|
| SSH | Host, port, username, auth (PEM private key or password), optional key passphrase | 22 |
| MySQL / PostgreSQL | Database host, port, database name, user, password, optional SSH tunnel | 3306 / 5432 |
| Redis | Host, port, database index 0..65535 (default 0), optional username, optional password, optional SSH tunnel | 6379 |
| S3 | Optional endpoint, region (default `us-east-1`), bucket, access key ID, secret access key, optional session token, virtual hosted style | none |

- Names are unique within each type, ignoring surrounding whitespace and case; the same name may be used across types.
- When editing a connection, leaving a secret field blank keeps the stored value.
- With **Read-only connection** enabled, every operation classified as a write is rejected before approval.
- There are no manual connect/disconnect buttons: tools connect on demand. Database/Redis SSH tunnels are opened and closed for a single operation.

## Installation

Requires DSH `^0.3.0-rc.5` (verified on `0.3.0-rc.5`). The bundle declares `engines.dsh`.

### 1. DSH Plugin Manager (recommended)

Open **Settings → Plugins**, choose **Add plugin**, and enter the absolute path of this folder (for example `D:\Workspace\dsh-remote-ops`). Enable the **Remote Ops** row.

### 2. CLI (for profiles managed by the CLI)

```powershell
dsh plugin --profile <profile> install D:\Workspace\dsh-remote-ops
```

The `desktop` profile is managed exclusively by the desktop app; use the Plugin Manager there. After installing or changing the Client half, refresh the Web GUI page. With a local directory install, a Host half update is picked up by re-enabling the row (recomposition).

This workspace has been installed and enabled in the current desktop profile (entryId `include:remote-ops`).

## Usage

1. Click **Remote Ops** in the current session header. The right sidebar opens beside the conversation with **Operations stream** selected by default, followed by **Connections**. You can also expand the right sidebar and choose **Remote Ops** from its guide.
2. Click **New connection**, pick a type and fill the fields. **Test connection** validates the values before saving. Metadata and credentials are stored separately.
3. Ask the agent to call `remote_list_connections` for a `connectionId`, then call the appropriate operation tool.
4. When an operation needs human confirmation, DSH shows its native approval card in the current conversation. This requires the current DSH session approval policy to be `ask`; with `never`, operations requiring approval are rejected outright. Allow once or reject in the native card. If approval is not granted before the plugin timeout, the operation does not run and the outcome is recorded in the operations stream and audit.
5. **Settings** controls:
   - approval approver: human confirmation / automatic review;
   - approval scope: writes only / all operations;
   - confirmation timeout: 10..900 seconds, default 60;
   - whether audit stores a redacted output summary.
   A connection may override its approval scope (follow global / writes only / all operations).

### Classification

- **SSH**: the same conservative classifier as the reference plugin. Clearly read-only commands such as `ls`, `cat`, `grep` and `git status` run directly. `rm`, arbitrary redirections, unknown programs in pipelines, compound shell commands, background jobs and command substitution are treated as writes. Unknown cases always require confirmation.
- **SQL**: only explicit read-only statements (SELECT, SHOW, DESCRIBE, EXPLAIN, WITH ... SELECT, etc.) run directly; everything else is treated as a write. Statements containing writes among multiple statements are writes.
- **Redis**: only whitelisted read-only commands/subcommands run directly. Subscription, blocking and transaction commands (`SUBSCRIBE`, `PSUBSCRIBE`, `MONITOR`, `BLPOP`, `BRPOP`, `MULTI`, `EXEC`, `WATCH`, etc.) are rejected. `CONFIG GET`, `MEMORY USAGE` and similar sensitive commands require confirmation.
- **Files and S3**: uploads, downloads and S3 writes/deletes always need confirmation (downloads are allowed on read-only connections); `s3_presign` is treated as read-only.

> Read/write classification is a confirmation policy, not a sandbox. Read-only connections can still read sensitive data; give remote accounts least privilege. The SSH/SQL classifiers are heuristic and cannot recognise every possible write or safe read.

### Approval and timeouts

- Human confirmation is delegated to DSH via `ctx.approval.request(...)`. The tool call waits for the native approval card, which covers the connection name/kind, operation summary, an automatic-review escalation reason and a redacted command preview of up to 300 characters. DSH owns the card and its session audit.
- The plugin keeps `approvalTimeoutSec`: a timeout aborts the pending DSH approval request via `AbortSignal` and records the operation as timed out; cancelling from the operations stream aborts the same request. `never`, no available approval channel, or a failing host call fails closed and never executes the operation.
- Automatic review sends only operation metadata and the redacted command/summary to DSH's current default model (or the `approvalModel` saved in settings), never credentials. The model may approve low-risk operations; high risk, uncertainty, timeouts, errors and malformed output escalate to a human.
- The plugin decides when human confirmation is needed (read-only connections, approval scope, approver and automatic review); DSH decides whether and how to ask and returns the one-shot outcome. The plugin cannot override DSH's `never` policy. In non-Auto sessions, operations approved directly by the plugin's automatic review do not enter a human ask.
- DSH's Auto permission preset is provided by `@deepseek-ai/dsh-experimental-auto-review` as a `tools/pre-execute` gate, not as an `approval/request` answerer. When the current session preset is `auto`, the plugin skips its own automatic review, human confirmation and timeout; the native Auto review decides whether the outer tool call is allowed or routed to the native approval card, and the plugin audit source is `dsh-auto`. Writes on read-only connections are still rejected first. The plugin's approver settings apply only to non-Auto sessions.

## Security model

- **Metadata and audit**: `$DSH_HOME/remote-ops/state.json` (`DSH_HOME` defaults to `~/.dsh`). It contains only connection metadata, settings and audit, is atomically written, and an unreadable file is moved aside as `state.json.corrupt-*` before starting empty. It holds no credentials.
- **Credentials**: one DSH credential record per connection, `dsh-remote-ops/connection-<id>`, kind `grant`, persisted by DSH's credential provider. **This is not the operating-system keychain used by the OpenCode original.** DSH's default local credential store is an owner-only file; it is not an isolation boundary against processes running as the same user.
- **Least exposure**: the Client only talks to `/api/remote-ops` and receives redacted snapshots; it cannot read credential records. Tools receive only `connectionId`. Each operation reads credentials from DSH's credential service immediately before the driver call and keeps them only in memory.
- **Error/output redaction**: driver errors remove known passwords, private keys/passphrases, S3 secret/session tokens, URL userinfo and S3 signing query parameters. Audit output summaries remove common credential shapes (PEM blocks, bearer tokens, `password=...`, SQL `IDENTIFIED BY`, Redis AUTH, AWS/S3 fields, etc.). Normal tool output is the remote result itself and can contain data the user asked to read; least-privilege accounts remain important.
- **SSH host keys**: first contact uses `accept-new` and persists the key in `$DSH_HOME/remote-ops/known_hosts`; an existing mismatching key is rejected.
- **S3 credential isolation**: the AWS SDK client receives explicit credentials and does not fall back to `S3_*`/`AWS_*` environment variables. Endpoints reject userinfo, query strings and fragments.
- **Cancellation/timeouts**: each driver cancels by `requestId`; DB/Redis/S3 close or abort their client on timeout/cancel and SSH destroys the connection. A low-level S3 HTTP request may still finish server-side after timeout/cancel because a request already sent cannot be withdrawn.
- **Fail-closed approval**: denial, timeout, cancellation, missing model or invalid model output never executes the operation. Writes on read-only connections are rejected outright.

## Differences from the OpenCode version

| Area | OpenCode 0.7.0 | This DSH plugin |
|---|---|---|
| Runtime | Bun built-ins `Bun.SQL`, `Bun.RedisClient`, `Bun.S3Client` | DSH Host Node 24: `mysql2`, `pg`, node-redis, AWS SDK v3, `ssh2` |
| Secret store | OpenCode OS keychain | DSH `ctx.credentials` record (local file by default, not OS keychain) |
| Metadata/audit store | OpenCode Store | `$DSH_HOME/remote-ops/state.json` |
| Host/UI transport | OpenCode local RPC + GUI job polling | Tools run directly in the Host; the panel uses a package-private authenticated route `/api/remote-ops` on DSH `webServer` calling the same Host service |
| UI location | OpenCode right-side panel and dialogs | DSH right-sidebar tab opened from the session header or the rightbar guide; dialogs over the current session; human authorization uses DSH's native approval card |
| Auto-review model | Separate provider/model picker in the panel | DSH current default model; an explicit `approvalModel` can be stored, but the panel has no model picker |
| Locales | 8 catalogs | English + Simplified Chinese, following DSH locale |
| Connection list status | Connected/disconnected | On-demand connection model; no persistent connection state |
| Connection test | Form test button | Implemented: SSH probe, SQL `SELECT 1`, Redis `PING`, S3 `list maxKeys=1` |
| Auto-connect/session | OpenCode window keeps connections/tunnels | Host resolves secrets and SSH tunnels per operation; tunnels are not kept alive between operations |

Not migrated: OpenCode's `Store`/`App`/Psychoscript GUI runtime, its model picker, eight locale catalogs and RPC poll queue. Equivalent DSH-native mechanisms replace them; the OpenCode code is not reused for those parts.

## Known limitations

- **SSH**: does not read `~/.ssh/config`; no ssh-agent, ProxyJump or hardware keys; SFTP handles single files only. Private keys must be PEM text. A saved SSH connection can be used as the local-port tunnel for a database/Redis connection.
- **MySQL / PostgreSQL**: no custom TLS CA or SSL toggle UI. MySQL does not enable `allowPublicKeyRetrieval` (matching the reference, avoiding RSA public-key substitution); direct `caching_sha2_password` without TLS may fail. Only the Node drivers are used, never system clients. PostgreSQL cancel/timeout does its best to destroy the connection; the server may take a little time to finish an already-running statement.
- **Redis**: single commands only; no Sentinel, Cluster, TLS UI, pub/sub consumption, blocking commands or interactive transactions. Redis 7.2+ is required as in the reference. Redis has not been exercised against a live server in this environment. Replies are shown as JSON text; binary GET replies become readable text or a `0x` preview.
- **S3**: no bucket create/delete, cross-bucket operations, multipart uploads, binary writes, copy/move, versioning/ACL/tags/SSE, custom CA or SSH tunnel. `s3_write` is UTF-8 text only (up to 256K characters); `s3_read` reads at most 65536 bytes; `s3_presign` supports GET/HEAD.
- **Approvals**: human confirmation depends on DSH's `approval` service, the current session policy and an available answerer. `never`, no approval channel or timeout leads to a denied/cancelled operation that does not run. The native approval card's presentation is controlled by DSH's approval settings; the plugin timeout only withdraws requests that wait too long. Auto review depends on DSH's `llm` service and default model and is not a guarantee.
- **UI scope**: connection search covers name/host/target/tag text with a type filter; there is no separate tag dropdown. There are no bulk operations; audit export is JSON only.
- **Verification environment**: the profile has no saved remote credentials, so no live operation against an external production SSH/MySQL/PostgreSQL/Redis/S3 service was performed here. Verification includes 37 automated tests, offline AWS SDK presigning, local protocol smoke tests against mock SSH/Redis/S3 endpoints using the real `ssh2`, node-redis and AWS SDK drivers, live DSH tool registration and a `remote_list_connections` call, and live Client slot registration checks. MySQL/PostgreSQL were exercised through injected factories, not a live server. Real driver network behaviour still depends on the target service; test against a non-production environment first.
- **Locales**: English and Simplified Chinese only; other DSH locales fall back to English.

## Development

```powershell
# Node >= 20.11, or DSH's bundled Node 24
npm install
npm test
npm run check
```

The 29 tests cover:

- read/write classification for SSH, SQL and Redis, result formatting and truncation;
- connection validation and sanitisation, physical separation of credentials and metadata;
- read-only connection write rejection;
- human allow/deny/cancel and automatic approval approval/escalation;
- credential and parameter passing through a single-operation SSH tunnel for DB/Redis/S3, redaction, timeout and cancellation;
- DSH entry registration of 13 tools and the `/api/remote-ops` route, HTTP state/connection CRUD without returning credentials;
- the default AWS SDK adapter building a signed presigned URL offline.

### Layout

```text
index.js                      DSH Host entry (inject tools/credentials)
    client.js                     DSH Client module (right-sidebar tab, session-header button)
cordis.patch.yml              DSH bundle patch (inserts id: remote-ops)
lib/
  host/
    service.js                Single business entry: connections, operations, approvals, tests, snapshot
    tools.js                  13 DSH tool definitions and output.render
    http.js                   Authenticated `/api/remote-ops` JSON route
    store.js                  Metadata/settings/audit JSON store and known_hosts
  drivers/
    ssh.js                    Ported ssh2 driver (host keys, exec, SFTP, tunnels)
    db.js                     Unified mysql2/pg driver
    redis.js                  node-redis single-command driver
    s3.js                     AWS SDK v3 S3 adapter
  shared/                     Pure logic reused from the reference (MIT)
locale/{en,zh}.json           Plugin Manager metadata and descriptions
docs/superpowers/specs/       Port design document
icon.svg                      Plugin icon
test/                         Automated tests
```

### Attribution and license

- Original project: [opencode-remote-ops](https://github.com/daemtri/opencode-remote-ops), MIT License, Copyright (c) 2026 duanquanyong.
- This port keeps the MIT license. Reused pure logic and the SSH driver are attributed in [NOTICE](NOTICE); see [LICENSE](LICENSE).
