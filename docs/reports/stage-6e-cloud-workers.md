---
id: "6E"
title: Production readiness for cloud Workers
status: completed
owner: director
depends_on: ["5E", "6D"]
current_phase: null
---

# Stage 6E · Cloud Worker production readiness

**Completed 20 December 2026.** Build `52b455f31b1b` is installed on schema 11. The [installed check](#installed-release-and-cloud-check) used a disposable board. The live board remains local. The gateway is off pending a dedicated production key and private app.

## Objective and scope

A local reviewer can authorize a Codex Cloud Worker on an existing Coordinator board through a private custom MCP connection. Each release carries the reviewed Worker tools. An operator can tell when ChatGPT needs a refresh and verify it before granting work. Keep the board, reviewer actions and integration on the Mac. Preserve local Codex, OpenCode and the disposable Stage 5 pilot.

## Acceptance criteria

**Original baseline.** Require account authentication, per-attempt approval, bounded access and safe revocation. Verify the selected installation, tunnel readiness, advertised catalog and a new Worker independently. Require a real mixed team on disposable data before a separately authorized production rollout. Demonstrate recovery without duplicate reports or lost board records. A scripted test alone cannot establish native tool discovery or account identity.

**Approved amendment · 20 December 2026.** For one trusted operator, accept explicit private mode instead of account authentication. Require an isolated private connection, current mode-specific tools, a live dedicated tunnel, a local transport check and the same assignment controls. A session label and proof together can be replayed by someone with access to that connection while the grant is valid. Keep OAuth intact, verify it locally and revisit account identity before hosting or sharing. Confirm native private mode first on disposable data. Production rollout still needs a separate decision.

## Decision history

| Date | Decision | Reason and authority |
| --- | --- | --- |
| 2026-12-20 | Add 6E before Stage 7. | The user approved the seven phases and asked this Director to execute them. The decision grants no new chat, credential or production permissions. |
| 2026-12-20 | Keep the pilot separate. Package a private Worker endpoint with a separate catalog. | [5A](../reports/stage-5a.md#verification-and-cleanup) and [5D](../reports/stage-5d.md) identified account authentication and safe recovery as prerequisites for live data. The Director selected an isolated rehearsal first. |
| 2026-12-20 | Build and rehearse locally before selecting an OAuth provider. | User decision. Use a temporary public key set and signed tokens. No real account, external registrations, chats, credential use or deployment. |
| 2026-12-20 | Keep schema 11. Use a process-local grant table and persist approval and revocation events. | Director decision. Restart drops authority and leaves the evidence and current board format intact. A separate release header selects the added artifacts. |
| 2026-12-20 | Reconcile the two cloud role guides in the project checkout. | The user explicitly approved applying both edits after the initial review blocked them. This covers the guides only. |
| 2026-12-20 | Permit private mode for the current personal installation. | User accepted the trade-off and approved one isolated trial with a local reviewer, local Worker and cloud Worker. Refresh the dedicated app, reference Studio’s key file for this run only, restore the marker and stop the test tunnel. No rollout. |
| 2026-12-20 | Install the verified release, keep the live board local and leave cloud off. | The user approved 6E.7 after committing the implementation, with a fresh local reviewer and one cloud Worker on a disposable board. Use Studio’s key file by reference for this check only, restore the marker and stop the client. Defer ongoing use until a dedicated production key and app are chosen. |

## Development checklist

### 6E.1 Registration and refresh

- [x] Check the private connection, discovery, account authentication requirements and supported refresh procedure. Distinguish documented support from previous trials. [Research](#registration-research)

### 6E.2 Existing boards and authorization

- [x] Refuse implicit, incompatible or pilot boards. For OAuth require an authenticated account and a local reviewer grant scoped to the current Worker and attempt. [Local evidence](#local-release-rehearsal)
- [x] Exercise cross-session, cross-attempt, local workspace, expiry, replay, revocation, restart and recovery cases. Keep bearer tokens out of tools and board records. [Local evidence](#local-release-rehearsal)

- [x] Reject direct tool calls, mixed configurations, stale catalog values and cross-Worker use in private mode. Verify concurrent grants, expiry and revocation. [Private checks](#private-mode-verification)

### 6E.3 Release packaging

- [x] Include the Worker adapter and its independent seven-tool catalog in the verified digest. Check missing or modified artifacts, older releases and the Desktop allowlist. [Local evidence](#local-release-rehearsal)

### 6E.4 Tunnel lifecycle

- [x] Provide explicit foreground startup, private configuration, health and shutdown. Check stale releases, failure and cleanup without changing another service. [Local evidence](#local-release-rehearsal)
- [x] Verify the real tunnel in private mode. Live OAuth discovery is deferred under the approved amendment. [Client and launch correction](#private-mode-verification)

### 6E.5 Catalog changes

- [x] Compare complete tool definitions during upgrades, report refresh requirements and reject stale registration. Keep local catalog verification distinct from ChatGPT discovery. [Local evidence](#local-release-rehearsal)
- [x] Refresh the private connection and independently verify the current seven tools and private registration from a fresh cloud chat. [Native discovery](#three-chat-trial)

### 6E.6 Installed mixed team

- [x] Rehearse a local and remote Worker on a disposable board. Verify the assignment boundary, interruption, receipts, review and integrated result. [Local evidence](#local-release-rehearsal)
- [x] With authorization run a real local reviewer, local Codex Worker and cloud Worker through the installed paths. Require independent review, private connection verification, evidence, recovery and cleanup. [Trial and limits](#three-chat-trial)

### 6E.7 Production rollout

- [x] With separate approval, preserve the pin, configuration, board and recovery path. Rehearse on a copy with sends disabled. Account for later writes. [Rehearsal and rollback](#rollout-rehearsal-and-recovery)
- [x] Activate the verified candidate, check board data, inboxes, Desktop build and private catalog, and verify authorized cloud access and revocation. Leave optional services off unless requested. Reconcile setup, design, findings and handoff. [Installed evidence and limits](#installed-release-and-cloud-check)

## Evidence

### Registration research

**20 December 2026.** Stage 6D installed build `b5c1b8a83d25` uses schema 11. Its [release](../../src/release.ts) originally covered Desktop, CLI, views, tools and the OpenCode runner. The [Stage 5E test](../reports/stage-5e.md) used the working copy adapter and restored the private app to one marker. The tool inventory in this chat still shows only that marker. No remote connection or live board was opened for this inventory.

- [OpenAI Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) supports outbound forwarding to local stdio or HTTP. The tunnel key authenticates the runtime. Local `tunnel-client` 0.0.23 help and the built-in stdio sample show that stdio skips HTTP OAuth discovery. The HTTP mode can forward resource metadata. The authorization server must be reachable for sign-in.
- [OpenAI authentication](https://developers.openai.com/plugins/build/auth) and [MCP authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) require resource-specific tokens. Use protected resource metadata, an operator-selected issuer and account, a Worker scope and validation on every protected call. Keep the reviewer challenge and short-lived proof as a separate assignment check. Session metadata only routes the call.
- [OpenAI's custom MCP refresh procedure](https://developers.openai.com/plugins/deploy/connect-chatgpt) calls for refreshing the connection after deployment, checking the advertised metadata and retesting in a new conversation. No supported programmatic refresh for this private registration was identified in the documented workflow or available management tools. [MCP tool change notifications](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) do not establish that the host updated a cached registration. Automate local comparison and stale rejection. Leave the account refresh explicit.

The open questions are the real issuer and account configuration, native token forwarding, remote catalog visibility and mixed-team behavior after an upgrade. Keep synthetic keys, boards and scripted results separate from that evidence.

### Local release rehearsal

**20 December 2026 · Local checks passed.** Development baseline `d120baf`, candidate `d02da8841076`, schema 11. Node 26.7.0 and pnpm 11.25.0. The [verified 6D release](../reports/stage-6d-opencode-release.md#production-upgrade-and-native-connection) remains selected. There was no production migration or activation.

**Board and packaging.** `pnpm check` passed lint, formatting, types, build and 118 tests. The [new checks](../../test/cloud-release.test.mjs) cover existing-board requirements, expiry and revocation, the first approval and subsequent grants, competing connections, interrupted work and assignment replacement, local attempt isolation, stale data and artifact integrity. They exercise a six-file predecessor fixture alongside the existing legacy release tests. The [pilot tests](../../test/cloud.test.mjs) still cover seven actions, concurrent assignments and the report versus recovery race. A temporary Skybridge preview with an in-memory board matched the 35 Desktop tool names. The preview was stopped.

**Mixed paths.** The [installed rehearsal](../../scripts/cloud-installed.mjs) used a temporary Git repository, ordinary SQLite board, private installation and random identities. A scripted reviewer and local Worker called the packaged Desktop server via stdio. The reviewer confirmed all three build IDs and the 35-tool allowlist. The simulated remote Worker called all seven tools over HTTP. The result of `tools/list` matched the separate packaged catalog including OAuth metadata. Missing or stale registration IDs failed. The gateway rejected missing, malformed, expired, wrongly signed and misdirected tokens, the wrong account, scope or token type, the wrong session and an invalid upload base.

The Worker reported a blocker. Revocation denied progress. A fresh grant allowed progress. A restart invalidated that proof and a new approval allowed the current attempt to continue. The reviewer integrated two disjoint files, checked their sum of 42 and accepted both reports. The applied bytes passed the same check. Replaying the remote completion returned the first receipt. A separate failure report was retained. Integrity and foreign keys passed. No bearer or proof appeared in the board, WAL or captured gateway logs.

**Interventions.** The first isolated start needed permission for local sockets. A later run hit a connection reset. The control client now consumes rejection responses and closes one-shot connections. The cause of the reset was not proven. An early test expected acknowledged reports to stay in the inbox. The corrected rehearsal checks the two pending messages before review, their removal afterward and two persisted acceptances. The repeat passed with normal HTTP connection reuse.

**Tunnel boundary.** A fake client in a temporary home checked the launch arguments, minimal environment and loopback health probes. Duplicate startup was refused. Client loss and a changed pin shut down the gateway. The rehearsal closed the clients and removed its temporary installation, repository, workspaces and board. The signing key was synthetic and no real tunnel was used. The result does not verify a provider login, remote catalog refresh, forwarding of headers or session metadata through OpenAI, independent agent behavior or the production board.

**Role guides · 20 December 2026.** Automatic approval review initially blocked two skill edits over possible concurrent changes. After explicit user approval, the Director verified both files still matched the common baseline and applied the reconciled instructions in the project checkout. The [Orchestrator](../../.agents/skills/coordinator-orchestrate/SKILL.md#deliver-and-verify-worker-reasoning) checks the challenge and inspects uncertain receipts. The [cloud Worker](../../.agents/skills/coordinator-worker/SKILL.md#cloud-assignments) uses the [seven allowed tools](../../scripts/cloud-tools.json) and leaves inbox and inspection calls to Desktop. Both guides passed skill validation. Independent use in an authenticated cloud chat remains unverified.

**Earlier 6E.4 pause, superseded by the private-mode amendment.** The user reserved the identity decision until after this rehearsal. Selecting a provider, audience and scope remains necessary for live OAuth. The private trial below proceeded under the amended criteria.

### Private mode verification

**20 December 2026 · Candidate `52b455f31b1b`, schema 11.** Both modes use the same grant implementation and seven tool names. They have separate catalog IDs and security metadata. The private configuration requires a dedicated tunnel, rejects account settings and uses a Unix socket inside an owner-only directory. The foreground client receives a per-run transport secret. A private connection provides no account identity. See the [design and trust boundary](../architectur.md#installed-cloud-gateway).

**Local checks.** `pnpm check` passed with 120 tests. The [grant tests](../../test/cloud-release.test.mjs) covered expiry and concurrent sessions attempting to exchange proofs and assignments. The [installed rehearsal](../../scripts/cloud-installed.mjs) passed both modes, including all seven private calls, missing and wrong link credentials, a mismatched catalog, wrong session, replay, revocation and shutdown after a pin change. The rehearsal found no proof or bearer in captured logs, SQLite or its WAL. The in-memory Skybridge preview exposed exactly 35 Desktop tools and was stopped. Both project role guides passed validation after the mode clarification.

**First failure and repeat.** The stand-in accepted a launch that real tunnel-client 0.0.23 rejected on build `837be873133b`. This client required an explicit log format with the selected log level. The [launcher](../../src/cloud-tunnel.ts) now supplies both and the stand-in checks them. After rebuilding and pinning only the disposable installation, the dedicated client passed both health checks. The reviewer rechecked the corrected build before assigning either task.

### Three-chat trial

**20 December 2026 · Passed on disposable data.** A local reviewer and a local Codex Worker used the packaged stdio server through an isolated wrapper. A fresh repository-free Codex Cloud Worker used the private custom MCP app. The Director relayed authorized prompts and operated the gateway. The reviewer assigned the work, checked the challenge, evaluated both reports and controlled integration. This trial did not test autonomous chat delivery.

**Discovery and access.** After ChatGPT confirmed the manual refresh, the new cloud Worker enumerated all seven expected tools and independently reported the private catalog prefix `725ec3fc`. Registration with its own schema succeeded. The first follow-up addressed the local host and found no rollout. The Director confirmed the existing thread on host `durable` and continued there. The reviewer matched the public challenge in that thread with the assigned UUID, current attempt and prepared scope. Only then did the Director approve locally. The Worker reused its proof across turns, claimed once, reported progress, uploaded the sealed file and completed. After revocation the same Worker reported denial on a completion replay. The board retained one cloud completion and one cloud receipt. Restart and reapproval were exercised in the scripted rehearsal only.

**Review.** The local worktree and cloud sandbox shared a synthetic Git base `79949131efc6`. Each Worker owned one JSON file and checked the saved count and sum. The reviewer verified the combined candidate, accepted both reports, applied integration 1 (`49284895eef0`) only to the disposable source and confirmed byte and hash equality. The Director independently checked the files against the inputs.

| File | Input | Count | Sum |
| --- | --- | ---: | ---: |
| `a.json` | 3, 8, 13 | 3 | 24 |
| `b.json` | 4, 9, 17, 22 | 4 | 52 |
| Combined | Mean 76/7 | 7 | 76 |

**Cleanup and limits.** Both tasks ended done with two total receipts, two acceptances, an empty reviewer inbox, unchanged baseline and retired Worker and verification workspaces. SQLite integrity and foreign keys passed. The gateway exited. ChatGPT confirmed the refresh back to the original marker-only server. A native marker call matched the Mac’s recorded SHA-256 before the marker client stopped. Studio's runtime key was referenced by file only for the dedicated trial. Studio and the live board were outside the trial. The three chats remain. `pnpm run verify` confirmed 35 tools and both views on the original 6D pin `b5c1b8a83d25`. No production rollout, account OAuth verification or standing credential access was authorized.

The Director removed the temporary installation, disposable repository, board and trial logs after verifying the result.

### Rollout rehearsal and recovery

**20 December 2026 · 6E.7.** Implementation commit `d8205e8` reproduced build `52b455f31b1b` with all 120 tests passing. The installed 6D release `b5c1b8a83d25` and the new release both use schema 11. Both digests passed. The Director confirmed the configured root, default board path and workspace access. No migration was needed.

**Backup.** SQLite online backup captured committed WAL changes. The previous board, project configuration and pin are in `~/.local/share/coordinator/2204f91f75eb5874/board.sqlite.stage6e-dgjs1qro/` as `before.sqlite`, `config.toml` and `pin.txt`. The directory is mode 0700 and each file is mode 0400.

**Rehearsal.** Two private copies used only the packaged CLI status command with no sends. On reopening the candidate copy with both versions, all four reviewer views matched the original apart from snapshot time. The comparison checked schema, all columns and rows by primary key across 16 tables, four empty reviewer inboxes, integrity and foreign keys. A simulated later change to a single session timestamp was detected.

**Recovery.** Stop gateways, runners and dispatchers and reconcile any active cloud attempts first. The old code predates cloud grant enforcement. Preserve the current database using SQLite backup and compare all later writes before considering restoration. For a compatible code rollback, select `pnpm run activate b5c1b8a83d25`, verify the config and native connections and recheck reviewer views. Keep the current schema 11 board if healthy. Never overwrite later work with the rehearsal snapshot. See [rollback guidance](../findings.md#what-survives-rollback).

### Installed release and cloud check

**Local activation · 20 December 2026.** The live rows, schema and project configuration matched the backup immediately before activation. The installer selected `52b455f31b1b` and preserved the workspace root and unrelated configuration. The live board matched all 77 original rows, including four blocked tasks, three done tasks and seven acknowledged deliveries. All six OpenCode tables stayed empty. The installed CLI returned the same four reviewer views and all inboxes remained empty. Integrity and foreign keys passed. The live board still matched after the cloud check.

**Desktop.** A fresh `pnpm run verify` checked 35 tools, both offline views and both mode-specific seven-tool catalogs. The new local reviewer's native `get_server_info` returned `52b455f31b1b` for loaded, disk and configured builds with `reloadRequired: false`. The older Director connection still loaded 6D with `reloadRequired: true`. [Reconnect older sessions](../../README.md#install-and-reload) before board writes. No Desktop shutdown was attempted.

**Cloud access.** The selected project release ran the private gateway against a fresh, explicitly selected disposable board. The Director relayed prompts and operated the local controls. The temporary connection used the dedicated Coordinator tunnel and Studio's key by file reference. After the manual refresh, one new repository-free Worker independently identified the seven tools and catalog prefix `725ec3fc`. The reviewer checked the challenge against the assigned thread and attempt before approval. The Worker registered, claimed, reported progress and submitted a text-only result. The reviewer independently confirmed four values, sum 59 and mean 59/4, accepted the report and cleared the inbox.

**Revocation evidence and limit.** Local revocation succeeded and persisted once. The native completion succeeded before revocation and the one replay after revocation showed `failed` in the cloud thread. The Worker could not classify that error, so its exact cause is unknown. The gateway remained ready, a second local revoke failed, and SQLite showed one completion, one receipt and one acceptance. The installed scripted rehearsal on the same build separately demonstrated explicit rejection of the revoked proof and receipt reuse before revocation. The earlier [three-chat trial](#three-chat-trial) also reported an explicit denial.

**Final state.** ChatGPT confirmed the refresh back to the marker-only service. A native call matched the marker digest recorded on the Mac. The gateway and client exited and no trial tunnel or marker process remained. The temporary board, copies and scripts were removed. The recovery backup and two verification chats remain. No production app, runtime credential or background service was configured. Cloud access to the live board and real OAuth sign-in were outside the approved scope. Choose a dedicated key and app and agree on data scope before enabling ongoing use.
