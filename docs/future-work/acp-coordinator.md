# A local Coordinator driven through ACP

**Future proposal · Unscheduled** · 22 December 2026 · [Research index](README.md)

Could a local service start the next review turn through an Agent Client Protocol (ACP) session when a report needs attention? The user agreed to preserve this option while [Stage 15](../plans/stage-15-local-mcp-events.md) tests whether Codex Desktop can wake its own reviewer.

## What we can reuse

The [Stage 6H trials](../reports/stage-6h-acp-adapters.md#harness-checks) used real OpenCode with scripted model responses. Our [ACP client](../../src/acp-stdio.ts) can send a prompt and observe a turn. Today the [Worker server](../../src/acp-worker.ts) scopes tools to one attempt. A Coordinator would need a separate reviewer identity and authorized inbox access. Keep the Worker grants unchanged.

The [runner](../../src/acp.ts) waits 500 ms between empty job checks. The [Desktop reminder loop](../../src/cli.ts) checks the reviewer inbox every two seconds. These loops serve different jobs. ACP gives us a way to start a turn once we know work is due. It leaves the [service](persistent-coordinator-service.md) responsible for detecting that work and recovering missed reviews. A local agent still needs the Mac online.

## When to revisit

Revisit if Desktop cannot reliably wake a reviewer and a project needs unattended local review, or if a project needs a different reviewer harness. First compare the cost of keeping the dispatcher with operating an ACP reviewer.

For a small experiment, give one isolated OpenCode reviewer a scripted provider and read-only access to a disposable inbox. Trigger one fixed inbox prompt after a synthetic report commits. Interrupt the session and check that recovery finds the pending report while another board stays private. Measure extra processes, polls and turns. A successful read would establish delivery only. Delegation, review decisions, provider authorization and restart safety would still need separate evidence.
