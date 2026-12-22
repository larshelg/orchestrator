# MCP Events and reviewer wake-ups

**Research · [Local trial blocked at 15.1](../plans/stage-15-local-mcp-events.md) · Cloud trial unscheduled** · 22 December 2026 · [Research index](README.md)

**Can an idle reviewer resume its existing conversation when a Worker reports, with fewer moving parts than our current dispatcher?** Keep the dispatcher for now. We proved filtered delivery between two SDK processes. The [bundled Desktop app-server](../plans/stage-15-local-mcp-events.md#151-host-subscription-test) rejected the local subscription before delivery.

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

The dashed path is an alternative to test in isolation. Sending both reminders to the same reviewer could cause duplicate turns. Each local stdio process has its own memory. A Worker process emitting an event cannot by itself notify a subscriber attached to a different process. A [persistent service](persistent-coordinator-service.md#what-must-commit-together) could read committed inbox changes, but if it must poll SQLite we may only have moved the poll.

## Delivery profiles

**Documented externally.** [MCP Events](https://modelcontextprotocol.io/extensions/events/overview) is the Beta extension `io.modelcontextprotocol/events` under final SEP-3415. [The specification](https://github.com/modelcontextprotocol/ext-events/tree/main/specification/beta/events) defines discovery with `events/list`, subscription filters and payload schemas. Check the delivery modes each event offers.

| Mode | How delivery starts | Relevance |
| --- | --- | --- |
| Poll | The client calls `events/poll` on an interval. | Straightforward for a custom client. Retains polling. |
| Push | The client holds `events/stream` open. | Candidate for local stdio when the host subscribes and stays available. |
| Webhook | `events/subscribe` registers a verified HTTPS callback. `events/unsubscribe` removes it. | [ChatGPT plugins](https://developers.openai.com/plugins/build/mcp-events) use this mode in eligible cloud tasks and dots. |

ChatGPT supports Streamable HTTP with `initialize` and MCP 2.0 HTTP with `server/discover`. Its documented profile omits poll, push and the extension's gap and termination notices. A webhook success confirms receipt. Processing is asynchronous and several events can become one run. Check the inbox on resumption even if the payload names a single item.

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

**Cloud host.** A [private tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) can carry incoming MCP calls. Webhooks travel outward from our server. We have yet to verify subscription support through that route or the identity available in private mode. Follow [OpenAI's event guide](https://developers.openai.com/plugins/build/mcp-events) for authenticated discovery, subscription storage, expiry and renewal, callback verification, HTTPS destination checks and Standard Webhooks signatures. Recheck access before delivery. Keep secrets and message bodies out of events. Use an opaque reference and retrieve details through authorized tools.

## Two independent experiments

**A · Local.** [Stage 15](../plans/stage-15-local-mcp-events.md) records the host restriction and acceptance criteria. Run the idle conversation test only once the host accepts a local subscription.

**Proposed B · Cloud.** If [native cloud delegation](cloud-coordinator.md#first-experiment) leaves a wake-up gap, test a synthetic `coordinator.test` event on a disposable private plugin. Rescan and check event visibility before attempting subscription. Verify the account, challenge, signed delivery, expected turn, filter rejection, restart, expiry, revocation and unsubscribe. Restore any temporary registration. Stop before real board access if the subscriber cannot be identified.

Only pursue a change if it removes an existing operational step or enables a needed workflow with comparable recovery. For an open Mission Control panel, separately evaluate ordinary resource notifications or refresh without starting a reasoning turn.
