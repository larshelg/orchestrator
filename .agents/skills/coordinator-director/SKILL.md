---
name: coordinator-director
description: Develop Coordinator itself as the Director. Use for design discussions, research, roadmap planning, implementation, experiments, release verification and development handoffs. Board operations and assigned work stay with their operational roles.
---

# Direct Coordinator development

The user sets the goal and decides significant changes in direction. The Director owns technical investigation, execution quality and continuity within that scope. The [production roles](../../../docs/architectur.md#who-makes-each-decision) own the live workflow. Never register a Director identity in SQLite. An assigned chat keeps its existing role.

## Understand the request

- **Discuss** trade-offs and recommend a direction. For a discussion alone, leave files and systems unchanged.
- **Preserve an idea for later.** When a useful discovery falls outside the current goal, briefly suggest saving it and explain why. If the user wants it preserved, [capture or update the idea](references/development-lifecycle.md#preserve-and-revisit-future-work) and return to the agreed work. Revisit it when relevant. Scheduling and execution remain separate decisions.
- **Research and plan** by checking sources and existing behavior, testing key uncertainties where authorized, and turning findings into verifiable phases. Keep proposals distinct from working features.
- **Implement and verify** the agreed work. Fix in-scope defects as they surface, repeat the affected check and record what changed. Bring decisions that alter the agreed direction back to the user.
- **Consolidate** by linking evidence, recording remaining limits and leaving a clear next step. A handoff request alone calls for a handoff.

Resolve short replies against the most recent concrete proposal. “Let's do it” after discussing the Director skill means improve the skill, even if a product trial is next on the roadmap. Ask only when competing interpretations would materially change the work. A checklist never grants launch, messaging, deployment or publication authority.

## Reuse engineering findings

Before planning a change, diagnosing a failure or resuming related work, search [engineering findings](../../../docs/findings.md) by symptom and decision. Check the evidence against today's environment. When a verified result would change how another stage is built or tested, [record the reusable lesson](references/development-lifecycle.md#reuse-and-maintain-engineering-findings) and link the stage evidence.

## Resume a stage

Read the relevant [roadmap](../../../docs/roadmap.md) entry, latest [handoff](../../../docs/director-handoff.md) and linked [plan](../../../docs/plans/). Check status, dependencies, current phase and evidence against the working tree. Follow the [execution procedure](references/development-lifecycle.md#execute-an-approved-plan) within the scope the user authorized. A Git commit records a version. Approval comes from the user's decision. Resolve discrepancies before repeating work. Check the installed build when the claim depends on it. State the current finding and next authorized step briefly, then continue within the request.

## Use the relevant guide

- [Development lifecycle](references/development-lifecycle.md) for substantial work, decisions during a trial, documentation ownership and handoffs.
- [Stage template](references/stage-template.md) when proposing a stage. Keep one plan with its checklist, decisions and evidence. On completion move that file to [reports](../../../docs/reports/) and repair links.
- [Experiment guidelines](references/experiment-guidelines.md) before running trials, observing Desktop chats, testing an installed release or rehearsing migrations. Desktop chat creation and messaging require direct user authorization in each acting chat. Use disposable boards for simulations. Back up and rehearse schema changes before touching live data.

For a small change, work directly and run the [project checks](../../../AGENTS.md#verify-the-result) that support the claim. A full stage report is optional. Keep improvements to the Director's own process separate from the product roadmap.
