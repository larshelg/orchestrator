# Separate development management from the Coordinator product

**Future proposal · Unscheduled**

**Use the stable release of Coordinator to help build its successor.** The user and the [Director](../../.agents/skills/coordinator-director/SKILL.md) continue to work together in their usual conversation. When a team would help, the Director gives a dedicated development Coordinator an objective. That Coordinator manages the work while the team builds and tests a separate candidate.

## The Director stays independent

**Agreed with the user on 20 December 2026.** Give the Director a dedicated Coordinator. Keep the Director outside the board hierarchy, with all existing development capabilities intact.

> Delegation is optional. The Director decides when it adds value and must remain able to develop, test and repair Coordinator even if Coordinator itself stops working.

We considered making the Director a special kind of Coordinator. That would tie the person evaluating the product to its operational workflow. A separate Coordinator lets the Director question the architecture, inspect disputed results and work directly with the user while routine assignments, retries and reviews happen elsewhere. It also lets us experience the same product and limitations as other users.

The original proposal handed an approved plan directly to a development Orchestrator. The dedicated Coordinator now sits between the Director and any temporary teams. It can assign a small job directly to a Worker. A larger objective can justify an Orchestrator. Neither extra step is necessary for work the Director can do efficiently alone.

| Situation | Typical choice | Reason |
| --- | --- | --- |
| Small fix, documentation update or straightforward investigation | Director handles it directly | A handoff may cost more than the work. |
| Architecture discussion or a change in direction | Director works with the user | Keep the reasoning and trade-offs in the main conversation. |
| Several independent research questions or a plan that needs challenge | Delegate investigation, retain synthesis | Compare evidence and surface disagreements before committing to a design. |
| Independent changes across components | Delegate scoped implementation | Separate worktrees let Workers proceed in parallel. |
| A change needs an independent check | Delegate verification | A second reviewer can test assumptions the author missed. |
| Coordinator is unavailable or needs emergency repair | Director diagnoses and repairs it directly | Recovery must work without a functioning board. |

These are defaults. The Director can implement a large change independently, or delegate research, write the fix personally and ask another agent to verify it.

## Two versions, three environments

The **stable version** manages work. The **candidate version** is what the team is changing. The Director proposes using the same stable release for ordinary projects and development management, with separate data and identities. Only the candidate environment needs to be rebuilt for each trial.

```mermaid
flowchart TB
    U[User] <-->|Goals and decisions| D[Director]
    subgraph Production[Ordinary production work]
        P[Stable Coordinator] <--> PB[(Production boards)]
    end
    subgraph Management[Development management]
        C[Dedicated Coordinator on stable release] <--> B[(Persistent development board)]
        C <--> W[Direct Worker]
        C <--> O[Temporary Orchestrator]
        O <--> T[Workers]
    end
    subgraph Trial[Isolated candidate trial]
        S[Disposable repository and worktrees] --> R[Candidate installation]
        R <--> F[(Disposable test board)]
    end
    D <-->|Objective and reviewed evidence| C
    W --> S
    T --> S
    R -->|Test results| T
    D -->|Independent checks or repair| S
```

| Environment | What persists | What it may change |
| --- | --- | --- |
| Ordinary production | Users' boards, identities, credentials and reminder routes | Ordinary authorized project work. Development trials have no access to these resources. |
| Development management | One dedicated Coordinator chat and its board, objectives, attempts, decisions and evidence links | Development assignments, reviews and authorized development workspaces. Keep its database, identities and reminder routes separate from production. |
| Candidate trial | Retain reviewed patches and evidence outside the fixture before cleanup | The temporary checkout, worktrees, candidate pin, test database and synthetic data. Expect these to be disposable. |

**A practical test of separation.** Break the candidate during a rehearsal. The stable development Coordinator should still be able to inspect the failed attempt and organize repairs. Removing the test environment must leave the development history intact. Stopping or rebuilding development management must leave production tasks, reminders and the installed production release untouched.

