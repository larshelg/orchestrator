---
id: "6D"
title: Production readiness for local OpenCode Workers
status: in_progress
owner: director
depends_on: ["6C"]
current_phase: "6D.3"
---

# Stage 6D · Production readiness for local OpenCode Workers

## Objective and scope

Let a reviewer in Codex Desktop choose a local Codex or OpenCode Worker on an existing Coordinator board. The reviewer must be able to launch, monitor, stop, retry and review OpenCode work through the installed release. Preserve existing Codex workflows when OpenCode is disabled or unavailable.

Start with MiniMax and the scoped text and worktree tools from [Stage 6C](../reports/stage-6c-opencode.md#mixed-local-trial). OpenCode runs locally. Prompts, tool descriptions, assigned file contents and results can leave the Mac. Exclude cloud Workers, additional providers, general shell access for OpenCode and [skill discovery](stage-7-skill-governance.md).

## Acceptance criteria

An installed release must pass an independent mixed-team trial on a disposable board, enforce authorization and spending limits, and survive restart without duplicate work. The final rollout must preserve the existing board and verify the build in the supervising Desktop chat. Keep the installed trial and live rollout as separate milestones. Record any intervention and repeat the affected check before marking it complete.

## Findings and proposed design

- **Board support.** Stage 6C created the run and turn tables only through its pilot initializer and required a file named `pilot.sqlite`. The [versioned migration](../../src/database.ts) now adds those records to ordinary boards. A separate reviewer grant enables OpenCode.
- **Release packaging.** Stage 6C started a sibling `acp.js` outside the installed package. The [installer](../../scripts/installation.mjs) now includes the runner and its Worker MCP entry point in `acp.mjs`. Start with an explicitly managed foreground process. Decide on unattended startup separately.
- **Recovery.** [A sealed file can outlive a missing report](../findings.md#worker-completion-and-harness-shutdown). Preserve the patch, receipt, process state and review decision independently. Support combined submission and reporting. Inspect uncertain effects before retrying.
- **Deployment.** [Changing the pin leaves SQLite in place](../findings.md#what-survives-rollback). Rehearse migration and recovery before activation. A [fresh connection](../findings.md#pinned-releases-and-desktop-reloads) cannot establish what an existing chat has loaded.

## Decision history

| Date | Decision | Reason | Source |
| --- | --- | --- | --- |
| 2026-12-20 | Introduce 6D before Stage 7. | Installing the 6C pilot alone would leave the four OpenCode tools unusable on ordinary boards. | User selected the six-part production-readiness plan. |
| 2026-12-20 | Propose an opt-in rollout with an isolated installation trial first. | Keep provider access, database migration and release activation independently verifiable. | Director recommendation. No live actions authorized by this plan. |
| 2026-12-20 | Begin 6D.1 with synthetic boards and scripted provider responses. | Separate schema support from permission to launch. Use an explicit operator grant per reviewer and board. | User requested the first phase. Director chose the grant mechanism. |
| 2026-12-20 | Add the schema version to newly bundled CLIs. | Stage 6C and 6D.1 have the same tool names. The reminder launcher needs to reject a version mismatch before starting a process that could migrate the board. | Director implementation decision. [Rollback finding](../findings.md#what-survives-rollback) |
| 2026-12-20 | Implement 6D.2 with a foreground runner, a project and build on each installed job, and a reviewer lease in schema 10. | Prevent competing processes from taking the same reviewer queue. Preserve schema 9 development jobs without dispatching them from a new release. | User requested 6D.2. Director selected the lease and release format. |

## Development checklist

### 6D.1 Support existing boards

- [x] Build a populated, synthetic schema 8 fixture. Test a fresh database, upgrade, repeated open and an interrupted migration in [migration tests](../../test/migration.test.mjs). Compare existing records, reviewer assignments, inboxes and pending deliveries. Check SQLite integrity and foreign keys. [Rehearsal](#schema-9-rehearsal)
- [x] Replace the pilot-only checks with explicit enablement and reviewer authorization. Verify an ordinary board still handles Codex work with OpenCode disabled. Deny unauthorized launches and HTTP preview access without creating attempts or sending requests. [Access checks](#reviewer-authorization)
- [x] On an enabled disposable board, run one scripted assignment through claim, report and review. Reopen it and confirm one receipt and one decision. Keep the existing pilot replays working. [Replay results](#scripted-opencode-replays)

### 6D.2 Ship and manage the runner

- [x] Bundle and verify the runner and scoped Worker server with the [release artifacts](../../scripts/bundle-views.mjs). Exercise them from an isolated installation with no working-copy dependencies. Test missing or altered files and preserve verification of older installations. [Installation evidence](#installed-runner-rehearsal)
- [x] Provide start, status and stop controls scoped to the intended project, board, reviewer and build. Show when OpenCode is missing or incompatible. Confirm a disconnected reviewer can reconnect to the same run. [Operator checks](#runner-controls-and-reconnect)
- [x] Exercise cancellation, competing runners, expiry and restart. Deny stale writes and prevent automatic redelivery after an uncertain send. Verify both report and shutdown orders. [Recovery checks](#runner-recovery)

### 6D.3 Control credentials, authorization and spending

- [ ] Define the operator's approval scope for provider, model, effort, data, duration and spend. Keep credentials in the runner and out of prompts, child credentials, SQLite, Git and logs. Test missing, expired and revoked approval with a scripted provider.
- [ ] Enforce request and token limits across follow-ups, retries, concurrent launches and restarts. Count auxiliary calls. Define how to enforce a monetary ceiling before offering one. Keep measured usage, estimated costs and actual billing distinct.
- [ ] Prove that exhaustion or revocation blocks further sends, preserves existing receipts and gives the reviewer an actionable reason. Verify no silent provider switch.

### 6D.4 Teach reviewers to choose a Worker

- [ ] Update the [Coordinator](../../.agents/skills/coordinator-supervise/SKILL.md) and [Orchestrator](../../.agents/skills/coordinator-orchestrate/SKILL.md) skills. Cover direct and delegated assignments, available tools, file scope, provider approval, effort support and remaining budget.
- [ ] Exercise Codex-only, OpenCode-eligible and blocked assignments. Confirm each assignment uses one delivery path. Require a specific review reason for higher effort and fresh authorization when a retry falls outside the agreed scope.

### 6D.5 Verify the installed mixed team

- [ ] Run `pnpm check` and the scripted replays. Install the candidate in an isolated project and verify its pin, tool catalog, views and runner. Keep the production pin untouched.
- [ ] With direct chat and provider authorization, repeat the [mixed trial](../reports/stage-6c-opencode.md#reviewed-flash-retry) through installed tools on a disposable board. Use separate worktrees, one Codex Worker and a reviewed Medium-to-High Flash retry. Require independent review without the temporary 6C command client or Director relay.
- [ ] Match requested and observed settings, retained reports, seals, request counts and decisions. Verify the combined candidate and applied digest on the disposable source, then retire worktrees and stop trial processes.

### 6D.6 Upgrade and verify the live release

- [ ] With rollout authorization, stop writers and dispatchers, preserve the current pin and config, and make a private SQLite backup. [Rehearse on a copy](../director-handoff.md#how-we-proved-the-upgrade-preserved-the-board) with provider sends and reminders disabled. Verify data preservation and a recovery path that accounts for later writes.
- [ ] Only after the rehearsal passes, activate the verified build, migrate the live board and repeat the record, integrity and reviewer checks. Run `pnpm run verify` and confirm matching build IDs and `reloadRequired: false` via native `get_server_info` in the supervising chat.
- [ ] Verify existing Codex work and inboxes. Restore only authorized services. Confirm OpenCode stays disabled until enabled within the approved scope. Record the release, recovery instructions and remaining limits in the handoff.

## Evidence

**Baseline · 20 December 2026.** [Revision ca590da](https://github.com/larshelg/orchestrator/commit/ca590da26eb17ab9d7fa49e95f2d3802199c8cf1) contains the development pilot. Build `85eec79f8ec8` passed 90 tests. [Stage 6B](../reports/stage-6b.md#installation-and-live-board-verification) remains installed at `bb66a531225e`, schema 8. The supervising connection reported matching build IDs before planning.

### Schema 9 rehearsal

**6D.1 · 20 December 2026 · Passed in development on `f4e7ccb7d027`.** Node 26.7.0 on macOS. `pnpm check` passed lint, formatting, TypeScript, build and all 93 tests. The [migration test](../../test/migration.test.mjs) populated a direct and delegated inbox, two pending deliveries, reasoning settings, dependencies and a running Codex assignment. A child exited inside the migration after creating the tables. SQLite reopened at version 8 with the original data and no partial ACP tables. The subsequent upgrade and second open preserved all ten original tables and both reviewer snapshots. Integrity and foreign keys passed. The existing Worker completed while OpenCode remained disabled.

Separately, the real pinned Stage 6B server created a temporary schema 8 database through two synthetic stdio identities. All ten rows across the ten original tables matched after migration and reopen, including one pending report. The old dispatcher passed the schema 8 startup check and was refused on schema 9. The [reminder tests](../../test/reminders.test.mjs) checked that the new dispatcher refuses schema 8 without migrating it. Both checks simulated launchd.

### Reviewer authorization

The [store and runner checks](../../test/acp.test.mjs) confirmed disabled launch and runner acquisition created no attempts or provider calls. A Worker could not obtain a grant. Enabling a reviewer preserved task and effort boundaries. Revocation from a second connection blocked further sends and late reports, cancelled a queued run and kept stopped jobs from resuming after re-enablement. The [stdio test](../../test/stdio.test.mjs) exercised the local grant commands, another reviewer and the same identity on a different board. All four controls rejected HTTP preview calls with zero attempts before and after.

### Scripted OpenCode replays

The [ordinary board replay](../../scripts/acp-replay.mjs) used a disposable `board.sqlite`, real OpenCode and a scripted Flash transport. Reopening after a repeated review found one report, one acceptance and no duplicate job. Cancellation and interruption produced no extra receipts. The [concurrent replay](../../scripts/acp-worktrees.mjs) verified two patches including a stalled final turn. The [mixed replay](../../scripts/acp-mixed.mjs) checked a Medium checkpoint, High correction and combined mean of 7.5 with a simulated Codex peer. Fixtures and the HTTP preview were closed.

**Limits.** No live database, paid requests, new chats, real reminders or release activation. The local grant assumes a trusted operator and does not implement provider spending controls.

### Installed runner rehearsal

**6D.2 · 20 December 2026 · Passed on candidate `a9fd19ef7182`.** macOS, Node 26.7.0, OpenCode 1.18.18. `pnpm check` passed all 98 tests. All four scripted OpenCode replays passed. The [installation rehearsal](../../scripts/acp-installed.mjs) used a temporary project and board with the actual installed stdio server, foreground runner and scoped Worker MCP process. The installed processes ran outside the checkout without its `dist` or `node_modules`. Only the test driver needed the checkout. It replaced provider traffic with scripted responses inside the test process.

The [release tests](../../test/runner.test.mjs) rejected a modified runner and a missing runner. All seven existing release directories still verified. A disposable database created with Stage 6B retained all ten rows across ten original tables after migration to schema 10 and reopen. A separate schema 9 fixture preserved its pending development assignment. The installed runner could not take it. A simulated older dispatcher refused schema 10. See the [release compatibility finding](../findings.md#what-survives-rollback).

### Runner controls and reconnect

The first capability check reported OpenCode as incompatible. The successful CLI printed help on stderr. The updated check reads both output streams after checking the exit code. A regression test covered that case, a missing executable and a CLI lacking the required options. Both installed repeats detected 1.18.18. The HTTP preview refused all four controls and recorded zero attempts.

The [operator commands](../../README.md#manage-an-installed-runner) verified enablement, status, stop and revocation in a temporary project. The minimal pnpm fixture initially triggered dependency installation. The repeat used local dependencies with automatic installation disabled and offline mode. The installed rehearsal separately exercised foreground start, status and stop. The reviewer disconnected during a busy turn and replayed its original launch after reconnect. The same session and one turn remained, with no second delivery.

### Runner recovery

The first job delivered its report before shutdown. Holding the last exchange open produced `report_grace_elapsed`, one receipt and one acceptance. The second job stopped while awaiting a model response and had no report. Restarting with `--once` issued zero additional requests. Both jobs kept their original decisions or pending state.

Independent SQLite connections tested competing runners, project and build mismatch, separate reviewers and a second board. A controlled clock expired a lease after prompt delivery. The old process could no longer renew, send, report or remove the replacement lease. Replaying the original launch showed one interrupted turn, with no automatic retry. Temporary installations, processes and boards were removed.

**Limits.** The reviewer was scripted. No paid model requests, new Desktop chats, login service, live migration or production activation. `pnpm run verify` confirmed the Stage 6B pin, 31 tools and both views. The existing Desktop chat still reported `bb66a531225e` with matching build IDs. Next is [6D.3](#6d3-control-credentials-authorization-and-spending).
