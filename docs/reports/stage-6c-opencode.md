---
id: "6C"
title: Local OpenCode Workers over ACP
status: completed
owner: director
depends_on: ["5E", "6B"]
current_phase: null
---

# Stage 6C · Local OpenCode Workers over ACP

**20 December 2026 · All four phases passed in development. The installed release remains at Stage 6B.**

Coordinator 1.4.0, schema 8, macOS, OpenCode 1.18.18, ACP protocol 1. Initial simulations used `a20c34b`. The first live trial used `569e1c4`. The final mixed trial passed on working build `85eec79f8ec8`.

## Objective and scope

The [local Worker experiment](../roadmap.md#completed-stages) asks whether a reviewer in Codex Desktop can assign work to OpenCode on the same Mac and follow it through review. The harness and workspace stay local. A real MiniMax request sends the prompt, model context, available tool descriptions and subsequent tool results to the provider. Use synthetic inputs first. No Codex Cloud Worker or tunnel is needed.

Keep the Coordinator and Orchestrator in Codex Desktop. Let the assigned reviewer launch and monitor a local OpenCode Worker through Coordinator MCP. Use disposable data throughout. This builds on [managed workspaces](../reports/stage-5e.md) and [reviewed reasoning changes](../reports/stage-6b.md).

## Acceptance criteria

**Pass when** the reviewer can follow the experiment without a Director relaying prompts. Require one launch per authorized request, no cross-attempt access, no duplicate decisions, accurate settings and a verified integration. Leave cloud execution and production activation out of this stage.

## Decision history

| Date | Decision or proposal | Reason | Source |
| --- | --- | --- | --- |
| 2026-12-20 | Limit the experiment to local OpenCode Workers and start with MiniMax. | Explore ACP launch and monitoring on this Mac while keeping cloud work separate. | User request |
| 2026-12-20 | Try M3 for reporting and M3.1 Flash for the reviewed retry. | Only Flash exposed both requested levels in the [local probe](#model-and-reasoning-choices). | Director recommendation |
| 2026-12-20 | Give a local runner control of the ACP process and reconcile cancellation against the board. | [Cancelling the prompt](#what-ran-on-the-mac) left the attempt running. The reviewer connection can also restart independently. | Proposed design |
| 2026-12-20 | Run 6C.1 from plan revision [569e1c4](https://github.com/larshelg/orchestrator/commit/569e1c49e07b8f10bfa69f6e15d661b74e983b06). | Test one real MiniMax M3 Worker with synthetic data before building the launcher. Later phases remain pending. | User approval for this trial |
| 2026-12-20 | Implement 6C.2 on a disposable board. | Let the assigned reviewer control a local Worker through Coordinator MCP. Use scripted provider responses to control the timing of interruptions. | User requested 6C.2. Director chose the test setup. |
| 2026-12-20 | Run two concurrent Workers on synthetic files through scoped file tools. | Test separate worktrees without enabling general shell or filesystem access. | User approved the live pair and a separate repeat. |
| 2026-12-20 | Bound the final ACP exchange after a committed report. | The first pair stalled after both reports arrived. The runner must preserve those receipts and release resources. | Director implementation decision, verified with a forced stall. |
| 2026-12-20 | Use a local Desktop reviewer and Worker with a disposable command client. Run Flash at Medium and High with six requests per attempt at most. | Test independent decisions and delivery without changing the installed server. | User approved the trial and a separate repeat in the same chats. |
| 2026-12-20 | Add explicit launch instructions and allow a Worker to include its report in a patch submission. | Keep the review note private and remove the extra model round trip between sealing and reporting. | Director implementation decision after inspecting delivery and the first High timeout. |

## Development checklist

Tick each item when its checks pass and link the evidence beside it. The [local simulations](#what-ran-on-the-mac) are separate from the live trial.

### 6C.1 One real MiniMax Worker

- [x] Launch one local OpenCode Worker through ACP on a disposable board. Select MiniMax M3 and confirm the harness settings before sending a synthetic assignment. [Trial setup](#live-minimax-trial)
- [x] Trace the session, attempt, reviewer, model, tool activity and stop reason. Count provider requests where observable, including auxiliary calls. Mark unavailable fields as unknown. [Request trace](#request-trace)
- [x] Verify the answer independently and confirm that the scoped MCP tool delivers exactly one report to the assigned reviewer. Replay the review and confirm one decision. [Persisted result](#result-and-review)

### 6C.2 Coordinator launch, monitoring and recovery

- [x] Implement reviewer controls to launch, inspect, message and stop a Worker through the local runner. Reject unauthorized launches and unsupported settings. [Pilot boundaries](#reviewer-controls)
- [x] Reconnect the reviewer during a turn and repeat the launch request. Verify that the same run stays visible and no second prompt is sent. [OpenCode replay](#reviewer-reconnect)
- [x] Interrupt the runner after delivery and race cancellation against a late report. Reconcile the board and session before any replacement. Verify that replayed history creates no new activity or decisions. [Recovery evidence](#interruption-and-report-races)

### 6C.3 Concurrent OpenCode Workers

- [x] Run two local OpenCode Workers concurrently in separate managed worktrees from one disposable repository base. Give each a separate profile, session and file scope. [Setup and overlap](#concurrent-opencode-trial)
- [x] Test a denied file operation, a cross-attempt report and a stale submission. Confirm neither Worker can change the other's files or report on its behalf. [Isolation checks](#isolation-checks)
- [x] Verify that each patch, report and activity history belongs to the correct attempt. Inspect both patches before retiring the worktrees. [Live results](#live-worktree-results)

### 6C.4 Mixed local team and reviewed retry

- [x] Assign independent changes to one Codex Worker and one OpenCode Worker in separate managed worktrees. Have the reviewer coordinate both without the Director relaying prompts. [Delivery](#mixed-local-trial)
- [x] Use MiniMax M3.1 Flash for a Medium attempt. Have the reviewer identify a specific gap and requeue at High. Verify both settings, preserve the first report and review the new attempt. [Review evidence](#reviewed-flash-retry)
- [x] Inspect both submissions, run checks on the combined candidate and verify the accepted integration in the disposable repository. [Verification](#mixed-integration)

## Mixed local trial

**6C.4 · 20 December 2026.** The Director started the [trial driver](../../scripts/acp-mixed.mjs) and gave two local Desktop chats their roles. The Codex Worker waited for a claimable assignment. The reviewer used a temporary command client to assign both batches, inspect reports and files, decide on a retry, verify the candidate and approve its exact digest. The client used each chat's thread identity and candidate stdio MCP connections on a fresh board. Each attempt received a separate detached worktree at the same base.

The fixture supplied fixed synthetic task templates, the permitted file names, the checkpoint and correction instructions, and the verification checks. The Worker computed its own JSON and submitted it through the client. The reviewer supplied its own review reason and checked the arithmetic. The Director relayed no assignments or results within either run. After the first run stopped, the user authorized a separate repeat in the same chats. This tested an already waiting Codex Worker and a local command client. Autonomous Desktop chat creation and delivery through an installed release remain untested.

### First High timeout

On build `be8b8b17693c`, Medium used four provider requests and delivered a report. High used three and sealed a correct file, but never reported. The runner stopped at the three-minute prompt timeout. The trial client initially listed only patches with reports. The reviewer saw no High patch and correctly withheld integration. Direct inspection found the sealed submission and matching worktree bytes on attempt 3. OpenCode recorded completed read and submission tools. The board held only two reports and no integration. The cause of the stall remains unknown.

The client now inspects sealed files independently of reports. The [scoped submission tool](../../src/acp-worker.ts) accepts an explicit report with the patch. Sealing and posting share one database transaction. A forced message failure [restored the file and rolled back the seal](../../test/acp.test.mjs). Separate reporting remains supported. The [completion finding](../findings.md#worker-completion-and-harness-shutdown) now covers this earlier point of interruption too.

### Reviewed Flash retry

**Live repeat on `85eec79f8ec8`.** The reviewer checked independent batches from disposable base `54f004a`. Each OpenCode run had one launch, one turn and its own session. ACP confirmed the model and effort. The trial relay checked the model and `output_config.effort` before forwarding each request. Both Flash runs ended with `report_grace_elapsed` after the board received their reports.

| Attempt | Worker | Sealed JSON | Provider requests | Decision |
| --- | --- | --- | --- | --- |
| 1 | Codex Desktop | `{"total":18,"count":3}` | Codex usage unmeasured | Accept |
| 2 | M3.1 Flash Medium | `{"total":27}` | 3 | Requeue for missing count |
| 3 | M3.1 Flash High | `{"total":27,"count":3}` | 2 | Accept |

The reviewer checked the original requeue receipt alongside the new submission. The retry inherited High from the review and rebuilt the complete file from the clean base. The first checkpoint deliberately omitted a field. This establishes effort delivery and reviewed correction. It cannot measure a quality increase from High or establish the provider's internal reasoning effort.

### Mixed integration

The reviewer inspected the sealed submissions and verified attempts 1 and 3 together. Both JSON contracts passed. The combined mean was `(18 + 27) / (3 + 3) = 7.5`. The reviewer accepted both reports and applied digest `4e499f65a33b75cfc35fae66208615e745466d2903401aae9a8dd3670de4f402`. The same checks passed on the disposable source. Only the two assigned files changed, HEAD stayed at the base and each report had one decision. The pilot retired three attempt worktrees and the candidate. Both temporary boards and their repositories were removed.

**Checks and limits.** The working build passed 90 tests. The HTTP preview advertised the optional instructions and rejected a launch outside the pilot. Scripted OpenCode checks covered reconnect, separate reporting, concurrent ownership and the mixed retry. The two Desktop chats remain. No production board, installation, cloud Worker or tunnel participated.

## Concurrent OpenCode trial

**6C.3 · 20 December 2026 · Passed on candidate `5a9d10e23e8b`.** The [trial script](../../scripts/acp-worktrees.mjs) created a temporary Git repository, a fresh schema 8 pilot board and a synthetic reviewer using the candidate stdio MCP server. Two runner connections reserved distinct jobs. Each spawned OpenCode 1.18.18 with a private profile and session. The first provider request from each waited until both runs were busy. Both jobs shared the same commit within each trial and had separate detached worktrees and file lists.

### Isolation checks

The scripted replay used the actual OpenCode and MCP processes. Both Workers attempted to write the other file and submit a report for the other attempt. Those actions produced no unauthorized edits or receipts. A post-shutdown submission with the old lease failed. [Automated tests](../../test/acp.test.mjs) also rejected cross-attempt reads and submissions, expired writes, changed checkouts, hard links and symlinks. A simulated SQLite insert failure restored the pre-edit bytes.

The preview listed all 35 candidate tools and refused a worktree launch on its in-memory board. The [text-only replay](../../scripts/acp-replay.mjs) still passed. `pnpm check` passed lint, formatting, types, build and all 88 tests.

### Live worktree results

**Lesson for the mixed team.** Apply the [Worker completion finding](../findings.md#worker-completion-and-harness-shutdown) to both harnesses. Before a reviewed retry, match the original receipt to the attempt and check shutdown separately so a busy turn cannot trigger duplicate work.

The first authorized pair made four MiniMax M3 requests each. Both correct patches and both reports reached SQLite, but both turns stayed busy until the 90-second trial timeout. The test stopped before automatic acceptance. The exact cause of the delayed final responses remains unknown.

The [runner](../../src/acp-driver.ts) now cancels an unfinished turn five seconds after a terminal report commits. A scripted trial held one response open and let the other finish normally. The first recorded `report_grace_elapsed`, the second `end_turn`. Both receipts survived and both patches passed review. The timeout itself grants no acceptance.

The separately authorized live repeat made four requests per Worker and both turns returned `end_turn` normally. The two live trials used 16 provider requests in total. Only synthetic code and task context were used.

| Attempt | Owned file | Verified change | Patch SHA-256 prefix |
| --- | --- | --- | --- |
| 1 | `alpha.mjs` | Set the exported total to 18 for 4 + 6 + 8. | `be33843cbfd9` |
| 2 | `beta.mjs` | Set the exported total to 27 for 5 + 9 + 13. | `8bf88af6c1c7` |

Before acceptance the reviewer script matched each file and patch byte for byte, recomputed the digest, checked the sibling file was unchanged and matched the report sender, recipient, attempt and task history. Each history recorded assignment, workspace preparation, claim, submission and completion in order. Both worktrees were retired and the fixture's source remained clean at the original commit. Trial databases, profiles, repositories and preview were removed or stopped.

**Limits.** The reviewer was scripted. Scoped MCP tools performed the file operations. The test granted no general shell access and makes no OS sandbox claim. It did not integrate a mixed team, activate a release or modify the production board.

## Reviewer controls

**6C.2 · 20 December 2026.** Working build `74efe8ef893f` exposes 35 tools. [Four controls](../../README.md#disposable-local-opencode-pilot) use an [independent runner](../architectur.md#local-opencode-pilot) and two additional tables created only by the ACP pilot initializer. The release database remains at schema 8. The HTTP preview listed all 35 tools and refused every local Worker control. The [stdio tests](../../test/stdio.test.mjs) checked ordinary board rejection, two concurrent launch requests and reviewer isolation. The [store tests](../../test/acp.test.mjs) checked delegated ranges, unavailable effort levels, reserved identities, invalid leases and mismatched harness settings.

### Reviewer reconnect

The [Mac replay](../../scripts/acp-replay.mjs) used real OpenCode 1.18.18, candidate stdio reviewer connections and the scoped Worker MCP server on a disposable board. A scripted transport replaced the MiniMax endpoint. The first request paused while the reviewer disconnected and reconnected. Replaying the original launch returned the same busy run with one turn. The reviewer queued a follow-up twice with one request ID. The same ACP session finished with two turns, three scripted requests including the tool receipt, one report and one acceptance after review replay. The harness reported Medium for M3.1 Flash and the outgoing requests carried that effort.

### Interruption and report races

A second run was stopped during a pending request. A third was interrupted through the runner's shutdown signal after delivery. Both prompts returned `cancelled` without a receipt. Replaying the interrupted request left the status unchanged and no job available for a new runner. The pilot never loads historical transcripts into a live turn. The [earlier session reload](#what-ran-on-the-mac) separately exercised OpenCode history replay.

A child process with a simulated agent exited during prompt delivery. A controlled clock advanced past the lease. Late writes, activity and shutdown could not alter the interrupted run. Only an inspected recovery followed by a new request created the replacement. Both serializations of the SQLite stop/report race passed. If the report committed first it remained reviewable, and if the stop committed first the late submission failed. A lost prompt response after a committed report preserved its receipt.

The first test expected the same cancellation error in both orders. A committed report already makes the task ineligible for cancellation, so the test now checks each outcome separately. Node initially discovered the Mac replay during the portable suite, where the listener could not start. Renaming it to an explicit replay command kept the default suite portable. The final `pnpm check` passed all 85 tests and the separate replay passed with five scripted requests. The preview and trial processes stopped and their fixtures were removed.

**Limits.** The 6C.2 replay made no paid requests. No independent Desktop reviewer, production migration, unattended restart, worktree edits or concurrent Workers were tested in 6C.2. This phase requires a foreground runner. A hard crash can require manual inspection and cleanup.

## Live MiniMax trial

**6C.1 · 20 December 2026 · Passed on a disposable board.** A temporary Node client started one local `opencode acp --pure` process with an isolated profile and an empty workspace. It used the [Coordinator store](../../src/store.ts) to simulate the reviewer, assign task 1 and register and claim attempt 1 for the Worker. The Worker used real MiniMax inference and a dedicated stdio MCP server bound to that attempt. Its only tool was `pilot_submit_result`, which accepted a total and a list of integers.

Before the prompt, the client checked the model options, selected `minimax/MiniMax-M3` and observed the ACP effort setting `none`. A temporary loopback relay supplied the existing MiniMax credential only to the [MiniMax endpoint](https://platform.minimax.io/docs/api-reference/text-anthropic-api). The Worker received a temporary local token. The relay limited this turn to two requests with at most 1,024 output tokens each. The provider received the synthetic assignment, OpenCode context, tool definition and subsequent tool exchange. No repository files or production board records were needed.

### Request trace

Session `b54343eabbf8`, Worker `73728523692e` and reviewer `cbd2b4d7b2ed` are abbreviated SHA-256 fingerprints of the trial IDs. Every update during the prompt matched the session.

| Elapsed | Observation |
| --- | --- |
| 1.20 s | ACP confirmed the selected model and effort. |
| 1.79 s | Request 1 began. MiniMax returned HTTP 200, identified M3 and requested the reporting tool. |
| 3.38–3.63 s | ACP reported the tool pending, in progress and completed. |
| 3.62 s | Request 2 included the tool receipt. MiniMax returned HTTP 200, identified M3 and ended the turn. |
| 4.48 s | ACP returned `end_turn`. The Worker replied `DONE`. The task still required review. |
| 4.62 s | Review and replay had finished. OpenCode exited cleanly. |

One ACP prompt produced two provider requests. The relay observed no auxiliary requests. The second request began just before the client received the completed tool update. Use the stored receipt to reconcile events across channels. The provider did not independently confirm the applied effort. Billing and typical latency remain unknown.

### Result and review

The Worker summed distinct even values in `4, 9, 6, 4, 3, 8`. A separate calculation filtered, deduplicated and sorted the input and verified both the submitted evidence `[4, 6, 8]` and the sum **18**. The reviewer found exactly one completion in its inbox with the expected sender, recipient and attempt. Two identical acceptance calls returned the same receipt.

After shutdown, a read-only connection confirmed one report, one acceptance event, one acknowledged delivery with zero sends and task state `done`. SQLite integrity and foreign key checks passed. The workspace stayed empty. The temporary client, relay, tool server, profile and database were removed. The live board, installed release and normal OpenCode configuration stayed unchanged.

This trial verifies provider access, ACP monitoring, scoped reporting and review replay. Coordinator's installed MCP server did not launch this Worker. Later phases tested reviewer controls, interruption and concurrency.

## What ran on the Mac

The Director used a temporary Node ACP client, an empty working directory, private OpenCode configuration and separate data directories. The probes omitted normal plugins, configured MCP servers, Desktop identity and user credentials. The model list came from the local catalog. The installed Coordinator release and live board stayed unchanged.

| Probe | Observation | Consequence |
| --- | --- | --- |
| Start | `opencode acp --pure` spoke JSON-RPC over stdio. Startup failed with `ServeError` under the restricted sandbox and succeeded with local listening permitted. | Test startup in the intended launch environment. Keep the private listener on loopback. |
| Negotiate | OpenCode advertised load, list, resume, fork and close. A fresh process loaded an empty session from the same isolated profile. | A saved session can be reopened. This did not establish recovery of a running prompt. |
| Select | Without credentials, the configured model appeared as the current value even though the options were empty and explicit selection failed. A dummy key made both MiniMax choices selectable locally. | Verify the option list and selection response. Neither proves account access or successful inference. |
| Report | A loopback provider scripted a tool call and a final message. OpenCode exposed only `pilot_submit_result` to the simulated model. ACP reported pending, in progress, completed, text and usage updates, then `end_turn`. | A real OpenCode process can use a per-attempt stdio MCP tool while a separate ACP client monitors it. |
| Review | The tool wrote one result to a disposable [Coordinator store](../../src/store.ts). The synthetic reviewer checked total 18 and values 4, 6, 8. Repeating acceptance left one completed task and an empty inbox. | The board reached review before acceptance. The client simulated assignment, registration, claim and review. The installed MCP server did not launch this process. |
| Restart | A fresh process loaded the completed Flash session. OpenCode replayed user, tool and assistant events. The mock provider request count stayed at two and the board held one report. | Do not count replayed activity as new work or use it to refresh a lease. |
| Cancel | During a stalled simulated request, `session/cancel` returned a cancelled prompt with zero reports. The board still showed running until the reviewer explicitly cancelled the task. | Track transport and board state separately. A stopped turn alone cannot decide the task. |

These simulations test the plumbing. They do not measure MiniMax quality, cost or latency. The temporary reporting tool accepted only integers for this exercise. The harness did not edit a repository.

## Model and reasoning choices

| Local ACP model ID | Effort values returned by this installation | Recommended use |
| --- | --- | --- |
| `minimax/MiniMax-M3` | `none`, `thinking` | First simple reporting trial with the default. Keep the native variant separate from the Stage 6B scale. |
| `minimax/MiniMax-M3.1-Flash` | `low`, `medium`, `high`, `xhigh`, `max` | First reviewed Medium to High retry, subject to provider access and verification. |

The Flash probe selected Medium and then High before sending one prompt. ACP confirmed both selections. Both requests in that turn reached the loopback endpoint with `output_config.effort` set to `high` and adaptive thinking enabled. The reloaded session retained High. This verified outgoing request construction only. No prompt ran at Medium in that probe.

Re-read [ACP config options](https://agentclientprotocol.com/protocol/session-config-options) after selecting a model. [MiniMax's compatibility guide](https://platform.minimax.io/docs/api-reference/text-anthropic-api) distinguishes M3's thinking toggle from adjustable effort on M3.1 Flash. Never translate `thinking` to High or silently drop a delegated range. Reject an unsupported selection before prompting. Preserve the request, the harness response and any independent provider evidence separately. Do not save reasoning text.

## Proposed control flow

```mermaid
flowchart LR
    R[Desktop reviewer] <-->|Assign, launch, inspect, cancel, review| M[Coordinator MCP]
    M <-->|Scope and decisions| B[(SQLite board)]
    B <-->|Launch request, lease and status| L[Local runner]
    L <-->|ACP over stdio| O[OpenCode process]
    O <-->|Model requests| P[MiniMax]
    O <-->|Worker tools over stdio| W[Attempt-specific MCP server]
    W <-->|Claim, progress, blocker, report| B
```

1. **Authorize the attempt.** The assigned reviewer chooses a fixed local profile. Coordinator validates the task, reviewer, effort policy, workspace and explicit launch authority. Give the Worker a board UUID and map it to OpenCode's opaque `ses_` ID. Keep the mapping separate from the [Desktop thread lookup](../../src/server.ts). Strip inherited `CODEX_THREAD_ID`. Neither an ACP ID nor a model response grants board authority.
2. **Start once.** Begin with a foreground runner on a disposable board. A reviewer-only MCP action records a launch request and returns a run ID. A runner leases the request, starts an allowlisted executable with fixed arguments and records the ACP session before prompting. Repeating the same request returns its existing run. After an uncertain send, inspect the session and board before authorizing another turn. A lease alone cannot guarantee a single external send.
3. **Confine the Worker.** Use one OpenCode process and private profile per attempt. Supply a dedicated stdio MCP server via `session/new` with authority tied to the current Worker and attempt. Derive identity outside the prompt. Reject expired, superseded or cross-attempt actions inside the store transaction. Deny unrelated tools, shell, external paths, subagents and permission requests by default. A worktree isolates changes but cannot enforce filesystem access by itself.
4. **Monitor.** Store bounded status changes, last activity, tool kind and outcome, optional usage and final stop reason. Drop raw tool input, output, reasoning and credentials. Let the board show these alongside the existing attempt. Stream updates to the runner without waking the reviewer for every token. Blockers and reports use the [existing reviewer inbox](../architectur.md#returning-a-result-to-an-idle-reviewer).
5. **Reconcile.** A prompt can end without a report or disconnect after the report commits. Check the current attempt and receipt before taking action. On cancellation, stop permission requests, cancel the prompt, confirm process shutdown and inspect partial effects. Use [existing recovery rules](../architectur.md#recovery-and-competing-updates) when uncertain. Never treat replayed session history as new Worker actions.
6. **Review.** Preserve the current reviewer, acceptance checks and [managed integration](../architectur.md#isolate-edits-and-integrate-the-result). A reviewed retry creates a new attempt with its own launch authorization. The Worker cannot accept or integrate its own work.

The separate runner gives an active Worker a lifetime independent of a Desktop MCP connection. The first implementation can run manually alongside the pilot. A background service can wait until reconnect and interruption tests pass.

## Protocol references

[OpenCode ACP](https://opencode.ai/docs/cli/acp/) documents process startup, model configuration, permissions and MCP injection. Current documentation describes newer behavior too. The local handshake and probes above establish the observed subset for 1.18.18. [ACP session setup](https://agentclientprotocol.com/protocol/session-setup) covers replay and resume. [ACP prompt turns](https://agentclientprotocol.com/protocol/prompt-turn) covers updates, permission requests, stop reasons and cancellation.
