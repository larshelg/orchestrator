# Task dependencies and parallel workers

> **Archived design.** This document preserves the earlier proposal. Use the [current architecture](../architectur.md) for implemented behavior and the [roadmap](../roadmap.md) for planned work.

**Which tasks can start now, and what is holding up the rest?**

Workers can already run in parallel. In the [Stage 2 trial](../reports/stage-2.md), two workers claimed separate assignments while the coordinator was idle. In the [adopted architecture](../architectur.md), the Orchestrator manages this work for larger objectives. The Coordinator performs the same duties for small jobs. [Stage 3](../roadmap.md#completed-stages) makes readiness visible on the board.

## When to wait

Agree on the shared interfaces, example inputs and expected outputs before splitting the work. Choose the earliest point at which each dependency matters.

| Dependency  | Rule                                                                                                                  | Example                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Hard        | The server requires acceptance before assignment.                                                                     | Agree on the API contract before implementing clients.                         |
| Soft        | The Orchestrator records an assumption, lets work start and revisits the assumption when the upstream result arrives. | Build the frontend with mock responses while the backend is under development. |
| Integration | Create an explicit integration task with hard prerequisites on the outputs it combines.                               | Start end-to-end tests once the client and server are both accepted.           |

Only hard dependencies need a scheduling rule in SQLite for the first version. If an interface changes, the Orchestrator identifies affected work, updates the assumptions and reruns the relevant tests. Changes to a shared project contract go to the Coordinator for a decision.

## Eight tasks, three workers

Suppose the Coordinator delegates an application build to one Orchestrator with up to three Workers. Each arrow represents a hard prerequisite. Here the architecture task produces the agreed contract, and the release task prepares a release candidate for final review.

```mermaid
flowchart TD
    A[Architecture] --> B[Database]
    A --> C[Frontend]
    A --> D[Authentication]
    B --> E[API]
    D --> E
    C --> F[UI tests]
    E --> G[Integration tests]
    F --> G
    G --> H[Release]
```

One possible schedule assumes the frontend finishes first and the UI tests can use mock data. Each row shows the assignments just after a review decision.

| Orchestrator action      | Worker 1          | Worker 2 | Worker 3       |
| ------------------------ | ----------------- | -------- | -------------- |
| Start the project        | Architecture      | Idle     | Idle           |
| Accept architecture      | Database          | Frontend | Authentication |
| Accept frontend          | Database          | UI tests | Authentication |
| Accept database          | Idle              | UI tests | Authentication |
| Accept authentication    | API               | UI tests | Idle           |
| Accept UI tests          | API               | Idle     | Idle           |
| Accept API               | Integration tests | Idle     | Idle           |
| Accept integration tests | Release           | Idle     | Idle           |

Worker 2 can start UI tests while the other two workers are still building their features. Worker 1 must wait for authentication before starting the API. If the UI tests need a real API, the Orchestrator should add an arrow from **API** to **UI tests**. That one decision changes which work can safely overlap.

## Hybrid scheduling

**The MCP server determines which assignments are valid. The Orchestrator chooses among them.** The Coordinator sets the objective, shared constraints and project-wide priorities.

| Decision           | Orchestrator                                                                                    | MCP server and SQLite                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Plan the work      | Define tasks, acceptance criteria and prerequisites.                                            | Store dependencies and reject invalid links or cycles.                                         |
| Find the next task | Prioritize ready work and choose a suitable worker.                                             | List ready tasks, unfinished prerequisites and workers with open attempts.                     |
| Start work         | Request an assignment, then send the worker its Desktop prompt within the user's authorization. | Recheck readiness and worker availability in the same transaction that records the assignment. |
| Review results     | Verify evidence, accept or requeue work, and revise the plan when needed.                       | Persist the decision and reflect its effect on dependent tasks in the next snapshot.           |

The Orchestrator can judge whether mock data is adequate for a test. The server enforces the resulting hard prerequisites across chats. If two chats see the same ready task and try to assign it, only the first transaction succeeds. The other chat should refresh its snapshot before choosing again.

## Readiness in Stage 3B

A queued task is **ready** when every prerequisite is `done`. A task with no prerequisites qualifies immediately. A worker's completion report moves a task to `review`. Only acceptance unlocks its dependents.

- Link tasks by stable task IDs on the same board. When a prerequisite is requeued, downstream tasks still depend on it across attempts.
- Keep waiting tasks `queued` and show the reason on the board, such as **Waiting for authentication · In review**. Reserve `blocked` for an assigned worker who has reported an obstacle.
- Recheck the rules inside [the assignment transaction](../../src/store.ts). A ready task can still wait for a free worker. SQLite already enforces [one open attempt per worker](../../src/database.ts).

After each review, inspect `get_board.readyTaskIds` and `availableWorkerIds`. These lists are scoped to the acting reviewer. The Coordinator can see a delegated task marked Ready even when only its Orchestrator can assign it. A blocked worker still holds an open attempt. Check the [usage guide](../../README.md#schedule-dependent-work) for examples and the [Stage 3B report](../reports/stage-3b.md) for verification.

Readiness alone never starts a Desktop turn. The Orchestrator must still select a Worker and send the assignment within the user's authorization. The dispatcher targets the assigned reviewer. Run it separately for the Orchestrator and Coordinator inboxes when authorized.

## What this opens up

These are possible follow-ups once the readiness rules work.

| Possibility           | Example                                                                                                                                                                     |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Worker pools          | Reuse available worker chats across a project. A worker paused on a blocker still owns its open attempt.                                                                    |
| Dynamic scheduling    | After each review, fill available slots with newly eligible work instead of waiting for a whole phase to finish.                                                            |
| Worker specialization | Prefer a worker familiar with the database for the API and a testing specialist for integration checks.                                                                     |
| Concurrency limits    | Let the user request “Build this application using up to five parallel workers.” Enforce the cap at assignment time, even if several chats are coordinating the same board. |
| Failure isolation     | If authentication fails, the API and release must wait. Frontend and mock-based UI tests can continue if workers are available.                                             |

Dependencies control **when** work can start. [Stage 5 workspace isolation](../reports/stage-5d.md#stage-5-isolation-and-trial-checklist) controls **where** workers edit files. Until isolated workspaces are available, assign disjoint files or serialize edits that could overwrite each other.
