# How other agent frameworks run Workers and recover replies

**Research · Future proposal · Unscheduled** · 22 December 2026 · [Research index](README.md)

**What could we simplify without losing the ability to verify work after an interruption?** HAPI offers the closest example of a leader delegating to independent sessions. Paperclip shows how one system can use several execution protocols. Agent Relay and CoralOS illustrate two ways to reach a waiting agent.

The user chose to preserve the research and pause implementation. We reviewed public documentation, source and tests. We did not install these frameworks, run their tests or compare their performance. Source links for HAPI and Paperclip point to the revisions reviewed. Product documentation can change.

## Who waits for the Worker?

| Framework | Documented externally | What the signal establishes |
| --- | --- | --- |
| [HAPI](https://hapi.run/docs/guide/peer-sessions) | The caller or hub waits for a peer and posts the outcome back to the caller. | A reply or failure notice reached the parent session. The leader still needs to check the evidence. |
| [Paperclip](https://docs.paperclip.ing/reference/api/agents/) | An issue with an active run can have a new wake-up deferred or combined with existing work. | The scheduler has accounted for the wake-up. Check the run and issue for the result. |
| [Agent Relay](https://dev.agentrelay.com/docs/architecture) | A node acknowledges sequenced deliveries per agent. The engine can replay unacknowledged messages after reconnection. Dashboards use a separate observer stream. | The receiving provider acknowledged delivery. Task acceptance is a separate decision. |
| [CoralOS](https://docs.coralos.ai/concepts/coordination) | An agent can wait through MCP for a mention, a matching message or a particular sender. | A waiting call can resume when its condition matches. Recovery after the caller exits remains unverified. |

**Verified locally.** In our [combined reviewer restart](acp-coordinator.md#combined-reviewer-restart), a replacement recovered a committed decision even when the tool response had been lost. A separate unresolved model request still required a hold. Checking before dispatch preserved both remaining reminder retries. The model responses and provider receipts were scripted.

## HAPI has two ways to collect a reply

The [group leader skill](https://github.com/tiann/hapi/blob/9f778c86f443a5c3329d781e57b13455a1ce47e0/skills/hapi-group-leader/SKILL.md) delegates through `spawn_peer`, recommends worktrees for concurrent edits and asks for decisions, results and evidence. The leader can discover sessions with `list_peers` and `search_peers`, inspect them with `inspect_peer` and send corrections with `ping_peer`. A spawn can specify a machine, agent, model, effort and permission mode. [Peer session guide](https://hapi.run/docs/guide/peer-sessions)

The skill uses `waitForReply: true`. Ordinarily the calling session's process watches the peer. The leader can end its turn, but if its process exits the reply may remain only in the peer's history. With `replyVia: "hub"`, the [SQLite-backed hub](https://github.com/tiann/hapi/blob/9f778c86f443a5c3329d781e57b13455a1ce47e0/hub/README.md) owns the wait and can wake an inactive parent. Check the tool result for a fallback to caller-managed waiting if the hub declines the receipt. Pi uses the hub even for ordinary reply waits.

The most useful detail is how the hub handles a crash between posting a reply and recording delivery. Its [receipt service](https://github.com/tiann/hapi/blob/9f778c86f443a5c3329d781e57b13455a1ce47e0/hub/src/sync/sessionReceiptService.ts#L351) looks up a stable message ID in the parent's history. The [recovery tests](https://github.com/tiann/hapi/blob/9f778c86f443a5c3329d781e57b13455a1ce47e0/hub/src/sync/sessionReceiptService.test.ts#L1087) cover both outcomes.

```mermaid
flowchart TD
    R[Hub restarts during delivery] --> Q{Does the parent have the receipt message ID?}
    Q -->|Present| D[Record delivery without reposting]
    Q -->|Absent| T[Release the receipt for another delivery attempt]
```

**Implication for Coordinator.** HAPI can check the receiving message store. Our [Desktop queue sender](../../src/dispatcher.ts) provides no equivalent lookup. An unavailable lookup leaves delivery uncertain. Keep the [assignment receipt](../../src/desktop-delivery.ts), Worker claim, reviewer decision and provider charge separate. Even a confirmed reply cannot settle all four.

## Which protocol runs the agent?

The [HAPI agent guide](https://hapi.run/docs/guide/agents) and [Paperclip Runner guide](https://docs.paperclip.ing/reference/adapters/paperclip-runner/) describe different routes. Paperclip labels its Runner experimental while selecting it by default for new Codex and OpenCode agents on supported local Macs. Existing agents can retain legacy adapters. Check the actual machine and saved adapter before drawing conclusions.

| Harness | HAPI | Paperclip legacy adapter | Paperclip Runner |
| --- | --- | --- | --- |
| Codex | Native App Server | [ACP by default, CLI selectable](https://github.com/paperclipai/paperclip/blob/53a000759582b3345f7909de379115b64253552f/packages/adapters/codex-local/src/index.ts) | Native App Server |
| OpenCode | ACP over stdio | [CLI with JSON output](https://github.com/paperclipai/paperclip/blob/53a000759582b3345f7909de379115b64253552f/packages/adapters/opencode-local/src/server/execute.ts) | Native OpenCode server |
| Antigravity | ACP on supported versions | Not assessed | ACP |
| Cursor, Copilot and Kimi | ACP | Not assessed | ACP |

Paperclip's legacy [Codex dependency](https://github.com/paperclipai/paperclip/blob/53a000759582b3345f7909de379115b64253552f/packages/adapters/codex-local/package.json) is [codex-acp](https://github.com/agentclientprotocol/codex-acp), which itself starts Codex App Server. Its [Gemini CLI adapter](https://github.com/paperclipai/paperclip/blob/53a000759582b3345f7909de379115b64253552f/packages/adapters/gemini-local/src/index.ts) is a separate ACP integration from Antigravity. Agent Relay's [ACP bridge](https://github.com/AgentWorkforce/agent-relay-acp-bridge) works in the other direction, exposing Relay agents to ACP clients. We did not verify a native ACP execution path in CoralOS.

Keep the choice of harness separate from where it runs. Paperclip documents SSH execution and [Modal sandboxes](https://docs.paperclip.ing/reference/adapters/modal/). CoralOS groups agents in sessions with [budgets and expiration](https://docs.coralos.ai/guides/quickstart). A remote runner on our own machine does not establish support for launching OpenAI-hosted Codex Cloud Workers. HAPI's [experimental macOS bridge](https://hapi.run/docs/guide/codex-shared-sessions) requires explicit setup and excludes cloud ChatGPT chats.

## When to revisit

**Director suggestion.** If session management becomes a recurring burden, trace one HAPI assignment from spawn to recovery before considering an optional execution backend. Coordinator would retain the board, scoped grants, review and integration. The open question is whether HAPI could remove enough session management to justify another hub and message history.

```mermaid
flowchart LR
    C[Coordinator] -->|Assign and review| B[(Coordinator board)]
    C -.->|Proposed launch| H[HAPI hub]
    H --> L[Local runner]
    H --> R[Remote runner]
    L --> W[Worker session]
    R --> X[Worker session]
    W -.->|Scoped MCP report| B
    X -.->|Scoped MCP report| B
```

**Unverified.** Can each session receive only its authorized tools, preserve the assigned workspace and permissions, and return one report without competing wake-ups? HAPI documents an auto-approval default for peer spawns. Any trial would need explicit permission settings and an isolated namespace.

If [OpenCode stalls](acp-coordinator.md#live-resource-observation) recur, compare ACP and the native server with the same scripted workload, deadlines and memory measurements. The earlier stall has no established cause. A protocol change has no demonstrated benefit yet. For idle Desktop wake-ups, keep [MCP Events](mcp-events.md) separate from experiments that hold an MCP call open.
