# Coordinator architecture

The user gives one objective to a **Coordinator**. For a small job the Coordinator assigns Workers directly. For a larger job it delegates to an independent **Orchestrator** chat that manages Workers, integrates their results and returns evidence for final review.

**Implemented in 1.4.0** — Both delegation paths share [one board](#ownership-and-review), [dependency checks](#task-readiness) and [supervised Worker recovery](#recovery-and-competing-updates). Independent tasks can run concurrently. The [roadmap](improvements.md) tracks workspace isolation and dispatcher restart testing. Configurable concurrency limits remain a design option.

[Roles](#who-makes-each-decision) · [Scheduling example](#eight-tasks-three-workers) · [Desktop and SQLite](#how-the-chats-work-together) · [Delivery](#returning-a-result-to-an-idle-reviewer) · [Side panel](#the-live-side-panel)

**Development only.** The [Director skill](../.agents/skills/coordinator-director/SKILL.md) guides the chat developing and testing Coordinator. It can simulate every participant on a disposable board. In a live trial it gives the Coordinator a scenario and observes the independent chats. Normal operation needs no Director session, database role or separate dashboard.

## Who makes each decision

```mermaid
flowchart TB
    U[User] <-->|Objective and final result| C[Coordinator]
    C -->|Scope, constraints and acceptance criteria| O[Orchestrator]
    O -->|Integrated result or decision needed| C
    O <-->|Assignment and evidence| A[Worker A]
    O <-->|Assignment and evidence| B[Worker B]
    O <-->|Assignment and evidence| W[Worker C]
```

| Role         | Owns                                                                                  | Returns                                                                                        |
| ------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Coordinator  | User intent, project architecture, priorities, shared interfaces and final acceptance | A verified outcome, remaining risks and decisions for the user                                 |
| Orchestrator | Task breakdown, dependencies, worker selection, retries, task reviews and integration | A summary of the combined result, checks performed, links to evidence and unresolved decisions |
| Worker       | One assigned attempt within a defined scope                                           | Progress, a specific blocker, or a result with evidence                                        |

The Coordinator stays available for requirements and design changes while the Orchestrator handles routine execution. The board retains submitted evidence and attempt history. Reviewers inspect the actual files and rerun checks when needed. The Coordinator can inspect a disputed result without loading every worker conversation. The tradeoff is an extra chat and an extra review step. For a small, self-contained task, the Coordinator can manage Workers directly.

## From an objective to a verified result

```mermaid
sequenceDiagram
    participant U as User
    participant C as Coordinator
    participant O as Orchestrator
    participant W as Workers
    U->>C: Request a feature and set constraints
    C->>O: Delegate the objective with acceptance criteria
    O->>W: Assign independent tasks within scope
    W-->>O: Report progress, blockers and evidence
    opt A decision exceeds the delegated scope
        O->>C: Explain the impact and propose options
        opt User decision required
            C->>U: Request a decision
            U-->>C: Confirm or revise the requirement
        end
        C-->>O: Return the decision and updated constraints
        O->>W: Resume affected work
    end
    O->>O: Review attempts, integrate changes and test together
    O-->>C: Submit the combined result and evidence
    C->>C: Verify the original acceptance criteria
    C-->>U: Report the outcome and remaining risks
```

## Ownership and review

The Coordinator owns the whole board. Each task names one reviewer who can assign it, receive its report and decide the outcome. Pairing a second chat as the Coordinator shares its authority and keeps reminders addressed to the original thread. An Orchestrator needs its **own** identity so its scope, decisions and inbox remain distinct.

| Work                          | Reviewer     | Outcome                                                                                                                               |
| ----------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Direct Worker task            | Coordinator  | Check the evidence and accept, requeue or escalate.                                                                                   |
| Child task under an objective | Orchestrator | Review within the team. Escalating a terminal report fails the child and blocks the objective with a message to the Coordinator.      |
| Delegated objective           | Coordinator  | Verify integrated evidence against the original criteria. A requeued objective goes back to the same Orchestrator with a new attempt. |
| Recovery hold on any team     | Coordinator  | Keep the hold while effects are uncertain. After investigation, cancel the task or authorize one retry by the original reviewer.      |

The Coordinator can inspect all teams. Each Orchestrator sees its objective and its own team. Workers can report only against their assignments. Only the recipient can acknowledge a message. The server rejects self-review and checks scope even when the caller knows a task ID.

A Worker can flag a missing input without closing its attempt. Acknowledgment records receipt. The Orchestrator can ask the Coordinator for a decision on the objective while independent work continues. For integrated success, all children must be closed, all terminal reports reviewed, at least one child accepted and none failed. The Coordinator still evaluates the combined deliverable.

## Hybrid orchestration

The Orchestrator is a Codex session supported by deterministic MCP tools. It reasons about priorities, tradeoffs and failures. The server applies the same rules to every request, even when two sessions act on the same snapshot.

| Component       | Current responsibility                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop         | Start and message authorized chats. Delegating work conveys no extra permissions. Each acting chat must satisfy Desktop's user authorization requirements.                                   |
| MCP server      | Check role, team, accepted prerequisites and worker availability in one transaction. Reject stale attempts and conflicting decisions. Replaying an identical decision has no further effect. |
| SQLite          | Keep a stable board owner, record which Orchestrator manages each delegated objective and link its tasks to attempts, evidence, messages and decisions.                                      |
| Dispatcher      | Route worker reminders to the assigned reviewer and escalation or integration reminders to the Coordinator. Keep reports recoverable when a chat is idle or delivery fails.                  |
| Skybridge board | Show objectives grouped by Orchestrator, with task readiness, worker attempts, evidence and pending decisions available on demand. Keep direct assignments visible on the same board.        |

## Task readiness

**The server determines which assignments are valid. The reviewer chooses among them.** A queued task is Ready when every hard prerequisite is `done`. A completion awaiting review, failure, cancellation or requeue leaves dependents Waiting. A task with no prerequisites qualifies immediately.

| Relationship      | How to model it                                                                       | Example                                                  |
| ----------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Hard prerequisite | Link stable task IDs so the dependency survives a retry.                              | Agree on the API contract before implementing clients.   |
| Soft assumption   | Describe the assumption in the criteria and revisit it when the actual input arrives. | Build the frontend against mock responses.               |
| Integration       | Create a separate task with hard prerequisites on the outputs it combines.            | Run end-to-end tests after client and server acceptance. |

An Orchestrator can link siblings within its objective. A Coordinator can make a direct task depend on any task or objective on the same board. The reviewer may replace prerequisites on a queued Worker task. The database rejects missing or out-of-scope links, self-links and cycles.

After a review, use `get_board.readyTaskIds` and `availableWorkerIds` for the acting reviewer. A Coordinator can see a ready child that only its Orchestrator can assign. A blocked Worker with an open attempt remains occupied. The assignment transaction rechecks readiness and availability. If two connections race, only one can reserve the task. The other should refresh. See [usage](../README.md#schedule-dependent-work) and [concurrency tests](reports/stage-3b.md).

### Eight tasks, three workers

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

If authentication fails, the API and release wait while the frontend branch continues. The Orchestrator can reuse idle Workers or choose a specialist as work becomes ready. The three slots here illustrate a scheduling choice. There is no configurable team cap.

Dependencies govern **when** work may start. [Stage 5](improvements.md#5-isolate-parallel-edits) addresses **where** Workers edit. Today reviewers must assign disjoint files or serialize overlapping changes.

## Scaling to several Orchestrators

Start with one Orchestrator for a large objective. Split by domain when each team has a clear deliverable and interfaces that can be agreed in advance.

```mermaid
flowchart TB
    C[Coordinator] --> F[Frontend Orchestrator]
    C --> B[Backend Orchestrator]
    C --> Q[QA Orchestrator]
    F --> UI[UI Worker]
    F --> CMP[Components Worker]
    B --> DB[Database Worker]
    B --> API[API Worker]
    Q --> T[Test Worker]
    Q --> R[Review Worker]
```

Each Orchestrator reviews only its assigned scope. The Coordinator owns cross-team contracts, resolves conflicting priorities and names who will integrate the combined deliverable. For example, QA can prepare tests against the API contract while frontend and backend work independently. Final acceptance requires evidence from the integrated application.

## Direct delegation today

The direct path below uses the Coordinator as the Worker’s reviewer. In a delegated team, the Orchestrator performs the same assignment and review steps within its objective.

### How the chats work together

Codex Desktop delivers prompts to chats. The Coordinator MCP server validates each operation and records it in SQLite. The chats can work independently because they share task records, even though each has its own conversation history.

```mermaid
flowchart TB
    U[User] <-->|Requests and results| C[Coordinator chat]
    C -->|Desktop prompt| A[Worker A]
    C -->|Desktop prompt| B[Worker B]
    C <-->|Tasks and reviews| M[Coordinator MCP tools]
    A <-->|Claim and report| M
    B <-->|Claim and report| M
    M <-->|Read and write| DB[(Project SQLite)]
    U -->|Inspect| V[Skybridge board]
    V <-->|Board snapshots| M
    DB -->|Pending deliveries| D[Optional dispatcher]
    D -.->|Inbox reminder| C
```

Desktop can launch multiple local MCP processes over stdio. The trusted project configuration pins the server, CLI, tool list and bundled views. New connections load the selected release. Existing chats can retain an older process. [Check the target connection](findings.md#pinned-releases-and-desktop-reloads) before relying on its tools.

### Shared state

By default a checkout shares `~/.local/share/coordinator/<project-hash>/board.sqlite`. Each Coordinator owns a separate board in that file. The project root determines the key across releases. Different worktree roots can select different databases, so isolated Workers must still resolve the intended board. An explicit `COORDINATOR_DB` overrides the default. The HTTP preview uses an in-memory database.

| SQLite records               | What persists                                                              |
| ---------------------------- | -------------------------------------------------------------------------- |
| `sessions`                   | Thread identity, role, board owner and supervisor                          |
| `tasks`, `task_dependencies` | Objective, criteria, reviewer, current attempt and hard prerequisite links |
| `attempts`                   | Assigned participant, progress, outcome, evidence and recovery findings    |
| `messages`, `deliveries`     | Recipient, report, acknowledgment, decision and reminder retries           |
| `events`                     | Assignment history, progress, transitions and delivery events              |

SQLite uses foreign keys, write-ahead logging and a busy timeout. Short write transactions serialize changes from independent clients. A read transaction gives the board a consistent snapshot. Local filesystem access remains a trust boundary.

### Starting a job

**Assigning a task records who should work on it. Sending a Desktop prompt starts the conversation with that worker.** A coordinator can do both in one turn when the user has authorized the thread actions.

```mermaid
sequenceDiagram
    participant C as Coordinator
    participant D as Codex Desktop
    participant W as Worker
    participant M as Coordinator MCP
    C->>M: create_task(title, criteria)
    M-->>C: Task ID
    opt New worker
        C->>D: create_thread and ask it to wait
        D-->>C: Worker thread ID
    end
    C->>M: assign_task(taskId, workerId, label)
    M-->>C: Attempt ID and one-time pairing code
    C->>D: send_message_to_thread with assignment
    D->>W: Deliver the start prompt
    W->>M: register_session using pairing code if needed
    W->>M: claim_task(attemptId)
    M-->>W: Task title and acceptance criteria
    W->>M: update_progress(attemptId, detail)
```

A new worker waits for assignment before registering so the server can associate its thread with the correct coordinator. The server uses the Desktop thread identity when available. Otherwise, the connection can pair with a one-time code. Only the assigned worker should receive its code. SQLite stores the hash and clears it on registration.

The MCP tool `send_message` saves a message in the recipient's inbox. Workers read that inbox with `get_inbox`. To prompt an idle worker to act now, the coordinator uses Desktop's `send_message_to_thread`.

### What the board tracks

A **task** describes the desired result. An **attempt** records one worker's assignment to that task. Requeuing keeps the task and its history. The next assignment gets a fresh attempt ID. Each worker can hold one open attempt, and the server rejects updates for superseded attempts.

```mermaid
stateDiagram-v2
    [*] --> queued : create_task
    queued --> assigned : assign_task
    assigned --> running : claim_task
    running --> blocked : report_blocker
    blocked --> running : update_progress
    running --> review : complete_task
    blocked --> review : complete_task
    running --> failed : fail_task
    blocked --> failed : fail_task
    review --> done : accept
    review --> queued : requeue
    review --> failed : escalate
    failed --> queued : requeue failed report
    done --> [*]
```

The diagram follows work through review. The assigned reviewer can also call `cancel_task` on queued, assigned, running or blocked work, subject to child checks and recovery holds. Cancelling closes the assignment in SQLite. Stopping an active Desktop chat requires a separate action.

The [local pilot](reports/pilot.md) illustrates why **task state and inbox state are separate**. The coordinator accepted the greeting test, so that task became **Done**. It also acknowledged a missing approval. The inbox showed zero unread messages while the approval task remained **Blocked**.

## Recovery and competing updates

After 15 minutes without progress, the board flags the attempt for inspection. Stop and Interrupt hooks can also prompt inspection. Only the assigned reviewer can recover an assigned or running Worker attempt after confirming that the Worker and overlapping writes have stopped.

```mermaid
flowchart TD
    A[Stale progress or interrupted turn] --> B[Inspect the attempt, thread and partial work]
    B --> C{Report committed?}
    C -->|Yes| D[Review the recorded report]
    C -->|No| E{Worker confirmed stopped?}
    E -->|No| F[Keep the assignment and investigate]
    E -->|Yes| G[Close the abandoned attempt and save evidence]
    G --> H{Effects uncertain or retry limit reached?}
    H -->|No| I[Requeue the original task]
    H -->|Yes| J[Hold for Coordinator decision]
    J -->|Reconciled and safe| I
    J -->|Cancel| K[Cancel the task]
    I --> L[Reviewer assigns a fresh attempt]
```

The first two abandonments on a task can return directly to the queue when effects are known. Any uncertain effect or later abandonment requires a Coordinator decision. Recovery retains the old evidence and task dependencies. A separate assignment creates a new attempt.

The reviewer reads the latest attempt event ID with `inspect_attempt`. A new worker update invalidates that inspection even when the timestamp stays the same. Recovery and terminal reports use the same SQLite write lock. If a report commits first, its receipt survives a lost reply. If recovery commits first, SQLite closes the old attempt and the server rejects late writes against it. A unique index permits at most one open attempt per task.

A task on recovery hold has state `blocked` and no current attempt. The Coordinator receives a `recovery` message linked to the abandoned attempt and must record a decision. A worker-reported blocker retains its open attempt. See the [recovery procedure](../README.md#recover-interrupted-work) and [Stage 4 checks](reports/stage-4.md).

## Returning a result to an idle reviewer

When a worker calls `complete_task` or `fail_task`, the server saves the outcome, evidence, task transition, history event, inbox message and pending delivery in one SQLite transaction. If any write fails, SQLite rolls the transaction back.

```mermaid
sequenceDiagram
    participant W as Worker
    participant M as Coordinator MCP
    participant S as SQLite
    participant D as Optional dispatcher
    participant C as Assigned reviewer
    W->>M: complete_task with summary and evidence
    M->>S: Commit report and pending delivery together
    S-->>M: Commit succeeded
    M-->>W: Message ID
    opt Dispatcher running
        D->>S: Reserve pending deliveries for this reviewer
        D->>C: Queue "Check your Coordinator inbox."
    end
    C->>M: get_inbox on startup or reminder
    M->>S: Read unacknowledged reports
    M-->>C: Summary and evidence
    C->>M: review_result with decision and note
    M->>S: Record decision and acknowledge delivery together
```

The [dispatcher](../src/dispatcher.ts) runs for one authorized reviewer at a time. It leases due deliveries together and releases the SQLite write lock before invoking `codex queue`. Only the fixed reminder enters the chat as user input. The report remains in SQLite. Each Orchestrator and the Coordinator have independent inboxes.

A successful CLI call moves the batch to `awaiting_ack`. An acknowledgment can arrive first and takes precedence over a late CLI update. Expired leases and missing acknowledgments allow bounded retries. Exhausted deliveries become `needs_attention` and remain readable. A busy hint defers reminders. See [delivery timing and startup](../README.md#delivery).

On startup or a reminder, the reviewer reads `get_inbox`. Use `review_result` for completion and failure, `resolve_recovery` for a hold and `ack_message` for ordinary notices and blockers. A review decision and acknowledgment commit together. Replaying the same decision and note is safe. Conflicting decisions are rejected.

## The live side panel

`show_board` returns the current reviewer's scoped snapshot and points Desktop to the bundled [Skybridge React view](../src/views/show-board.tsx). Desktop chooses placement. The board requests fullscreen beside the conversation and offers **Expand** when displayed inline.

While visible in fullscreen, the board calls `get_board` every 30 seconds without starting a model turn. **Refresh** reads the latest snapshot immediately. Closing the panel stops its polling. Workers and a running dispatcher continue independently.

For pairing and reminder routing, see [accessing an existing board](findings.md#accessing-an-existing-board-from-another-chat).

## Where to look in the code

| Question                                   | Implementation                                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Which tools and views can Desktop call?    | [Server registration and session identity](../src/server.ts)                                                                        |
| What persists across restarts?             | [SQLite schema](../src/database.ts) for `sessions`, `tasks`, `task_dependencies`, `attempts`, `messages`, `deliveries` and `events` |
| Who can claim, update or review a task?    | [Store and transaction rules](../src/store.ts)                                                                                      |
| How do I run a board and enable reminders? | [Project setup and delivery](../README.md#run-one-project)                                                                          |
