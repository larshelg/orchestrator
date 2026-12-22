# Concord and Coordinator

**Future proposal · Unscheduled** · 22 December 2026 · [Research index](README.md)

**Which collaboration practices would help Coordinator deliver verified work with less human intervention?** Try a concise reviewer handoff first. Keep the current board as the single record of ownership and acceptance. Installing a second coordination system would introduce competing claims, histories and delivery routes.

## Comparison baseline

**Documented externally.** We read [Concord at `272de58`](https://github.com/Get-Concord-AI/concord-mcp/tree/272de58a3b30f0e49ca06468c1079a0296ee0d29), its [workflow tests](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/test/tools/workflow.test.ts) and the [23 guides](https://getconcord.ai/guides) grouped below. We did not install Concord, exercise its adapters or benchmark either product against the other. The package reported 0.29.1. [The changelog](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/CHANGELOG.md) marked attaching pending messages to tool responses as unreleased.

**Verified locally.** Coordinator `7133eb2`, build `12f8e8f77329`, schema 16. In the [Mission Control build](../reports/stage-13-mission-control.md#team-build), a Coordinator assigned two independent Workers, reviewed both submissions, verified a combined candidate and applied it once in a disposable copy. No Director relay was needed. That is the workflow to preserve.

| Decision | Concord | Coordinator |
| --- | --- | --- |
| Who directs work? | Independent agents or an external orchestrator use shared state. Adapters can wake existing sessions. | A Coordinator assigns directly or delegates to an Orchestrator. Desktop creation and messaging require authorization. ACP launches are scoped. |
| Who can communicate? | Agents can discover peers and exchange addressed prompts and replies. | [Direct supervisor relationships](../../src/store.ts) constrain ordinary mail. A Worker reports to its reviewer. |
| How are collisions handled? | [Overlap detection](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/src/domain/overlap.ts) compares files, directories, modules, domains and risk tags. Exact file checks can gate edits. | [Managed workspaces](../../test/workspaces.test.mjs) reserve owned paths, retain checkpoints and verify patch scope. Deliberate overlaps need an explicit decision. |
| Who accepts the outcome? | [Workflow handlers](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/src/tools/workflow.ts) record evidence and support review-ready, complete or closed outcomes. | A Worker cannot accept its own report. The reviewer decides. The owner applies a verified managed integration. See [authority and acceptance](../../SPEC.md#authority-and-acceptance). |
| What follows a session? | Task records, versioned transfers, evidence, generated Markdown and JSON exports. | SQLite retains attempts, evidence, decisions and receipts. Replacement access stays scoped to its assignment. |
| Where can people see progress? | CLI roster, terminal dashboard and adapter diagnostics. | Reviewer board, scoped Mission Control and [temporary Director observation](../operator.md#director-observation). |

## Interface and wake-ups

Concord groups actions under `start_work`, `inspect_work`, `update_work`, `transfer_work` and `finish_work`. Its handlers branch on operation, action and outcome. Coordinator's [role filter](../../src/desktop-catalog.ts) and [tool list](../../scripts/tools.json) yield 3 initial tools, 12 for a Desktop Worker, 30 for a Coordinator, 33 for an Orchestrator and 2 for a bound observer. The [cloud Worker list](../../scripts/cloud-tools.json) has 7. Compare schema bytes, incorrect calls and turns on the same objective before consolidating tools. A short menu can hide complex arguments.

| Harness | Concord delivery described by its maintainers | Implication for us |
| --- | --- | --- |
| [Codex](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/docs/codex.md) | A bridge can steer an active turn or start an idle one when its daemon owns the thread. Other sessions can fall back to hooks. | Verify the actual Desktop thread. A CLI demonstration alone cannot establish idle delivery there. |
| [OpenCode](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/docs/opencode.md) | A launcher can provide live delivery. Without it a session may need to read messages on a later call. | Record receiver capability separately from agent identity. |
| [Antigravity](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/docs/antigravity.md) | A one-shot background monitor can wake an idle session when the command completes. | Test stopping, rearming and duplicate handling before relying on a monitor. |

These approaches depend on harness behavior. See [MCP Events](mcp-events.md#what-remains-uncertain) for the separate question of native subscriptions.

## Local experiments

### Availability and reachability

**Verified locally.** With an in-memory Store, assign and claim a task, cancel it, then advance only the Store clock by 24 hours. Read `availableWorkerIds` after each change. The Worker was absent while occupied, present after cancellation and still present after the jump. [The roster query](../../src/board-page.ts) checks supervision, open attempts and ACP history. It does not probe a live receiver.

Concord's [delivery logic](https://github.com/Get-Concord-AI/concord-mcp/blob/272de58a3b30f0e49ca06468c1079a0296ee0d29/src/domain/delivery.ts) also checks receiver capability and expiry. The experiment simulated no Desktop process, so it cannot establish whether a particular chat was offline. [Our finding](../findings.md#worker-availability-and-reachability) explains what the board can safely report.

### Replacement handoff

**Verified locally.** In the [runnable Store example](../../.agents/skills/coordinator-director/references/experiment-guidelines.md#run-an-in-memory-store-experiment), a reviewer supplied partial evidence when recovering a stopped assignment. The replacement received the original criteria and an empty inbox. Reading the old attempt was denied. A subsequent reviewer message appeared in the new Worker's inbox.

```mermaid
sequenceDiagram
    participant A as First Worker
    participant R as Reviewer
    participant S as Store
    participant B as Replacement
    A->>S: Record progress
    R->>S: Confirm stop and record partial evidence
    R->>S: Assign a new attempt
    B->>S: Claim the new attempt
    S-->>B: Current criteria and scope
    R->>S: Send a scoped next step
    B->>S: Read inbox
    S-->>B: Reviewer note
```

The final message was scripted. No automatic wake, test execution, reduction in repeated work or transfer of private evidence was established. The [two handoff findings](../findings.md#replacement-worker-context) apply to this Store path. Checkpoint restoration remains a separate obligation.

## What the guides add

| Question | Guides | Application to Coordinator |
| --- | --- | --- |
| Who should run independently? | [Orchestration](https://getconcord.ai/guides/orchestrator-vs-coordination-for-coding-agents), [subagents](https://getconcord.ai/guides/claude-code-subagents-vs-parallel-sessions), [parallel work](https://getconcord.ai/guides/run-many-parallel-coding-agents), [multiple sessions](https://getconcord.ai/guides/multiple-claude-code-agents-same-repo) | Use independent sessions when work must survive its parent. Keep small investigations direct. |
| What can collide? | [Claims](https://getconcord.ai/guides/stop-ai-coding-agents-overwriting-each-other), [edit gates](https://getconcord.ai/guides/block-edits-to-claimed-files), [worktrees](https://getconcord.ai/guides/git-worktrees-for-ai-coding-agents), [shared services](https://getconcord.ai/guides/worktrees-shared-database-ports-agents), [conflicts](https://getconcord.ai/guides/prevent-ai-coding-agent-conflicts) | Separate test databases and ports first. Warn about a shared migration sequence or external account even across disjoint files. Reserve hard stops for demonstrable conflicts. |
| How do mixed clients collaborate? | [Setup](https://getconcord.ai/guides/add-mcp-server-for-agent-coordination), [Codex and Claude](https://getconcord.ai/guides/claude-code-codex-talk-to-each-other), [Cursor](https://getconcord.ai/guides/claude-code-cursor-same-project), [Gemini](https://getconcord.ai/guides/gemini-cli-with-claude-code-and-codex), [shared context](https://getconcord.ai/guides/share-context-between-coding-agents) | Test reachability on each receiving harness. If peer questions prove useful, keep scope changes and approvals with reviewers. |
| What survives compaction? | [Compaction](https://getconcord.ai/guides/keep-agent-state-after-context-compaction), [decisions](https://getconcord.ai/guides/persist-agent-decisions-between-sessions), [instruction files](https://getconcord.ai/guides/agents-md-claude-md-for-multiple-agents), [handoffs](https://getconcord.ai/guides/handoff-work-between-ai-coding-agents) | Keep standing conventions in skills. Attach current findings, assumptions, unresolved questions and next steps to the task. Reserve [organizational memory](memory.md) for lessons that recur. |
| How does ownership change? | [Acceptance](https://getconcord.ai/guides/assign-tasks-to-ai-coding-agents), [abandoned work](https://getconcord.ai/guides/find-abandoned-ai-agent-work), [visibility](https://getconcord.ai/guides/see-what-coding-agents-are-doing), [review](https://getconcord.ai/guides/review-merge-multiple-ai-coding-agents) | Distinguish assignment, claim and review. Preserve [stopped-writer checks](../../SPEC.md#supervised-recovery). Consider a portable review summary if reconstructing evidence proves costly. |
| What travels across machines? | [Cross-machine work](https://getconcord.ai/guides/coordinate-coding-agents-across-machines) and [Concord Cloud](https://getconcord.ai/cloud) | The guide describes future availability while the product page advertises early access. Recheck before relying on it. Shared state alone cannot run an [overnight team](cloud-coordinator.md). |

## Proposed priorities

These are Director recommendations, ordered by the cheapest useful evidence. Effort is an estimate.

| Priority | Idea | Expected value and effort | Revisit when |
| --- | --- | --- | --- |
| 1 | Reviewer handoff using existing mail | High, low effort | A replacement repeats a known investigation. |
| 2 | Show availability and confirmed reachability separately | High, medium effort | A free Worker repeatedly fails to receive work. |
| 3 | Preserve task decisions and portable review summaries | High, low to medium effort | Reviewers reconstruct the same rationale from chat history. |
| 4 | Flag shared runtime resources at preflight | Medium, medium effort | Independent worktrees compete for ports, databases or accounts. |
| 5 | Surface pending mail or simplify the tool menu | Uncertain, medium effort | Measurements show missed inbox reads or repeated tool selection errors. Keep message content scoped. |
| 6 | Peer questions or more adapters | Uncertain, higher effort | A real project shows repeated reviewer relays or an unsupported harness is needed. |

**Next experiment if selected.** Give two matched replacements the same interrupted objective, base, checkpoint, evidence requirements and tool access. In one run the reviewer sends a short note identifying verified progress, uncertainty and the next check. Compare repeated commands, calls, review corrections, elapsed time and final correctness, including the cost of preparing the note. Preserve any required independent verification. If the note helps, try a skill instruction before adding storage or tools. If it does not, stop.
