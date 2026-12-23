# When to delegate and how to divide the work

**Future proposal · Unscheduled** · 22 December 2026 · [Research index](README.md)

**What is the smallest team that can deliver and verify this objective?** Four available Workers give us options. A short documentation fix may need none. A subtle bug may justify an independent reproduction even when the eventual fix takes one line.

The [Worker profiles proposal](agent-plugins.md#b--let-buddy-choose-approved-specialists) asks who could do a particular job. This question comes first. What would another assignment contribute, and would that contribution justify the setup, handoff and review?

## Who decides today?

| Decision | Responsibility |
| --- | --- |
| Do we need a team? | In development, the [Director](../../.agents/skills/coordinator-director/SKILL.md#keep-the-system-simple) can investigate, edit documentation and make straightforward fixes directly. Ordinary board operation can start with the Coordinator. |
| Who manages the work? | The [Coordinator](../../.agents/skills/coordinator-supervise/SKILL.md#delegate-small-tasks-directly) can assign and review a contained task directly. For a larger objective it sets the scope, shared interfaces and acceptance criteria, then delegates to an Orchestrator. The board owner retains final acceptance. |
| How should we split it? | The [Orchestrator](../../.agents/skills/coordinator-orchestrate/SKILL.md#execute) defines child tasks, prerequisites, file ownership and evidence. It selects eligible Workers, reviews their reports, requests corrections and submits the combined result. |
| What may start now? | The reviewer chooses among [ready tasks](../architectur.md#task-readiness). MCP and SQLite check scope, dependencies and Worker availability when the assignment is made. A report awaiting review leaves its dependents waiting. |

The agents exercise judgment. The board enforces the decisions it can check. [MCP Events](cloud-coordinator.md#one-board-and-two-conversations) tell Buddy when to look again. A wake grants no permission to add a Worker or change the brief.

## What Stage 16 establishes

At local revision `dc04280`, Buddy's intended role is the delegated Orchestrator for one approved objective. The [request schema](../../src/dot-requests.ts) allows one or two Workers and zero or one correction. For the mixed team, the [test host](../../test/dot-team.test.mjs) creates both tasks in advance. The [assignment code](../../src/dot-mixed.ts) binds one local ACP Worker and one Codex Cloud Worker.

The [16.3 offline replay](../reports/stage-16-event-driven-coordinator.md#163-offline-mixed-review) kept a correct local report and requested a citation from the same cloud task under a fresh grant. That demonstrates selective correction with scripted participants. It leaves open whether Buddy can choose the split, team size, providers and effort from a brief alone. These limits belong to the pilot. The [Desktop scheduling example](../architectur.md#eight-tasks-three-workers) illustrates a different arrangement.

## Proposed decision process

Start with the expected result and how someone will verify it. Keep a single assignment while the work shares one context or each step depends on the previous one. Split when an independent check could catch a meaningful error, a task needs a different capability, or separate outputs can progress in parallel. Name who will combine them before launching work.

```mermaid
flowchart TD
    A[Objective and acceptance criteria] --> B{Would delegation help?}
    B -->|No| C[Director handles development work directly]
    B -->|Yes| D{Can the Coordinator review it directly?}
    D -->|Yes| E[Coordinator assigns a contained task]
    D -->|Needs a team| F[Orchestrator defines outputs and dependencies]
    F --> G[Assign ready work to eligible Workers]
    G --> H[Review each result and verify them together]
    E --> I[Board owner reviews the outcome]
    H --> I
```

### Example · Authentication feature

Agree on the interface and failure cases first. The backend, client and test work can then proceed independently if their files and inputs allow it. A reviewer can start with one Worker, reuse it after acceptance or add a second Worker for independent tests. The same team can deliver several of the outputs below.

```mermaid
flowchart LR
    A[Accept interface and failure cases] --> B[Backend]
    A --> C[Client]
    A --> D[Independent tests]
    B & C & D --> E[Verify the combined change]
    E --> F[Owner review]
```

Record hard dependencies on task IDs. A client that can use a mock response can start before the backend is ready. Serialize overlapping edits or use [isolated workspaces](../architectur.md#isolate-edits-and-integrate-the-result). If the client fails review, preserve accepted work, correct the gap and repeat the affected integration checks.

### Choose a Worker for each ready task

Follow the [existing selection procedure](../../.agents/skills/coordinator-orchestrate/references/choose-worker.md). Respect the user's provider choice, data boundaries, available tools, effort range, time and spending limits.

| Need | Candidate within approved scope |
| --- | --- |
| Local repository inspection, shell, tests or Desktop tools | Codex Desktop |
| Supplied text or a patch confined to known files with independent verification | OpenCode with MiniMax |
| A separate checkout in a prepared cloud environment | Codex Cloud |
| A second model on approved synthetic material | Antigravity with Gemini in the isolated pilot |

Keep work queued when a required permission or capability is missing. Continue independent tasks. Reconcile an uncertain launch before retrying. Consider [higher reasoning effort](../architectur.md#worker-reasoning-and-reviewed-retries) after review identifies a specific gap that deeper reasoning could resolve.

## A future brief

Illustrative only. These fields and limits would require a separate design decision. The current request parser cannot accept this example.

```yaml
objective: Improve authentication performance
constraints:
  max_workers: 4
  allowed_harnesses: [codex, opencode, codex-cloud]
  max_corrections: 2
  require_independent_review: true
```

Buddy could start with one Worker to reproduce the slowdown. If the cause is clear, the independent check might be the only additional assignment. More Workers would need a specific contribution. The approved maximum remains a ceiling throughout.

## When to revisit

Revisit after the [Stage 16 real-project trial](../reports/stage-16-event-driven-coordinator.md#166--run-the-first-real-project) if the Director repeatedly has to supply the breakdown, Workers duplicate effort, or a fixed team leaves useful work waiting. The [overnight proposal](../plans/stage-17-overnight-cloud-operation.md) adds a case where local Workers are unavailable.

**Smallest comparison.** Try a short addition to the existing Orchestrator instructions on paper first. Give the same briefs to a reviewer with and without that guidance. Include a small direct fix, a dependency chain, parallel edits and a case needing independent verification. Have each explain which work can start, what each extra Worker contributes and what must wait. Check that a missing permission leads to a visible blocker.

If planning improves, compare separately authorized runs on equivalent disposable projects. Hold the model, revision, permissions and acceptance checks constant. Compare correctness, errors caught, unnecessary launches, idle time, review effort, total elapsed time, usage and human interventions. Keep the simpler approach if the benefit is unclear. Consider scheduler changes only after identifying a repeated failure that guidance alone cannot address.

This note changes no skills, scheduling rules, grants or stage commitments.
