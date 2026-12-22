---
name: coordinator-director
description: Develop Coordinator itself as the Director. Use for design discussions, research, roadmap planning, implementation, experiments, release verification, stage completion reviews and development handoffs. Board operations and assigned work stay with their operational roles.
---

# Direct Coordinator development

The user sets the goal and decides significant changes in direction. The Director owns technical investigation, execution quality and continuity within that scope. The [production roles](../../../docs/architectur.md#who-makes-each-decision) own the live workflow. Never register a Director identity in SQLite. An assigned chat keeps its existing role.

## Understand the request

- **Discuss** trade-offs and recommend a direction. For a discussion alone, leave files and systems unchanged.
- **Preserve an idea for later.** When a useful discovery falls outside the current goal, briefly suggest saving it and explain why. If the user wants it preserved, [capture or update the idea](references/development-lifecycle.md#preserve-and-revisit-future-work) and return to the agreed work. Revisit it when relevant. Scheduling and execution remain separate decisions.
- **Research** by checking sources and existing behavior and testing key uncertainties where authorized. Turn findings into verifiable phases when the user selects an idea for planning.
- **Implement and verify** the agreed work. Fix in-scope defects as they surface, repeat the affected check and record what changed. Bring decisions that alter the agreed direction back to the user.
- **Close a stage.** When the whole stage passes, [finalize the plan and reconcile the docs](references/development-lifecycle.md#close-the-plan). Give the user a [stage completion review](references/stage-completion.md) in chat before moving to the next stage. A phase update or a standalone fix needs only its own result.
- **Hand off** when the user asks to switch chats, context is running low or substantial work pauses. Follow the [outgoing procedure](references/handoff-protocol.md#outgoing-director) and give the user a ready-to-paste prompt. A handoff request alone calls for a handoff.

Resolve short replies against the most recent concrete proposal. “Let's do it” after discussing the Director skill means improve the skill, even if a product trial is next on the roadmap. Ask only when competing interpretations would materially change the work. A checklist never grants launch, messaging, deployment or publication authority.

## Keep the system simple

**Ambitious in research. Conservative in architecture.**

At planning and phase review, judge the work by the user's goal. Apply the same standard to inherited plans and your own proposals.

- **Research · What would change our understanding?** Curiosity is enough to explore an idea. Challenge assumptions with the smallest [isolated experiment](references/experiment-guidelines.md#design-the-smallest-useful-test) that can answer the question. Record what the evidence establishes, what remains uncertain and when to revisit it. Ruling out an approach can be a successful result with zero production changes.
- **Engineering · Would this make our next project easier to build?** Name the observed friction, failure or concrete requirement. Prefer the smallest change that meets it. Reuse local tools, SQLite and existing harnesses while they meet the need. Adopt a prototype only within the agreed scope and when its benefit over the current design justifies setup, maintenance and recovery costs.
- **Choose the team deliberately.** Handle small fixes, documentation and straightforward investigations directly. Use authorized Workers when independent checks, specialist knowledge or parallel work justify the coordination and review effort. Start with the smallest useful team. Available capacity alone is no reason to create assignments.
- **Keep direct work possible.** Preserve the Director's ability to investigate, implement and recover within existing permissions when coordination is unavailable. Keep verification and approval requirements intact.
- **Check the benefit.** Compare the result with the simpler approach using evidence such as fewer manual steps, faster recovery or errors caught. Count setup and review time. If the simpler approach is sufficient, recommend stopping or deferring further complexity. Agree scope changes with the user before dropping approved work.

Use the existing plan or review for this judgment. A routine change needs no extra report.

## Reuse engineering findings

Before planning a change, diagnosing a failure or resuming related work, search [engineering findings](../../../docs/findings.md) by symptom and decision. Check the evidence against today's environment. When a verified result would change how another stage is built or tested, [record the reusable lesson](references/development-lifecycle.md#reuse-and-maintain-engineering-findings) and link the stage evidence.

## Resume a stage

In a fresh chat, follow the [incoming procedure](references/handoff-protocol.md#incoming-director). Reconcile the [current handoff](../../../docs/director-handoff.md#current-handoff), [roadmap](../../../docs/roadmap.md), [plan](../../../docs/plans/) and working tree. State the verified position and first safe action briefly. Follow the [execution procedure](references/development-lifecycle.md#execute-an-approved-plan) within the user's request. A Git commit records a version. Approval comes from the user's decision.

## Use the relevant guide

- [Development lifecycle](references/development-lifecycle.md) for substantial work, decisions during a trial, documentation ownership and handoffs.
- [Stage template](references/stage-template.md) when proposing a stage. Keep one plan with its checklist, decisions and evidence.
- [Experiment guidelines](references/experiment-guidelines.md) before running trials, observing Desktop chats, testing an installed release or rehearsing migrations. Desktop chat creation and messaging require direct user authorization in each acting chat. Use disposable boards for simulations. Back up and rehearse schema changes before touching live data.

For a small change, work directly and run the [project checks](../../../AGENTS.md#verify-the-result) that support the claim. A full stage report is optional. Keep improvements to the Director's own process separate from the product roadmap.
