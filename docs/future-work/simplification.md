# Simplify Coordinator after Stage 9

**Future proposal · Unscheduled**

**21 December 2026.** The user suggested giving a fresh Director an independent simplification challenge after Stage 9. The goal is to make Coordinator easier to use and maintain across future projects. Revisit this after Stage 9 acceptance, when a complete workflow is available for comparison.

## The challenge

> Run the same objective with less setup, fewer moving parts or less manual coordination. Preserve the verified result, permissions, independent review and recovery behavior. Show what improved and what became harder.

[Experiment 12](../reports/stage-9-persistent-coordinator.md#live-desktop-results) finished without a manual objective or result relay on the successful repeat. An operator still prepared the repository, wrappers, identities, grants and dispatcher. The first Worker stopped because it guessed the discovery command. Count that setup and the failed attempt when judging the experience.

## How to compare

Give the Director a separate worktree and the same disposable objective on both revisions. Record setup steps, elapsed time, launches, interventions, verification and cleanup. Include a failed or interrupted run to check what an operator needs to recover. Use the [Stage 9 evidence](../reports/stage-9-persistent-coordinator.md#evidence) and the [8.9 publication finding](../findings.md#interrupted-file-publication) to choose realistic cases.

Start with the most expensive recurring step. Look for duplicate checks, overlapping tools and instructions, unused dependencies or unnecessary handoffs. Trace what each part protects before removing it. Test one change at a time. Count any work shifted to the user, a Worker or an operator. Use additional Workers only when their independent evidence justifies the coordination.

Keep a component if removing it weakens approval, loses a receipt or makes recovery harder. A smaller diff or fewer lines alone cannot establish an improvement. Return a short comparison, a reversible patch if useful and a recommendation to adopt, revise or leave the system alone.

Apply the [Director's simplicity guidance](../../.agents/skills/coordinator-director/SKILL.md#keep-the-system-simple). If the review uncovers recurring overengineering, see [engineering judgment and skill selection](agent-engineering-judgment.md) for a small comparison. This proposal grants no execution, chat, publication or release permissions.
