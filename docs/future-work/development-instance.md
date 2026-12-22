# Separate development management from the Coordinator product

**Future proposal · Development management** · [Stage 9](../reports/stage-9-persistent-coordinator.md) takes up the request and recovery work. Multiple Directors and a lasting development installation remain open.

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

## Multiple Directors, one development Coordinator

**Proposed principle.** Each Director is an independent conversation with a defined area of responsibility. The user can discuss OpenCode with one Director and explore [memory](memory.md) with another. Both retain the ability to work directly. When they need a team, they share one development Coordinator and one persistent development board.

```mermaid
flowchart TD
    U[User] <-->|Spending controls| A[OpenCode Director]
    U <-->|Memory design| B[Memory Director]
    A <-->|Objective A and evidence| C[Development Coordinator]
    B <-->|Objective B and evidence| C
    C <--> D[(Shared development board)]
    C <--> O[Implementation Orchestrator]
    O <--> W[Workers in separate worktrees]
    C <--> R[Research Worker]
```

**Possible today.** Two chats can discuss different features and investigate read-only questions independently. Each sees the files available in its checkout. A decision made in one conversation reaches the other only when someone shares or records it. Automatic routing, conflict detection across plans and independent handoffs still need design and testing.

| Shared across Directors | Kept separate for each area |
| --- | --- |
| Product vision, roadmap, architecture, Director skill and engineering findings | Conversation context, research questions, plan ownership and handoff |
| Development Coordinator, board and integration process | Objectives, acceptance criteria, assigned files, worktrees and test fixtures |

### When two features overlap

Suppose both Directors propose a SQLite migration. Separate worktrees let both teams edit files, but both could still choose the same next schema version.

1. **Identify the overlap.** Each Director records the plan, responsible session, base revision, affected files and shared interfaces. Include direct edits so the Coordinator can see dependencies even when neither Director delegates implementation.
2. **Keep independent work moving.** The Coordinator flags the conflict to both Directors and proposes an order. The user resolves competing priorities or incompatible product decisions. Research and unrelated tests can continue.
3. **Integrate in order.** Agree on one owner for the shared migration and related architecture edits. Record the decision in Git, link the dependent objective and update its base after the first change lands. Coordinate writes to shared documents the same way.
4. **Verify together.** Rehearse both changes on a disposable board and test the combined candidate. Return the relevant evidence to each Director. The user retains the release decision.

### Resume the right conversation

The [current handoff protocol](../../.agents/skills/coordinator-director/references/handoff-protocol.md) maintains one current entry. Two Directors replacing it could erase each other's next steps. One option is to keep [the main handoff](../director-handoff.md) as an index and give each area a stable file such as `docs/handoffs/opencode.md` or `docs/handoffs/memory.md`. A replacement Director would inherit the area's record and reconcile its outstanding objectives before acting.

The Coordinator would need to associate each objective with its originating area and route results, blockers and shared decisions to the right sessions. Keep the Director outside SQLite's board roles. Changing the responsible chat must preserve review ownership and respect the receiving chat's permissions.

**First experiment to consider.** Give two Directors independent read-only questions, then introduce a shared dependency. Resume one area in a fresh chat. Check that each answer reaches the right Director, both see the dependency, and neither loses its handoff or repeats work. Use the result to decide whether to try parallel implementation.

## Two versions, three environments

