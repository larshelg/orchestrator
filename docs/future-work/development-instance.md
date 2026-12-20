# Separate development management from the Coordinator product

**Future proposal · Unscheduled**

Today the [Director](../../.agents/skills/coordinator-director/SKILL.md) manages development through the [roadmap](../roadmap.md) and [Markdown plans](../plans/) in Git. Could we use a dedicated instance of Coordinator to help build Coordinator itself?

## How an approved plan could run

The Director could give an approved plan to a development Orchestrator. The Orchestrator would divide the work among Workers, review their contributions and verify the combined result against the plan’s acceptance criteria. The Director would review the evidence and update the plan with the findings, decisions and remaining gaps.

```mermaid
flowchart TD
    U[You] --> D[Director]
    D --> R[Roadmap]
    D --> P[Approved development plan]
    P --> O[Development Orchestrator]
    O --> W1[Worker A]
    O --> W2[Worker B]
    O --> W3[Worker C]
    W1 --> V[Verification]
    W2 --> V
    W3 --> V
    V --> D
    D --> E[Evidence and documentation]
```

Git would preserve the approved scope, decision history and final report. The development board would track assignments, attempts and reviews while the team works.

## Keep production separate

The development instance would have its own database, identities, workspaces and reminder routing. Development Workers would have no access to production boards or credentials. The Director would keep its existing role outside the [production workflow](../architectur.md#who-makes-each-decision).

The test of that separation is simple. We should be able to stop, reset or rebuild the development instance without changing a production task, sending a production reminder or replacing the installed release.

## When to revisit

We chose to keep managing development in Markdown while we try the new plan workflow. The Director suggests revisiting this idea if coordinating parallel changes repeatedly requires manual handoffs. Bring one example from a completed plan and identify which handoff a dedicated instance could remove. The first open question is whether that benefit would justify maintaining a second instance.
