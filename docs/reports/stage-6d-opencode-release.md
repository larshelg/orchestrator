---
id: "6D"
title: Production readiness for local OpenCode Workers
status: completed
owner: director
depends_on: ["6C"]
current_phase: null
---

# Stage 6D · Production readiness for local OpenCode Workers

**Completed 20 December 2026.** Reviewers can continue assigning Codex work on existing boards. For approved text and scoped file tasks, they can also choose a local OpenCode Worker. The operator must [enable the reviewer, approve MiniMax requests and start the runner](../../README.md#manage-an-installed-runner). All four reviewers remain disabled for OpenCode.

**Installed release.** [Build `b5c1b8a83d25`](#production-upgrade-and-native-connection) passed 113 tests and preserved all 77 records on schema 11. The fresh connection passed before the open chat had reloaded. After the Desktop restart, all three native build IDs and the 35 tool names matched the installed release.

**Evidence and limits.** In the [independent trial](#verified-live-integration) on `303cd9fdb51f`, the reviewer verified the combined result after two separately authorized replacements. The [scripted checks](#concurrent-reservations-and-recovery) showed that uncertain requests still consume allowance and a restart does not resend them. The [optional saved credential](#minimax-credential-integration) was tested on the installed build with synthetic keys only.

**Operating guidance.** Keep MiniMax work supervised. The two stalls remain unexplained. Before retrying, confirm shutdown and inspect the worktree, saved patch, report and remaining allowance. A timeout can consume budget without producing a report. Request and token limits cannot guarantee an invoice amount.

## Objective and scope

Let a reviewer in Codex Desktop choose a local Codex or OpenCode Worker on an existing Coordinator board. The reviewer must be able to launch, monitor, stop, retry and review OpenCode work through the installed release. Preserve existing Codex workflows when OpenCode is disabled or unavailable.

Start with MiniMax and the scoped text and worktree tools from [Stage 6C](../reports/stage-6c-opencode.md#mixed-local-trial). OpenCode runs locally. Prompts, tool descriptions, assigned file contents and results can leave the Mac. Exclude cloud Workers, additional providers, general shell access for OpenCode and [skill discovery](../plans/stage-7-skill-governance.md).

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
| 2026-12-20 | Implement 6D.3 on disposable boards with scripted provider responses. | Verify spending controls without live spending or rollout. | User approved separate provider approvals and persistent conservative reservations. Director chose to bound encoded input bytes and requested output tokens separately. |
| 2026-12-20 | Teach both reviewer roles to choose one delivery path in 6D.4. | Keep operator privileges and the MCP catalog unchanged. | User requested 6D.4. The Director chose the existing local status and budget commands for checks before launch. |
| 2026-12-20 | Begin 6D.5 with isolated scripted checks and one independent mixed-team trial. | Exercise independent review through the installed release before production rollout. | User authorized the two local Desktop chats and one paid Medium-to-High Flash trial for synthetic batch B. The reviewer received separate permission to message its Worker. No production rollout. |
| 2026-12-20 | Permit one replacement at Medium and then one conditional replacement at High. | Both required confirmed shutdown and reconciliation. The original approval, expiry and cumulative limits stayed in force. | The user authorized each separately after a stall. |
| 2026-12-20 | Integrate [optional OpenCode credential loading](#minimax-credential-integration) after 6D.5. | Keep the environment as the default and preserve separate provider approval and spending limits. | User requested integration and scripted verification only. |
| 2026-12-20 | Proceed with the 6D.6 production upgrade after a backup and successful rehearsal. | OpenCode remains disabled for every reviewer. The two earlier stalls still warrant supervised recovery if provider work is approved later. | User requested 6D.6 following the credential integration. No new provider, reminder or chat authorization. |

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

- [x] Define the operator's approval scope for provider, model, effort, data, duration and spend. Keep credentials in the runner and out of prompts, child credentials, SQLite, Git and logs. Test missing, expired and revoked approval with a scripted provider. [Approval checks](#provider-approval-and-credential-isolation) and [credential source checks](#minimax-credential-integration)
- [x] Enforce request and token limits across follow-ups, retries, concurrent launches and restarts. Count auxiliary calls. Define how to enforce a monetary ceiling before offering one. Keep measured usage, estimated costs and actual billing distinct. [Reservation tests](#concurrent-reservations-and-recovery)
- [x] Prove that exhaustion or revocation blocks further sends, preserves existing receipts and gives the reviewer an actionable reason. Verify no silent provider switch. [Denial and recovery](#concurrent-reservations-and-recovery)

### 6D.4 Teach reviewers to choose a Worker

- [x] Update the [Coordinator](../../.agents/skills/coordinator-supervise/SKILL.md) and [Orchestrator](../../.agents/skills/coordinator-orchestrate/SKILL.md) skills. Cover direct and delegated assignments, available tools, file scope, provider approval, effort support and remaining budget. [Role guidance](#reviewer-selection-guidance)
- [x] Exercise Codex-only, OpenCode-eligible and blocked assignments. Confirm each assignment uses one delivery path. Require a specific review reason for higher effort and fresh authorization when a retry falls outside the agreed scope. [Assignment checks](#worker-choice-rehearsal)

### 6D.5 Verify the installed mixed team

- [x] Run `pnpm check` and the scripted replays. Install the candidate in an isolated project and verify its pin, tool catalog, views and runner. Keep the production pin untouched. [Installed checks](#installed-mixed-team-rehearsal)
- [x] With direct chat and provider authorization, repeat the [mixed trial](../reports/stage-6c-opencode.md#reviewed-flash-retry) through installed tools on a disposable board. Use separate worktrees, one Codex Worker and a reviewed Medium-to-High Flash retry. Require independent review without the temporary 6C command client or Director relay. [Independent trial](#independent-installed-trial)
- [x] Match requested and observed settings, retained reports, seals, request counts and decisions. Verify the combined candidate and applied digest on the disposable source, then retire worktrees and stop trial processes. [Results and cleanup](#verified-live-integration)

### 6D.6 Upgrade and verify the live release

- [x] With rollout authorization, stop writers and dispatchers, preserve the current pin and config, and make a private SQLite backup. [Rehearse on a copy](../director-handoff.md#how-we-proved-the-upgrade-preserved-the-board) with provider sends and reminders disabled. Verify data preservation and a recovery path that accounts for later writes. [Rehearsal and recovery](#rollout-rehearsal-and-recovery)
- [x] Only after the rehearsal passes, activate the verified build, migrate the live board and repeat the record, integrity and reviewer checks. Run `pnpm run verify` and confirm matching build IDs and `reloadRequired: false` via native `get_server_info` in the supervising chat. [Live checks and native verification](#production-upgrade-and-native-connection)
- [x] Verify existing Codex work and inboxes. Restore only authorized services. Confirm OpenCode stays disabled until enabled within the approved scope. Record the release, recovery instructions and remaining limits in the handoff. [Production checks](#production-upgrade-and-native-connection) and [handoff](../director-handoff.md#current-handoff)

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

### Provider approval and credential isolation

**6D.3 · 20 December 2026 · Passed on working build `303cd9fdb51f`, schema 11.** Node 26.7.0 on macOS. `pnpm check` passed lint, formatting, types, build and all 107 tests. All four replays used real OpenCode 1.18.18 with scripted provider responses. The HTTP preview listed 35 tools, refused the four OpenCode controls and retained zero attempts. The temporary server stopped. No views changed.

The first [regression test](../../test/provider.test.mjs) reproduced launch without provider approval. After the change an unapproved launch rolled back the assignment. Missing, expired and revoked approvals yielded zero scripted sends. An operator on a second connection revoked a busy run after reporting. Its receipt stayed readable. Checks denied an unapproved task, model, effort, follow-up, Git base or path. The [installed scope tests](../../test/runner.test.mjs) denied other projects, builds and a competing runner. Re-enabling a reviewer or replacing an approval did not revive old work.

The [installed rehearsal](../../scripts/acp-installed.mjs) verified a random synthetic key in the transport authorization header. Both child launches received temporary local tokens. The key was absent from their arguments and environments, outgoing JSON, database and WAL files, and captured runner logs. The development CLI queued and revoked a synthetic assignment without dispatch. The installed `pnpm run runner` wrapper in a separate temporary project passed enable, approve from stdin, budget and revoke. See [operator commands](../../README.md#approve-minimax-requests).

The [schema 10 fixture](../../test/migration.test.mjs) exited while the new tables were uncommitted. The original schema remained intact. The first comparison used different observation times, so the test now fixes the clock. After upgrade and reopen the reviewer snapshot and inbox matched, the report remained readable and integrity and foreign keys passed. No approval was inferred for the queued job. Schema 8 and 9 regressions also passed. The dispatcher refused a schema 10 board with the schema 11 candidate.

### Concurrent reservations and recovery

Two processes raced on distinct busy runs for a single request. One entered the scripted transport and exited immediately. The other was denied. A fresh connection saw one unconfirmed reservation, zero requests left and no automatic redelivery. The [provider tests](../../test/provider.test.mjs) also rejected a different model and disallowed tools before transport. The relay uses one fixed URL and refuses redirects. The first effort test omitted its request overrides. Passing the altered body verified both missing and mismatched Flash effort. Insufficient input bytes or output tokens denied the send. A lost response retained the full reservation. A denied trailing request preserved the committed report and exposed `output_tokens_exhausted` to the reviewer.

| Scripted replay | Observed result |
| --- | --- |
| [Reconnect](../../scripts/acp-replay.mjs) | Two turns consumed three requests including the receipt exchange. Cancellation and interruption consumed two more. One report and one acceptance survived reopening. |
| [Worktrees](../../scripts/acp-worktrees.mjs) | Two concurrent Workers used six requests each from one allowance. Both patches passed review despite a stalled final exchange. |
| [Mixed](../../scripts/acp-mixed.mjs) | Medium and the reviewed High retry used three requests each from one allowance. Verified combined mean 7.5. |
| [Installed](../../scripts/acp-installed.mjs) | Three reservations, two unconfirmed after deliberate cancellation of open exchanges, zero requests left and zero additional calls on restart. The accepted receipt survived revocation. |

**Limits.** [Reservations](../architectur.md#minimax-approvals-and-reservations) bound request count, serialized input bytes and requested output tokens. Unknown usage never restores allowance. Harness usage is separate. No input token guarantee, estimated price, actual billing or monetary ceiling was tested or offered. The fixtures assume a trusted operator and trusted local software. No real provider traffic, independent Desktop reviewer, live migration or release activation. Temporary installations, boards and worktrees were removed. `pnpm run verify` verified the unchanged Stage 6B pin `bb66a531225e`, 31 tools and both offline views on a fresh connection.

### Reviewer selection guidance

**6D.4 · 20 December 2026 · Passed in development.** The [Coordinator](../../.agents/skills/coordinator-supervise/SKILL.md#delegate-small-tasks-directly) chooses for direct work. The [Orchestrator](../../.agents/skills/coordinator-orchestrate/SKILL.md#execute) chooses within its own objective. Both now use the [same decision procedure](../../.agents/skills/coordinator-orchestrate/references/choose-worker.md) before assigning a ready task. It separates Desktop authorization from MiniMax approval, covers tool and data limits, and distinguishes delivery replay from a reviewed retry. Both skills passed the Skill Creator validator.

An independent read-only walkthrough selected Codex for a shell test on Stage 6B and left the child to the Orchestrator. It selected Flash at Medium for approved synthetic text, held a High retry pending new approval and left an unapproved file task queued. The walkthrough identified a missing example for a lost launch response. After adding the exact status call, a repeat used the original UUID, inspected the seal of a busy file Worker without accepting it, and reserved local testing for Codex.

In a temporary installation the [status command](../../README.md#manage-an-installed-runner) identified the expected project, board, build and reviewer. It showed disabled access initially and no provider approval after enablement. A synthetic approval then showed six requests, 1,000,000 input bytes and 24,576 output tokens remaining. The budget command agreed. OpenCode 1.18.18 was available while the runner remained stopped. Revocation cleared the current approval. The fixture was removed. See [checking readiness](../findings.md#provider-request-accounting).

### Worker choice rehearsal

The [stdio scenarios](../../test/worker-choice.test.mjs) used real MCP connections and SQLite on disposable boards, simulated Workers and a separate operator connection.

| Scenario | Observed result |
| --- | --- |
| Direct Codex task with OpenCode disabled | One Desktop delivery record and one attempt. The reviewer recorded the simulated settings and accepted the report. No OpenCode run. |
| Two connections attempt different paths for the same ready task | One assignment committed. The other saw that the task was no longer queued. Only the winning delivery path appeared on inspection. |
| Delegated child with a Medium–High range | Owner access could not authorize the team. M3 at `none` failed the range check. An unapproved task remained queued with zero attempts. A lost Flash launch reply resolved to one run with no Desktop delivery. |
| Reviewed retry outside a Medium-only approval | A blank reason failed. The reviewer named the missing count and chose High. Review queued no send. The existing grant rejected a new launch. A new operator grant allowed a fresh attempt that inherited High, carried the correction and preserved the private note and prior decision. |

`pnpm check` passed lint, formatting, types, build and 110 tests on Node 26.7.0. Candidate `303cd9fdb51f` and schema 11 are unchanged. `pnpm run verify` confirmed the selected Stage 6B release `bb66a531225e`, 31 tools and both offline views on a fresh connection. No live board, provider calls, Desktop creation or messages. The scenarios test decisions and assignment records. The independent installed mixed-team trial remains in [6D.5](#6d5-verify-the-installed-mixed-team).

### Installed mixed-team rehearsal

**6D.5 · 20 December 2026 · Scripted checks passed.** Node 26.7.0, OpenCode 1.18.18, candidate `303cd9fdb51f`, schema 11. `pnpm check` passed all 110 tests. The reconnect, concurrent worktree, mixed and installed replays passed. The expanded [installed check](../../scripts/acp-installed.mjs) verified the isolated pin, all three matching build IDs over stdio, all 35 tool names against the reviewed catalog and both offline resources. The runner isolated the synthetic credential, preserved the accepted report and made no duplicate request after restart. The original project still selected `bb66a531225e` and `pnpm run verify` confirmed 31 tools and both views.

A separate scripted rehearsal used the standard [MCP client](../../scripts/call.mjs), installed runner, CLI and synthetic Git project. A directory-only ignore rule initially left the dependency symlink visible. Excluding that exact link restored a clean baseline before assignment. The fixture supplied simulated reviewer and Codex decisions. Real OpenCode used scripted responses with three requests at each Flash level. All three seals matched their stored digests. The reviewer requeued the incomplete Medium result, then verified and applied attempts 1 and 3. The exact patch digest was `70a9fa666120192e799411b10f929ce54212327189113871e0f3381bc4a6bfef`. Both contracts and mean 7.5 passed on the candidate and source. A separate read-only check confirmed the applied bytes, decisions, request ledger, SQLite integrity, foreign keys and retirement of all four worktrees before fixture removal.

### Independent installed trial

**20 December 2026 · Disposable base `e3431c7`, build `303cd9fdb51f`.** Two local Desktop chats used their own thread identities. To avoid the production pin, both used the standard `scripts/call.mjs` from the isolated project with its own pinned stdio server, workspace root and explicit SQLite file. No candidate flag, 6C mailbox or Director delivery of assignments or results. The Director set up the fixture, launched the chats, operated the grant and runner, observed progress and checked results. The reviewer independently created tasks, assigned the Codex Worker via Desktop and launched OpenCode. Only synthetic batch B and its approved context were in scope for MiniMax. The shared approval covered 15 minutes, 12 requests, 6,000,000 input bytes and 49,152 requested output tokens. The runner alone received the provider key.

**First Medium timeout.** After two completed HTTP responses, OpenCode recorded a completed read and a pending submission. The three-minute deadline stopped the job. The runner returned to idle, the child exited, the worktree was clean and no seal or receipt existed. The reviewer withheld integration. The user separately authorized one replacement Medium attempt and the reviewed High retry under the original budget. The Director conveyed that decision. The reviewer reconciled the effects and recovered the attempt. The new Medium run sealed the intentional partial result and reported it before the five-second grace period elapsed. The reviewer identified the missing count and selected High through a reasoned requeue.

The new [timeout regression](../../test/acp.test.mjs) advances the driver clock while a simulated tool stays pending. Both reservations survived timeout, recovery and a fresh assignment. Neither timeout nor recovery automatically launched work. A full `pnpm check` then passed **111 tests**. A second isolated scripted run fragmented provider events and included a progress call at High. It completed with three Medium and four High requests, the same scripted digest and full cleanup. This did not reproduce or identify the live stall.

**High timeout and final replacement.** The first High attempt reported correct arithmetic in a progress update. Three HTTP exchanges ended, but the run timed out without a seal or terminal report. The reviewer confirmed shutdown and an unchanged worktree. The Director verified the same observations and conveyed the user's conditional authorization for one final High attempt. The reviewer reconciled the effects before recovery. The replacement finished normally. Its last request began about 67 seconds after the preceding HTTP response ended. The cause of the two stalls remains unknown.

### Verified live integration

**6D.5 · Passed after two supervised recoveries.** The reviewer made the assignment, retry, acceptance and integration decisions. The Director relayed the user's recovery permissions, never Worker prompts or results. The following records the live trial with real MiniMax M3.1 Flash requests. Each row represents a separate worktree on the same base. Request counts include tool exchanges.

| Attempt | Requested and observed | MiniMax requests | Result | Review or recovery |
| --- | --- | ---: | --- | --- |
| 1 | Codex GPT-6.3 Astra Medium | — | `{"total":18,"count":3}` | Accept |
| 2 | Flash Medium | 2 | Timeout, no submission | Reconciled and abandoned |
| 3 | Flash Medium | 3 | `{"total":27}` | Requeue for missing count at High |
| 4 | Flash High | 3 | Timeout, progress only | Reconciled and abandoned |
| 5 | Flash High | 3 | `{"total":27,"count":3}` | Accept |

The Director matched the Desktop thread and assignment turn to the recorded Codex settings. The four OpenCode runs had distinct sessions, one turn apiece and matching requested and observed effort. The runner recorded **11 of 12 requests**, 152,145 input bytes and 45,056 reserved output tokens, with zero unconfirmed HTTP exchanges. All used one approval within its original expiry. The reservation ledger measures local allowances. Actual billing, provider-internal effort and Codex usage were not verified.

Only attempts 1 and 5 entered integration 1. The installed verification CLI and the same check on the applied source verified both JSON contracts and the mean `(18 + 27) / (3 + 3) = 7.5`. A read-only audit matched all three stored seals, the reviewed inputs, verification and application events, and the actual bytes to digest `dd69512da68ad67cbd7f1223df95a511e616964221fa155f01683b283221ce04`. Only the two target files changed, with no staging or change to HEAD. Both tasks were done. Three completion reports retained three decisions and acknowledged deliveries. SQLite integrity and foreign keys passed.

The reviewer retired five attempt worktrees and one integration worktree. The Director confirmed their removal, stopped the runner with exit code zero, revoked the grant, disabled the trial reviewer and removed the disposable installation, source and database. Both Desktop chats finished. Production stayed on Stage 6B, schema 8 during the trial. No live board migration, production activation or reminders occurred in 6D.5. The trial established supervised recovery and installed operation through the standard stdio client. Unattended reliability remains unverified. The user later authorized the [6D.6 rollout and native check](#production-upgrade-and-native-connection) separately.

### MiniMax credential integration

**20 December 2026 · Scripted checks passed on `b5c1b8a83d25`, schema 11.** The patch from `codex/minimax-credentials` applied cleanly over the uncommitted Stage 6D work. The [foreground runner](../../src/acp.ts) resolves the [selected credential](../../src/minimax-credentials.ts) once before taking work. The [operator](../../README.md#choose-a-minimax-credential-source) must explicitly select `opencode` to use the saved API key. The default remains `MINIMAX_API_KEY`. The provider approval, reservation and relay code is unchanged.

`pnpm check` passed lint, formatting, TypeScript, build and **113 tests** on Node 26.7.0. The [credential tests](../../test/minimax-credentials.test.mjs) covered source selection, invalid keys, missing or malformed entries, unsafe permissions, symlinks and error redaction using temporary homes.

`node scripts/acp-installed.mjs` verified all three build IDs, 35 tools and both offline views in a disposable installation with OpenCode 1.18.18. The [rehearsal](../../scripts/acp-installed.mjs) supplied a synthetic environment key while the selected OpenCode file was missing. Startup failed without exposing the key. The job stayed queued, the approval and all three allowances were unchanged, and there were zero requests.

With a synthetic saved key, both OpenCode children received only temporary relay tokens. The key appeared in the scripted authorization header and was absent from child arguments and environments, request bodies, the board, its write-ahead log and captured runner output. Reconnect preserved one receipt and one acceptance. Three reservations remained charged against the local limits, including two unconfirmed exchanges. Restart with the environment source sent no duplicate request.

`pnpm run verify` confirmed the unchanged Stage 6B pin `bb66a531225e`, 31 tools and both views on a fresh connection. The [earlier live trial](#verified-live-integration) used `303cd9fdb51f`. This integration used no real credentials or paid calls. Production activation and native verification followed in [6D.6](#production-upgrade-and-native-connection).

### Rollout rehearsal and recovery

**6D.6 · 20 December 2026.** The native connection started on `bb66a531225e` with all three IDs matching, schema 8. A fresh `pnpm check` passed 113 tests, including interrupted migration, and reproduced `b5c1b8a83d25`. Both release digests verified. The effective project root and default board path matched. There were six idle stdio connections, no active writer lock, no dispatcher or reminder job, no running tasks and no pending deliveries.

The Director saved a private SQLite backup including committed WAL changes, the previous project config and the pin under `~/.local/share/coordinator/2204f91f75eb5874/board.sqlite.stage6d-TEeHYd/`. The directory is mode 0700. The three files `before.sqlite`, `config.toml` and `pin.txt` are mode 0400. The previous CLI opened a separate restored copy and returned four reviewer snapshots. The staged CLI migrated a second copy to schema 11. All 77 records and their columns matched by primary key across ten tables before and after reopening. The three Coordinator views and one Orchestrator view matched apart from snapshot time. All four inboxes remained empty. Integrity passed, no foreign key errors appeared and all six OpenCode tables were empty.

The previous CLI refused the upgraded copy. A simulated later edit in memory failed the comparison. **For recovery**, stop writers and dispatchers, preserve the current database with SQLite backup and compare it with the original, including any new OpenCode data. Reconcile later writes before considering a restore. Prefer a compatible forward fix when data has changed. A rollback to Stage 6B requires the verified schema 8 snapshot and matching config together, with all connections closed and the newer WAL and shared memory files kept apart. Recheck integrity, reviewer views, pin and native connections before resuming. [Changing the pin alone cannot downgrade SQLite](../findings.md#what-survives-rollback).

### Production upgrade and native connection

**6D.6 · 20 December 2026 · Live database migrated to schema 11.** The live rows, saved config and schema matched the backup immediately before activation. The installer selected `b5c1b8a83d25` with project workspace access and unrelated configuration preserved. The selected CLI upgraded the board. After reopening, every original column and row matched the backup by primary key. Integrity and foreign key checks passed. No dependency, workspace, submission or integration rows appeared.

| Sessions | Tasks | Attempts | Messages | Deliveries | Events | Total |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 7 | 7 | 7 | 7 | 39 | 77 |

Four blocked attempts stayed open, three tasks stayed done and seven deliveries remained acknowledged. All four reviewer views matched the old release apart from snapshot time and all four inboxes remained empty. Installed runner status confirmed the correct scope for every reviewer, disabled access, no approval, no queued or active run and a stopped runner. All six OpenCode tables stayed empty. No dispatcher needed restoration. No provider request, Desktop message or reminder was sent. The two temporary database copies were removed and the backup reverified.

A separate disposable database exercised the pinned stdio release with synthetic identities. An unauthorized OpenCode launch left the task queued. A simulated Codex assignment at Medium produced one attempt. The reviewer reconnected, found the report in its inbox, accepted it and verified one acknowledged delivery and an empty inbox. The test made no live assignments.

`pnpm run verify` passed with 35 tools and both offline views on a fresh connection. The Director chat's native `get_server_info` still reported loaded and on-disk `bb66a531225e`, configured `b5c1b8a83d25` and `reloadRequired: true`. The chat still exposed 31 tools. The local app-server control socket was absent. Verification paused for a [Desktop restart](../../README.md#install-and-reload).

**Native verification passed after restart.** The user restarted Desktop. In the same Director chat, native `get_server_info` reported `b5c1b8a83d25` for `loadedBuild`, `diskBuild` and `configuredBuild`, with `reloadRequired: false` over stdio. All 35 native tool names matched both the installed and reviewed catalogs, including `launch_worker`, `get_worker_status`, `send_worker_message` and `stop_worker`. A second `pnpm run verify` confirmed the project pin, 35 tools and both offline views. The working and installed digests matched. Verification required no further activation, migration or provider requests.