The [persistent service proposal](persistent-coordinator-service.md#multiple-directors-and-releases) shows how two Directors could share development management while keeping production and candidate execution separate. It also considers which responsibilities survive a chat restart.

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

Imagine using [the 6D.3 spending question](../reports/stage-6d-opencode-release.md#6d3-control-credentials-authorization-and-spending) to explore this workflow. This example creates no assignments.

1. **Research.** One Worker investigates MiniMax pricing and usage reporting, another traces credential handling, and a third investigates how retries, concurrent requests and restarts could exceed a budget. Return sources, assumptions and unanswered questions. Keep the exercise read-only and use synthetic examples.
2. **Planning.** The Director compares their findings, asks for challenges to the proposed design and discusses trade-offs with the user. For example, can the system guarantee a monetary ceiling when billing information arrives late? Document the agreed behavior and how to test it.
3. **Implementation.** After approval, the Coordinator could delegate credential handling, budget accounting and regression tests. Agree on shared interfaces first. Assign disjoint files in isolated worktrees and serialize overlapping edits.
4. **Verification.** An independent reviewer could simulate exhausted limits, revoked permission and a restart during a request. Verify the actual sends and stored receipts against the agreed limits. Integrate only reviewed work and test the combined candidate in a temporary installation.
5. **Decision.** The Director checks the evidence, records remaining gaps and recommends whether to promote the candidate. The user decides. Keep the stable management release available throughout the trial.

For a development team that changes Workers mid-task, see the [Concord comparison](concord-comparison.md#replacement-handoff). A replacement needs a scoped next step even when the Director has a complete project handoff.

## What a future Director should be able to recover

| Record | What it answers |
| --- | --- |
| [Roadmap](../roadmap.md), [plans](../plans/) and [reports](../reports/) in Git | What did we agree to build, why, and what evidence satisfied the acceptance criteria? |
| Persistent development board | Who is working on what, which attempts were reviewed, and which decisions or blockers remain open? |
| [Director handoff](../director-handoff.md) and [engineering findings](../findings.md) | Where should a new session resume, and which lessons should change its approach? |

A new Director session should be able to read the handoff and ask the dedicated Coordinator what is active, what finished since the last review and what needs a decision. Reconcile the answers with plan revisions and receipts before restarting work. Preserve links from each objective to its plan and from the report to durable evidence. Temporary paths alone will disappear.

The production communication mechanism remains open. [Experiment 10](../reports/development-pilot.md#experiment-10--live-research-delegation) exercised a bounded prototype. The Director needs a way to submit an objective, check its status and retrieve evidence without taking over board ownership. [Pairing](../findings.md#what-pairing-changes) shares real authority and leaves reminders addressed to the original thread. Desktop chat creation and messaging still require direct user authorization in each acting chat. A forwarded objective cannot confer those permissions.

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

## Scripted research handoff

The [research report](../reports/development-pilot.md) preserves all eleven experiments, including scripted failures, live trials and limits. The [Stage 9 plan](../reports/stage-9-persistent-coordinator.md) owns the implementation checklist.

## When to revisit

We have already exercised [managed workspaces](../reports/stage-5e.md), [mixed-team review](../reports/stage-6c-opencode.md#mixed-local-trial) and an [isolated installation](../reports/stage-6d-opencode-release.md#installed-runner-rehearsal). The live pilots now cover research intake and a separately prompted implementation. A persistent development board and a single request path covering both remain untested. The stable release can delegate only through capabilities it already supports.

[Experiment 12](../reports/stage-9-persistent-coordinator.md#91--experiment-12--implementation-requests) would connect implementation intake to reviewed evidence. Keep authorization for edits and application separate from the request. Defer a persistent service until the repeated setup cost justifies it. Evaluate each use independently.

1. **Research delegation.** Give the Coordinator one read-only investigation. Compare the reviewed answer with a Director-only baseline. Record useful new evidence, errors caught, elapsed time, cost and manual interventions.
2. **Planning assistance.** Ask a team to challenge a draft plan, identify missing failure cases and propose alternatives. The Director and user retain the decision.
3. **Implementation.** Delegate one bounded change in an isolated checkout. Require a reviewable patch and reproducible checks.
4. **Independent verification.** Give another reviewer the criteria and candidate. Check whether it can reproduce the result and catch a deliberately introduced defect.
5. **Continuous improvement.** Review recurring problems across completed work and propose evidence-backed changes through the normal approval process.

Continue only where the benefit justifies the extra chat, review work and maintenance. If a research team merely repeats the Director's answer while requiring manual relays, keep that work direct. Before broader adoption, resolve how to identify the development Coordinator across sessions, deliver objectives within existing permissions, retain evidence safely and recover from a failed management instance.

This proposal preserves the design direction. It schedules no work, grants no permissions and leaves the completed [Stage 6D report](../reports/stage-6d-opencode-release.md) unchanged.
