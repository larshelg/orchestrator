# MCP Events and reviewer wake-ups

**Research · [Local trial blocked at 15.1](../plans/stage-15-local-mcp-events.md) · [Hosted comparison complete in 15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison)** · 22 December 2026 · [Research index](README.md)

**Can an idle reviewer resume its existing conversation when a Worker reports, with fewer moving parts than our current dispatcher?** A hosted dot handled two jobs without a separate reviewer dispatcher. The Mac listener still handled retries. The installed release uses the dispatcher for Desktop delivery. The [bundled Desktop app-server](../plans/stage-15-local-mcp-events.md#151-host-subscription-test) rejected a local subscription before delivery.

**User decision · 22 December 2026.** Follow the [hosted dot architecture](../architectur.md#coordinator-delivery) for new coordination work. [Stage 16.7](../reports/stage-16-event-driven-coordinator.md#167--retire-the-standalone-dispatcher) targets removal of the standalone dispatcher using the existing Desktop queue for local teams. The local subscription experiment remains blocked independently.

## Current behavior

The [reviewer loop](../../src/cli.ts) checks every two seconds. The [dispatcher](../../src/dispatcher.ts) groups outstanding inbox items, checks busy state, leases delivery and sends a fixed reminder through `codex queue`. It retries when acknowledgment is missing. [Stage 10.5](../reports/stage-10-5-reminders.md#four-chat-repeat) demonstrated recovery after an interrupted review. [Assignment delivery](../../src/desktop-delivery.ts) has separate receipts and authorization.

```mermaid
flowchart LR
    W[Worker report] --> B[(SQLite inbox and delivery state)]
    B --> D[Current dispatcher]
    D -->|Fixed reminder| R[Reviewer chat]
    B -.->|Proposed committed change reader| E[MCP Events]
    E -.->|review.required| H[Subscribed host]
    H -.->|Resume intended chat| R
    R -->|Read inbox and record decision| B
```

The dashed path shows the blocked local subscription experiment. The [hosted dot pilot](#two-independent-experiments) used a webhook and native cloud callbacks. Sending both reminders to the same reviewer could cause duplicate turns. Each local stdio process has its own memory. A Worker process emitting an event cannot by itself notify a subscriber attached to a different process. A [persistent service](persistent-coordinator-service.md#what-must-commit-together) could read committed inbox changes, but if it must poll SQLite we may only have moved the poll.

## Delivery profiles

**Documented externally.** [MCP Events](https://modelcontextprotocol.io/extensions/events/overview) is the Beta extension `io.modelcontextprotocol/events` under final SEP-3415. [The specification](https://github.com/modelcontextprotocol/ext-events/tree/main/specification/beta/events) defines discovery with `events/list`, subscription filters and payload schemas. Check the delivery modes each event offers.

| Mode | How delivery starts | Relevance |
| --- | --- | --- |
| Poll | The client calls `events/poll` on an interval. | Straightforward for a custom client. Retains polling. |
| Push | The client holds `events/stream` open. | Candidate for local stdio when the host subscribes and stays available. |
| Webhook | `events/subscribe` registers a verified HTTPS callback. `events/unsubscribe` removes it. | [ChatGPT plugins](https://developers.openai.com/plugins/build/mcp-events) use this mode in eligible cloud tasks and dots. |

ChatGPT supports Streamable HTTP with `initialize` and MCP 2.0 HTTP with `server/discover`. Its documented profile omits poll, push and the extension's gap and termination notices. A webhook success confirms receipt. Processing is asynchronous and several events can become one run. Check the inbox on resumption even if the payload names a single item.

## What Sofia demonstrated

**Verified in a separate project.** The Sofia Tunnel operator log for 13 December 2026 records a Cloud Work conversation watching `shot.delegated` through a private plugin. In the persistent trial, one subscription covered two fictional assignments. ChatGPT claimed them 20 and 23 seconds after webhook acceptance and saved both proposals without an extra user message or approval click. The local listener stopped between assignments. The second waited offline and was delivered after restart. The trial ended with two distinct receipts, four tool calls and one unsubscribe.

The local trial worker checked for deliveries every second. The conversation did not have to keep asking for work. This is evidence for cloud wake-up and recovery in that fixture. Dot availability, Coordinator reviewer authorization and a net reduction in polling are still open. The source is in the separate Sofia checkout under `mcp/skybridge/docs/video-board-operators.md` (Persistent Cloud planning trial) and `mcp/skybridge/studio/operator.ts`.

## One event for the reviewer

**Proposed.** A hosted reviewer could watch `coordinator.attention_required` for one authorized queue. An approved objective, a report ready for review, failure, blocker, question or approval request can require attention. A routine start or progress update stays on the board. Keep the payload to an opaque reference. The subscription instruction asks the reviewer to read its full authorized inbox, reconcile the objective and act within the approved scope.

```mermaid
sequenceDiagram
    participant D as Dot
    participant M as Coordinator MCP
    participant B as SQLite board
    participant W as Worker
    D->>M: Subscribe to one authorized queue
    Note over D: Setup turn ends
    W->>M: Submit scoped report
    M->>B: Commit report and pending delivery
    M-->>D: Signed attention event via ChatGPT
    Note over D: Host starts a new turn if eligible
    D->>M: Read inbox and objective
    M->>B: Check grants, attempts and outstanding receipts
    M-->>D: Return current authorized work
    D->>M: Record a verified decision or escalate
    M->>B: Commit decision and acknowledgement
```

Treat the webhook as a prompt to look. Recheck permissions before publishing and reading. Group simultaneous reports, tolerate duplicate events and recover unfinished reviews even when no later report arrives. [The restart rehearsal](acp-coordinator.md#combined-reviewer-restart) showed why an uncertain provider request should block automatic retries before consuming a reminder.

**Why leave MCP Tasks out initially?** The [Tasks extension](https://tasks.extensions.modelcontextprotocol.io/specification/2026-07-28/tasks) lets a client track an asynchronous tool call with `tasks/get` and optionally listen for `notifications/tasks` through `subscriptions/listen`. That subscription follows known task IDs. Starting a new reasoning turn still depends on the host. Coordinator already records attempts, evidence and pending decisions. Revisit Tasks if a client needs interoperable long-running tool results.

## SDK experiment

**Verified locally** on Node 26.7.0 with `@modelcontextprotocol/client` and `@modelcontextprotocol/server` 2.6.0. A temporary Node client launched a synthetic server over stdio. The server used `serveStdio`, `EventsExtension` and an emit-only `review.required` event filtered by project. The client used `EventsClientExtension`. Neither process contacted a model or used a live board.

| Check | Observed |
| --- | --- |
| Default client negotiation | `supported` was false. |
| Same extension with `versionNegotiation: { mode: "auto" }` | Discovery returned poll and push. The client selected push. |
| Subscribe to A, emit event 1 for B and 2 for A | The first event received was 2. |
| Save cursor while handling 2, cancel, emit 3 and resubscribe with that cursor | The resumed stream yielded 2 again, then 3. |
| Request the next item after processing 2, save the advanced cursor and repeat | The resumed stream started at 3. |
| Probe installed Coordinator `12f8e8f77329` with automatic negotiation and an in-memory board | Tools and resources advertised list changes. Events support was false. |

The SDK's [server extension](https://www.npmjs.com/package/@modelcontextprotocol/server/v/2.6.0) requires protocol revision `2026-07-28` or later. This is a version-specific SDK constraint. The [client](https://www.npmjs.com/package/@modelcontextprotocol/client/v/2.6.0) advances the safe cursor when the iterator asks for the next item. The synthetic server stayed alive during resubscription. Process restart, network outages and delivery to a Desktop chat remain untested.

**Design implication.** Record the effect durably before advancing the cursor. Deduplicate by subscription and stable event ID. Replay is optional and webhook ordering can vary. On a gap or a missing cursor, reconcile outstanding inbox items. Time-based retries still matter when no new event arrives. A wake grants no new authority and never counts as a Worker claim, review or acknowledgment.

## What remains uncertain

**Local host.** In [Codex CLI 0.177.4](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/codex-mcp/src/connection_manager.rs), the inspected event stream setup is conditional on `is_host_owned_codex_apps`. [Agent Tincan](https://github.com/mvanhorn/agent-tincan/blob/main/docs/adapters/codex.md) describes third-party CLI push support. Neither establishes that a custom local server can wake a Codex Desktop conversation. The [Stage 14 discovery issue](../reports/stage-14-director-observation.md#startup-discovery) illustrates why SDK behavior alone is insufficient.

**Cloud host.** A [private tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) can carry incoming MCP calls. Webhooks travel outward from our server. Coordinator still needs to verify the subscribing dot's identity and scope. Follow [OpenAI's event guide](https://developers.openai.com/plugins/build/mcp-events) for authenticated discovery, subscription storage, expiry and renewal, callback verification, HTTPS destination checks and Standard Webhooks signatures. Keep secrets and message bodies out of events.

## Two independent experiments

**A · Local.** [Stage 15](../plans/stage-15-local-mcp-events.md) records the host restriction and acceptance criteria. Run the idle conversation test only once the host accepts a local subscription.

**B · Cloud.** [Stage 15B.1](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b1-event-probe) woke the intended dot through Coordinator Probe Cloud. It read the exact synthetic reference once and unsubscribed. The measured delay from webhook acceptance to tool call was 82.507 seconds. This establishes the hosted route on this account. In [15B.2](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b2-private-handoff) Buddy made two correct decisions on a disposable board. [15B.3](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b3-local-supervision) verified a launch and later review on one watch with real OpenCode and scripted model responses.

[15B.4](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b4-mixed-team) used one launch event and four native task callbacks on the successful repeat. The dot handled the correction without a Director relay.

[15B.5](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b5-recovery) brought the dot back after two interrupted reviews through one subscription. The Mac listener reused the dispatcher's SQLite records and sent a new wake at each retry deadline. No separate reviewer watcher or recurring board scan ran in this controlled test. The listener stayed up throughout the tunnel interruption. Check [outstanding decisions at grant expiry](../findings.md#mcp-events-replay). Restarting the whole gateway and recovering a lost native callback remain open.

[15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) compared the same mixed assignment with a local reviewer and Buddy. Two launch events and one recovery event shared a watch. Eight native callbacks carried the ordinary task replies. The local control used five Director relays after cloud task creation. Neither hosted job needed one. This removes a recurring operator step in the pilot. Local Desktop Worker delivery and long-running subscription renewal are separate concerns.

Only pursue a change if it removes an existing operational step or enables a needed workflow with comparable recovery. For an open Mission Control panel, separately evaluate ordinary resource notifications or refresh without starting a reasoning turn.