Use the [Director's isolation guide](../../.agents/skills/coordinator-director/references/experiment-guidelines.md#run-isolated-rehearsals). Each environment needs a verified database path, workspace root and release selection. Keep candidate processes away from the board managing their work. A test that migrates that board could disable its own recovery path. Local worktrees share the OS account. Stronger isolation would be needed for untrusted code or agents with broad filesystem access.

## How an approved plan could run

The [existing operational roles](../architectur.md#who-makes-each-decision) retain their normal responsibilities. The Director acts as the customer of the development Coordinator and never registers a Director identity in SQLite.

| Role | Decision and responsibility |
| --- | --- |
| User | Set the vision, resolve significant changes in direction and authorize production promotion. |
| Director | Understand the objective, choose how to work, own architecture and planning, evaluate the result independently, maintain findings and recommend a release. |
| Development Coordinator | Own the development board. Translate the objective into direct assignments or delegated objectives, resolve routine issues and decide whether the integrated work satisfies the board objective. |
| Orchestrator | Break down a delegated objective, manage dependencies, select Workers, review attempts, request retries and verify integration. |
| Worker | Complete one scoped attempt and return evidence or a specific blocker to the designated reviewer. |

**What the Director sends.** Reference the plan revision and phase, the question or deliverable, acceptance criteria, permitted inputs, file ownership, allowed side effects and decisions to escalate. A research assignment can be read-only and precede plan approval. Implementation follows the approved scope.

**What comes back.** The Coordinator returns a concise result, evidence links, failed checks, unexpected discoveries, residual risks and decisions requiring judgment. Routine progress and retries stay on the board. The Director can inspect the underlying work, reproduce decisive checks and request changes. Board acceptance alone cannot authorize a production release.

### Example using spending limits

Imagine using [the 6D.3 spending question](../plans/stage-6d-opencode-release.md#6d3-control-credentials-authorization-and-spending) to explore this workflow. This example creates no assignments.

1. **Research.** One Worker investigates MiniMax pricing and usage reporting, another traces credential handling, and a third investigates how retries, concurrent requests and restarts could exceed a budget. Return sources, assumptions and unanswered questions. Keep the exercise read-only and use synthetic examples.
2. **Planning.** The Director compares their findings, asks for challenges to the proposed design and discusses trade-offs with the user. For example, can the system guarantee a monetary ceiling when billing information arrives late? Document the agreed behavior and how to test it.
3. **Implementation.** After approval, the Coordinator could delegate credential handling, budget accounting and regression tests. Agree on shared interfaces first. Assign disjoint files in isolated worktrees and serialize overlapping edits.
4. **Verification.** An independent reviewer could simulate exhausted limits, revoked permission and a restart during a request. Verify the actual sends and stored receipts against the agreed limits. Integrate only reviewed work and test the combined candidate in a temporary installation.
5. **Decision.** The Director checks the evidence, records remaining gaps and recommends whether to promote the candidate. The user decides. Keep the stable management release available throughout the trial.

## What a future Director should be able to recover

| Record | What it answers |
| --- | --- |
| [Roadmap](../roadmap.md), [plans](../plans/) and [reports](../reports/) in Git | What did we agree to build, why, and what evidence satisfied the acceptance criteria? |
| Persistent development board | Who is working on what, which attempts were reviewed, and which decisions or blockers remain open? |
| [Director handoff](../director-handoff.md) and [engineering findings](../findings.md) | Where should a new session resume, and which lessons should change its approach? |

A new Director session should be able to read the handoff and ask the dedicated Coordinator what is active, what finished since the last review and what needs a decision. Reconcile the answers with plan revisions and receipts before restarting work. Preserve links from each objective to its plan and from the report to durable evidence. Temporary paths alone will disappear.

The communication mechanism remains open. The Director needs a way to submit an objective, check its status and retrieve evidence without taking over board ownership. [Pairing](../findings.md#what-pairing-changes) shares real authority and leaves reminders addressed to the original thread. Desktop chat creation and messaging still require direct user authorization in each acting chat. A forwarded objective cannot confer those permissions.

If the management system fails, the Director can continue from Git, the handoff and retained evidence using ordinary development tools. Check for surviving writers and uncertain external effects before repeating work. Restore coordination only after reconciling what already happened.

## Learn from using Coordinator

Using Coordinator on its own development gives us a regular source of product feedback. Look for repeated misunderstandings in assignments, poor model choices, slow integration, late reminders and difficult workspace recovery. Preserve the first failure and test the correction under controlled conditions.

```mermaid
flowchart LR
    A[Use the stable release] --> B[Observe a recurring problem]
    B --> C[Reproduce it in isolation]
    C --> D[Record the finding]
    D --> E[Discuss and approve a change]
    E --> F[Build and verify a candidate]
    F --> G{User approves promotion?}
    G -->|Yes| A
    G -->|More work needed| E
```

The [6C.4 timeout](../reports/stage-6c-opencode.md#first-high-timeout) is a worked example. A correct file was sealed before reporting stalled. The trial client hid it because it filtered by report presence. We fixed inspection, supported saving the patch and report together, and retained the [reusable lesson](../findings.md#worker-completion-and-harness-shutdown). A development team could surface similar issues for Director review. A finding can inform a later plan without automatically changing product behavior, permissions or priorities. The [memory proposal](memory.md#project-memory-and-director-memory) could help retrieve those lessons later.

## When to revisit

We have already exercised [managed workspaces](../reports/stage-5e.md), [mixed-team review](../reports/stage-6c-opencode.md#mixed-local-trial) and an [isolated installation](../plans/stage-6d-opencode-release.md#installed-runner-rehearsal). The persistent development board, Director handoff to a Coordinator and end-to-end development workflow remain untested. The stable release can delegate only through capabilities it already supports.

**Director recommendation.** Revisit when parallel work repeatedly needs manual handoffs or when an investigation would benefit from independent perspectives. Bring one completed plan and identify the handoff we could remove. Try the following steps incrementally, keeping direct development available throughout.

1. **Research delegation.** Give the Coordinator one read-only investigation. Compare the reviewed answer with a Director-only baseline. Record useful new evidence, errors caught, elapsed time, cost and manual interventions.
2. **Planning assistance.** Ask a team to challenge a draft plan, identify missing failure cases and propose alternatives. The Director and user retain the decision.
3. **Implementation.** Delegate one bounded change in an isolated checkout. Require a reviewable patch and reproducible checks.
4. **Independent verification.** Give another reviewer the criteria and candidate. Check whether it can reproduce the result and catch a deliberately introduced defect.
5. **Continuous improvement.** Review recurring problems across completed work and propose evidence-backed changes through the normal approval process.

Continue only where the benefit justifies the extra chat, review work and maintenance. If a research team merely repeats the Director's answer while requiring manual relays, keep that work direct. Before broader adoption, resolve how to identify the development Coordinator across sessions, deliver objectives within existing permissions, retain evidence safely and recover from a failed management instance.

This proposal preserves the design direction. It schedules no work, grants no permissions and leaves the current [development plan](../plans/stage-6d-opencode-release.md) unchanged.
