---
id: "15"
title: Local MCP Events for reviewer wake-ups
status: blocked
owner: director
depends_on: []
current_phase: "15.1"
---

# Stage 15 · Local MCP Events for reviewer wake-ups

**Stopped at 15.1 · 22 December 2026.** The [bundled app-server rejected both local subscriptions](#151-host-subscription-test). Keep the dispatcher. Revisit 15.1 when Desktop supports Events subscriptions to third-party stdio servers. Leave 15.2 and 15.3 pending.

## Objective and scope

Can a Worker report wake the right idle Coordinator on this Mac without running our reviewer reminder loop? Test the smallest uncertain step first. A clear reason to keep the current dispatcher is a useful outcome.

The recipient is a local Codex Desktop chat. Use synthetic work on a disposable board. Compare a local store write, a real OpenCode Worker with scripted model responses and a simulated cloud gateway write. Only Desktop needs to subscribe. Leave [Worker assignments and blocker replies](../findings.md#assignment-delivery-and-review-reminders), the ACP runner, cloud access and Mission Control unchanged. An [ACP-driven Coordinator](../future-work/acp-coordinator.md) is a separate proposal.

## Acceptance criteria

Recommend replacing the reviewer reminder path only if all three conditions hold.

1. An ordinary third-party stdio server can wake the intended idle Desktop conversation. The reviewer reads its authorized inbox without a manual relay.
2. Each of the three report sources wakes that reviewer after commit. Missed or repeated events and interrupted turns leave no stranded reports or duplicate decisions.
3. The change removes an operational step or recurring work without adding another poller, always-on bridge or weaker recovery. Count any dispatcher still needed for Worker delivery.

Keep the current release and dispatcher throughout. The stage ends with a recommendation. Product changes and rollout require a separate decision.

## Findings and proposed design

The [SDK experiment](../future-work/mcp-events.md#sdk-experiment) proved filtered push over stdio and exposed a replay boundary. Check [protocol negotiation and host eligibility](../findings.md#mcp-events-discovery) before interpreting silence.

Today the [reviewer loop](../../src/cli.ts) checks SQLite every two seconds. The [dispatcher](../../src/dispatcher.ts) groups reminders and queues “Check your Coordinator inbox.” The [team dispatcher](../../src/desktop-delivery.ts) also calls that reviewer path. Disable both sources of reviewer prompts in the event fixture. Run the baseline separately.

Use one event, `review.required`, carrying only an opaque reference. The fixed instruction belongs to the authorized subscription. SQLite owns pending work and decisions. Recheck access on delivery and on `get_inbox`. Receiving an event or advancing a cursor never acknowledges a report.

## Decision history

| Date | Decision or proposal | Reason and effect on the plan | Source or approver |
| --- | --- | --- | --- |
| 22 December 2026 | Propose a local reviewer trial first | Establish Desktop support before building a database integration. Keep [overnight hosting](../future-work/cloud-coordinator.md) independent. | User requested local stage planning. Trial scope pending approval. |
| 22 December 2026 | Add a real OpenCode Worker to 15.2 with a scripted provider | Exercise our existing ACP and Worker MCP path once Desktop wake-up works. Keep the receiving role fixed. | User agreed to the plan amendment and to defer an ACP-driven reviewer. |
| 22 December 2026 | Execute 15.1 only | Test the bundled runtime in isolation before creating a visible chat. | User authorized model-free test threads and one Desktop setup prompt with event-triggered turns if subscription was available. |
| 22 December 2026 | Move 15.1 from in progress to blocked | The host rejected a connected local server before forwarding the subscription. No workaround or later phase. | Director applied the 15.1 stop condition. |

## Development checklist

### 15.1 Can Desktop wake one idle chat?

- [x] Validate one synthetic stdio server against the SDK as a positive control. Record the target Desktop build, supported configuration and negotiated protocol. Use a disposable profile with no production board or global changes. [Control and runtime evidence](#151-host-subscription-test)
- [ ] With direct permission for one new local Desktop chat and the test turns, ask it to monitor the synthetic event. Trace discovery (`events/list`) and push subscription (`events/stream`). Let the setup turn finish with no tool call pending. Emit a nonmatching event, then a matching one. Record event receipt, a new turn in the same chat and a scoped test inbox read separately. Only the match should wake it. Use a fixed observation window and record its duration. No queue, hook, timer-driven prompt or user nudge.

**Stop here if native wake-up is missing.** Identify the last observed step. Distinguish confirmed incompatibility from a setup error or timeout. Record what would justify a repeat, remove the fixture and keep the dispatcher. A CLI result, tool discovery or notification during an active turn cannot pass this check. [Why the chat check remains open](#151-host-subscription-test)

### 15.2 Can a separate writer wake the right reviewer?

- [ ] Only after 15.1 passes, trace how the subscriber learns of a commit in another process. Stop if it requires moving our polling loop elsewhere. Use two connections to one disposable SQLite file. Commit a report through the normal store path in one process and observe the intended reviewer read it through the other.
- [ ] Reuse the [scripted OpenCode replay](../../scripts/acp-replay.mjs) setup for one text assignment. Run real OpenCode through ACP with a private profile, scripted provider responses and no account credentials. Have it call `complete_task` through the [scoped Worker MCP server](../../src/acp-worker.ts). Replace the replay's scripted reviewer with the idle Desktop subscriber. Match the committed message ID to the inbox read in the resumed chat. Record [harness shutdown](../findings.md#worker-completion-and-harness-shutdown) separately. Neither a turn ending nor a provider response proves delivery.
- [ ] Repeat with a synthetic gateway writer. Confirm the same reviewer reads the committed report. This covers only the local boundary for cloud reports. No tunnel or cloud session.
- [ ] Check rollback, another reviewer's report and revoked access. Confirm no unauthorized wake or read.

### 15.3 Is it simpler and equally reliable?

- [ ] Compare separate runs against [Stage 10.5](../reports/stage-10-5-reminders.md#four-chat-repeat). Group staggered reports, avoid redundant turns during active review and recover an interrupted review without another report. Compare with the observed 120-second retry.
- [ ] Disconnect and restart the subscriber. Exercise [duplicate replay and a missing cursor](../findings.md#mcp-events-replay). Independently check the board for one decision per report, correct acknowledgments and an empty inbox after recovery.
- [ ] Compare setup steps, processes, idle database reads, time to first review, extra turns and recovery time. Name exactly what could be removed and what must remain. Record cleanup and recommend adoption, deferral or keeping the current design.

## Evidence

### 22 December 2026 · Prior evidence and local inventory

At `7133eb2`, `codex --version` returned `0.177.4`. The CLI listed `mcp_2026_07_28` and `codex_apps_mcp_2026_07_28` as under development and disabled. These settings do not establish Desktop behavior. The earlier [SDK 2.6.0 test](../future-work/mcp-events.md#sdk-experiment) used a scripted client. The installed Coordinator build `12f8e8f77329` advertised no Events extension. At that point no native wake-up trial had run.

### 15.1 Host subscription test

**22 December 2026 · Confirmed restriction on this build.** Codex Desktop in ChatGPT.app 26.1215.40051 (44273), macOS 26.6.2 arm64. The Director session's `CODEX_VERSION`, `$CODEX_APP_RUNTIME_CLI_PATH --version` and the isolated app-server handshake all identified `0.179.0-alpha.5.1`.

**Positive control.** On Node 26.7.0, a temporary SDK 2.6.0 stdio server exposed an emit-only `review.required` with an opaque reference and a read-only `get_inbox` scoped to synthetic project A. The SDK client used automatic negotiation and forced push. The trace showed `server/discover` at `2026-07-28`, `events/list`, `events/stream` and an active subscription for A. The filter rejected B and the client received nothing for one second. A then produced one notification. The B inbox call failed validation and A returned exactly the received reference. The client cancelled the stream.

**Host test.** Use the bundled binary's `app-server generate-ts --experimental` bindings and `app-server --stdio --strict-config`. Each run used a fresh temporary home and an ephemeral read-only thread with zero turns in the same disposable project directory. Register only `[mcp_servers.stage15]` with Node and the same fixture. Initialize with `experimentalApi: true`, start the thread and request full `mcpServerStatus/list` for that thread and server. Call `mcpServer/event/stream/start` with its thread ID, server `stage15`, a fresh subscription UUID, name `review.required` and arguments `{"project":"A"}`.

| Disposable configuration | Last successful observation | Stream start |
| --- | --- | --- |
| Default features | Idle thread, connected server, `2026-07-28`, `io.modelcontextprotocol/events` and `get_inbox` visible | JSON-RPC `-32600` |
| `[features] mcp_2026_07_28 = true` verified with `experimentalFeature/list` | Same result with the hosted Apps flag still off | JSON-RPC `-32600` |

Both replies said **“MCP event subscriptions are only supported for hosted apps”**. The server saw discovery, tool listing and resource inventory requests. Neither run reached `events/list` or `events/stream`. The [versioned request handler](https://github.com/openai/codex/blob/rust-v0.179.0-alpha.5.1/codex-rs/app-server/src/request_processors/mcp_event_stream.rs#L40-L52) rejects other server names before parsing the thread ID. The [connection manager](https://github.com/openai/codex/blob/rust-v0.179.0-alpha.5.1/codex-rs/codex-mcp/src/connection_manager.rs#L730-L750) prepares the stream connection only for host-owned Apps. Both isolated starts also logged a failed Responses WebSocket connection. No model turn was requested. The local subscription rejection precedes authentication and delivery.

**Limits and cleanup.** The explicit rejection stopped the trial before a sidebar chat or setup message. There was no Desktop observation window. Event receipt, nonmatching silence, a resumed turn and its inbox read remain untested in the UI. The one-second interval belongs only to the SDK control. No conclusion about hosted apps or other builds. Both app-servers exited cleanly. All four fixture processes were gone and the temporary profiles, traces and scripts were removed. No live board, dispatcher, global settings or release changes.

**Recommendation.** Keep the existing reviewer reminders. This build cannot subscribe to a third-party stdio server through its native Events path, so no operational step can be removed. Repeat the subscription check after an explicit change to third-party support. If it succeeds, obtain fresh chat authorization and run the idle test above with fixed windows before considering 15.2.
