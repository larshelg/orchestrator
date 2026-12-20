---
id: "6C"
title: Local OpenCode Workers over ACP
status: proposed
owner: director
depends_on: ["5E", "6B"]
current_phase: "6C.1"
---

# Stage 6C · Local OpenCode Workers over ACP

**20 December 2026 · Research and proposed design**

Coordinator 1.4.0 at `a20c34b`, schema 8, macOS, OpenCode 1.18.18, ACP protocol 1.

## Objective and scope

The [local Worker experiment](../roadmap.md#open-stages) asks whether a reviewer in Codex Desktop can assign work to OpenCode on the same Mac and follow it through review. The harness and workspace stay local. A real MiniMax request sends the prompt, model context, available tool descriptions and subsequent tool results to the provider. Use synthetic inputs first. No Codex Cloud Worker or tunnel is needed.

Keep the Coordinator and Orchestrator in Codex Desktop. Let the assigned reviewer launch and monitor a local OpenCode Worker through Coordinator MCP. Use disposable data throughout. This builds on [managed workspaces](../reports/stage-5e.md) and [reviewed reasoning changes](../reports/stage-6b.md).

## Acceptance criteria

**Pass when** the reviewer can follow the experiment without a Director relaying prompts. Require one launch per authorized request, no cross-attempt access, no duplicate decisions, accurate settings and a verified integration. Leave cloud execution and production activation out of this stage.

## Decision history

| Date | Decision or proposal | Reason | Source |
| --- | --- | --- | --- |
| 2026-12-20 | Limit the experiment to local OpenCode Workers and start with MiniMax. | Explore ACP launch and monitoring on this Mac while keeping cloud work separate. | User request |
| 2026-12-20 | Try M3 for reporting and M3.1 Flash for the reviewed retry. | Only Flash exposed both requested levels in the [local probe](#model-and-reasoning-choices). | Director recommendation |
| 2026-12-20 | Give a local runner control of the ACP process and reconcile cancellation against the board. | [Cancelling the prompt](#what-ran-on-the-mac) left the attempt running. The reviewer connection can also restart independently. | Proposed design |

## Development checklist

Tick each item when its checks pass and link the evidence beside it. The [local simulations](#what-ran-on-the-mac) are complete. The first live trial is 6C.1. Sending the synthetic task to MiniMax still awaits authorization.

### 6C.1 One real MiniMax Worker

- [ ] Launch one local OpenCode Worker through ACP on a disposable board. Select MiniMax M3 and confirm the harness settings before sending a synthetic assignment.
- [ ] Trace the session, attempt, reviewer, model, tool activity and stop reason. Count provider requests where observable, including auxiliary calls. Mark unavailable fields as unknown.
- [ ] Verify the answer independently and confirm that the scoped MCP tool delivers exactly one report to the assigned reviewer. Replay the review and confirm one decision.

### 6C.2 Coordinator launch, monitoring and recovery

- [ ] Implement reviewer controls to launch, inspect, message and stop a Worker through the local runner. Reject unauthorized launches and unsupported settings.
- [ ] Reconnect the reviewer during a turn and repeat the launch request. Verify that the same run stays visible and no second prompt is sent.
- [ ] Interrupt the runner after delivery and race cancellation against a late report. Reconcile the board and session before any replacement. Verify that replayed history creates no new activity or decisions.

### 6C.3 Concurrent OpenCode Workers

- [ ] Run two local OpenCode Workers concurrently in separate managed worktrees from one disposable repository base. Give each a separate profile, session and file scope.
- [ ] Test a denied file operation, a cross-attempt report and a stale submission. Confirm neither Worker can change the other's files or report on its behalf.
- [ ] Verify that each patch, report and activity history belongs to the correct attempt. Inspect both patches before retiring the worktrees.

### 6C.4 Mixed local team and reviewed retry

- [ ] Assign independent changes to one Codex Worker and one OpenCode Worker in separate managed worktrees. Have the reviewer coordinate both without the Director relaying prompts.
- [ ] Use MiniMax M3.1 Flash for a Medium attempt. Have the reviewer identify a specific gap and requeue at High. Verify both settings, preserve the first report and review the new attempt.
- [ ] Inspect both submissions, run checks on the combined candidate and verify the accepted integration in the disposable repository.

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
