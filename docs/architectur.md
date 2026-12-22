# Coordinator architecture

The user gives one objective to a **Coordinator**. For a small job the Coordinator assigns Workers directly. For a larger job it delegates to an independent **Orchestrator** chat that manages Workers, integrates their results and returns evidence for final review.

**Implemented in 1.4.0** — Both delegation paths share [one board](#ownership-and-review), [dependency checks](#task-readiness) and [supervised Worker recovery](#recovery-and-competing-updates). Independent tasks can run concurrently in [isolated workspaces](#isolate-edits-and-integrate-the-result). An optional [dispatcher](#returning-a-result-to-an-idle-reviewer) can run under macOS supervision. Configurable concurrency limits remain a design option.

**Target architecture · 22 December 2026.** The user chose [a hosted dot as Coordinator](#coordinator-delivery) with MCP Events. [Stage 16.7](plans/stage-16-event-driven-coordinator.md#167--retire-the-standalone-dispatcher) aims to preserve local Desktop delivery while removing the standalone dispatcher. The installed release still uses the dispatcher.

[Roles](#who-makes-each-decision) · [Scheduling example](#eight-tasks-three-workers) · [Desktop and SQLite](#how-the-chats-work-together) · [Cloud Worker design](#cloud-workers) · [Delivery](#returning-a-result-to-an-idle-reviewer) · [Side panel](#the-live-side-panel)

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

## Development requests and service ownership

**Experimental only.** The [development pilot](reports/development-pilot.md) and [Experiment 12](reports/stage-9-persistent-coordinator.md#phase-91-evidence) use disposable boards. The product still uses the [existing board connections](#shared-state). Neither the product nor the installed release has a Director role or implementation request tool.

```mermaid
flowchart LR
    D[Director outside the board] -->|Experiment 10| Q[Research request]
    Q --> C[Development Coordinator]
    D -->|Experiment 11 setup prompt| C
    D -->|Experiment 12| I[Implementation request]
    G[Operator grant] --> I
    I --> C
    C -->|Managed assignment| W[Worker]
    W -->|Report| C
    C -->|Review| B[(Disposable board)]
    B -->|Reviewed research answer| Q
    Q -->|Scoped status| D
    B -->|Accepted input and verified digest| A[Owner application]
    G -->|Separate permission| A
    A -->|Receipt and destination check| I
    I -->|Scoped evidence| D
```

The original research channel accepts only catalog questions. The [implementation channel](../scripts/implementation-channel.mjs) serves one request on a fresh board. The trusted launcher supplies the requester key outside the message. The operator binds its hash to the board, reviewer and exact Git scope. A request cannot create a task or approve an edit. The [Coordinator adapter](../scripts/implementation-review.mjs) binds the request, task, attempt and managed worktree in the allocator's transaction. Existing Desktop dispatch reserves delivery after that commit. A Worker claims through the normal dedicated connection.

The owner supplies the reviewed digest. The adapter takes an exclusive checkout hold and commits publication intent before calling the product application path. A disposable trigger requires a permit visible only in the authorized write transaction. That transaction binds the application event to the request. A reconnect compares the accepted attempt, sealed patch, current verification, receipt and source bytes even after workspace retirement. An intent without matching evidence requires inspection. No requester operation retries a send or publication.

The fixture trusts local identities and code under one OS account. Revoking the grant cannot stop a running shell. The private key is a test capability and the table and triggers have no production migration. A [proposed service](reports/stage-9-persistent-coordinator.md) would own one managed board, enforce grants, schedule authorized work and reconcile interruptions. A trusted runner would still need to control execution independently of turn metadata.

A queue acknowledgement, a claim, a verified candidate and an applied change are separate facts. [Uncertain delivery](findings.md#assignment-delivery-and-review-reminders) and [partial publication](findings.md#interrupted-file-publication) require inspection. The [8.9 writer comparison](reports/stage-8-9-concurrency.md#corrected-measurements) leaves optimized direct SQLite as the reference while service ownership and write strategy are evaluated separately.

[Stage 9.7](reports/stage-9-persistent-coordinator.md#phase-97-evidence) gives the assigned reviewer a [read-only recovery view](../scripts/implementation-recovery.mjs) through the pilot CLI. It reconstructs the last known send, checkpoint, provider and report evidence or compares each destination with the base and reviewed hashes. An exclusive `coordinator-pilot-publish.lock` in the Git directory covers independent pilot boards targeting that checkout. Normal success removes it. After interruption, inspect any remaining hold even if the application receipt is valid. Polling never clears the hold or replays a write.

### Foreground lifecycle experiment

[Stage 9.2](reports/stage-9-persistent-coordinator.md#phase-92-evidence) gives one [foreground process](../scripts/lifecycle-service.mjs) responsibility for an existing disposable implementation board's local request endpoint. The [client](../scripts/lifecycle-client.mjs) sends the requester key outside the JSON payload over a private Unix socket. Each request opens an existing direct Store and runs the original submit or status operation. The service has no queue, shared writer or authority to assign, review or apply.

The owner resolves the board's real path, rejects multiple hard links and reserves a private sibling directory before listening. It checks device and inode again for each request. SIGINT or SIGTERM closes admission immediately. The directory remains reserved until connections finish, even after the socket name disappears. A five-second timer closes stalled connections. Synchronous database or filesystem work can still delay shutdown.

After a hard stop the client reports `unavailable` and leaves the reservation alone. A failed connection cannot establish whether a write committed. The [rehearsal](../test/lifecycle.test.mjs) observes process death and reconciles the exact request before removing its own stale files and explicitly starting a new owner. This protects cooperating services in the trusted fixture. Other SQLite clients still have their existing direct access. The next experiment separates the right to dispatch an assignment from ordinary board access.

[Stage 9.9](reports/stage-9-persistent-coordinator.md#phase-99-evidence) exercised two direct Desktop teams on separate boards and destinations. Restarting a foreground dispatcher with the same targets preserved a queued assignment. The supervised request still binds one Worker and existing files. Multi-Worker service execution remains unverified.

[Stage 9.8](reports/stage-9-persistent-coordinator.md#phase-98-evidence) added a protocol, build and schema header to the [pilot client](../scripts/lifecycle-client.mjs). The listener verifies the release package at startup and checks the build marker and board on requests. Health and status use read-only connections. With an active requester key, `{op: "health"}` reports readiness for this listener, build and board only. It cannot attest to Worker health or an outstanding external send. Drain still requires stopping independent writers separately.

### Operational supervision experiment

[Stage 9.3](reports/stage-9-persistent-coordinator.md#phase-93-evidence) uses one foreground [supervisor](../scripts/implementation-supervisor.mjs) for one approved implementation request. It runs separately from 9.2 intake. The operator binds a fresh private key to the submitted payload, board, repository scope, reviewer and selected Worker. Reviewer and Worker stdio processes still use their own Store connections. No MCP tool changes or product migration.

The supervisor holds a transaction on an empty file beside the canonical board, following the [VM supervisor](../src/verification-vm.ts) pattern. It holds no long transaction on the board. The file stays in place when a process dies. A successor must acquire the lock and inspect the grant, current attempt and receipts again. The [allocator](../scripts/implementation-review.mjs) commits intent before provisioning Git. An intent without a bound attempt blocks another checkout.

On this disposable board only, a trigger requires a function registered on the owner's connection to reserve a send. Existing claims still settle the receipt directly. The [simulated receiver](../scripts/research-reconcile.mjs) can prove acceptance or permanently reject an exact ticket. An unknown outcome stays on hold. Only an explicit matching approval after rejection permits one retry through the [existing reservation checks](../src/desktop-delivery.ts). The process then watches task state until stopped. Restart is explicit.

[Stage 9.5](reports/stage-9-persistent-coordinator.md#phase-95-evidence) adds an optional listener to this disposable pilot. The operator supplies the sender and commits a reviewer selection before waking the listener. A periodic scan also discovers the selection and terminal reports. An assignment claim settles the Worker send. Only a reviewer decision settles the separate reminder. The pilot restricts the reminder lease to the selected Worker's terminal report and holds uncertain sends for inspection. Ordinary dispatch retains its existing retry rules.

[Stage 9.6](reports/stage-9-persistent-coordinator.md#phase-96-evidence) optionally binds a scheduled assignment to a [trusted controller](../scripts/implementation-worker.mjs). A fixed lease and an execution handle guard the claim, progress, checkpoint and report. Explicit transfer rotates the proof. The controller reserves one synthetic request before spawning a writer and records the response separately from process closure. Revocation blocks protected writes and the monitor stops the direct child. Ordinary Desktop turns do not use this controller.

The [tests](../test/supervisor.test.mjs) assume a private stable directory, one local account and cooperative processes. A process with arbitrary SQLite or filesystem access can bypass these controls. Desktop has no demonstrated equivalent of the simulator's permanent rejection. Ordinary reminder retries, publication and Worker execution remain separate decisions.

## Trust boundaries

The [trust specification](../SPEC.md#stage-81--trust-and-acceptance) separates authority from model choice. The Director can develop the product directly without acquiring a production identity. Operators control deployment, provider access and external actions. Only the designated reviewer decides a report. Only the owner can apply a verified integration within the user's authorization.

**Trusted · installed.** Local Desktop processes and the CLI share the user's filesystem permissions. The store enforces roles for normal requests. Pairing and a worktree cannot isolate a process that can access the same SQLite file, shell credentials or destination. Treat acceptance as a workflow decision. Verify final changes independently before relying on them.

**Restricted · development pilot.** A trusted controller owns a disposable [RestrictedBoard](../src/restricted-worker.ts). It creates a fresh Worker identity with no usable pairing code. It checks the required protection before assignment, prepares any owned worktree, then connects an operator-selected transport. Never expose these controller methods through a Worker tool. The prototype trusts the controller to identify the reviewer and choose the intended process.

~~~mermaid
flowchart LR
    R[Trusted reviewer] -->|Assign and review| C[Controller]
    C --> D[(In-memory board)]
    C -->|Owned files only| W[Disposable worktree]
    P[Worker process] <-->|Private MCP pipe| C
    C -.->|Reviewed candidate copy| V[Proposed isolated verifier]
    V -.->|Bounded result| C
~~~

The connection carries authority. Its private grant expires after at most 15 minutes. Replacement, revocation, closure, termination of the attempt or loss of the controller ends access. A new connection needs a reviewer decision. Check the receipt after an uncertain send. The Worker receives criteria and owned paths without the reviewer UUID, pairing code or checkout directory. The controller uses [shared operations](../src/worker-tools.ts) for progress, blockers, completion, failure and optional file reads and submissions. The Worker cannot call the board, reviewer, integration or grant-management operations on that channel.

**Isolated · unavailable.** This pilot protects the MCP interface within a shared account. It cannot confine arbitrary shell code. The target design separates Worker execution, reviewer control and verification. Keep SQLite, reviewer credentials, the source destination and approval authority outside both execution guests. Start verification from a separate, reviewed copy with a fresh environment. Reject an unavailable protection level. See the [Microsandbox evaluation](reports/stage-8-system-review.md#microsandbox-evaluation).

### Repository preflight

In development, [preflight](../src/workspace-preflight.ts) separates eligibility to copy a source from permission to edit named files. Only a registered reviewer can inspect a proposed allocation. Git uses the committed tree and looks up selected blobs by object ID. Plain directories are checked before snapshotting. Reject private names and unsupported entries even outside the edit list. Return bounded diagnostics, limits and available snapshot identifiers. The preview creates no reservation. [Review the source separately](../README.md#repository-preflight) for secrets outside the name policy.

For a managed Codex assignment, [workspaces](../src/workspaces.ts) rechecks and provisions privately before publishing the attempt and workspace in one SQLite transaction. Recheck competing reservations under the write lock and discard a new checkout on rollback. [ACP launches](../src/acp-runs.ts) also reserve paths while queued and recheck at preparation. The reservation scope is one board and source root. Separate boards do not coordinate writers. Delayed preparation remains available for checkpoint recovery and older clients.

Use literal paths in [Git and Node](findings.md#literal-paths-in-git-and-node). An intentional same-file overlap requires separate non-ACP checkouts under the same reviewer at the same base. It confers no automatic merge decision. Apply the existing reviewed resolution rule except for explicitly requested combination of compatible new tests. Preflight grants no shell isolation.

### Bounded integration verification

The [development CLI](../src/cli.ts) accepts the [reviewed profiles](../README.md#bounded-verification) on the reviewer or owner's behalf. The [workspace service](../src/workspaces.ts) clears the previous pass and records a start event in a short transaction. Its event ID identifies this run. A newer run supersedes the older one even if the newer check fails. SQLite remains available while the [runner](../src/verification.ts) works.

~~~mermaid
flowchart LR
    R[Reviewer or owner] --> S[Check inputs and invalidate old pass]
    S --> P{Approved profile}
    P -->|Trusted host| H[Bounded process group]
    P -->|Explicit VM| V[Fresh offline guest]
    H --> C[Confirm exit and cleanup]
    V --> C
    C --> D[Recheck deadline, snapshot and current inputs]
    D --> B[(Record bound receipt)]
    B --> A[Owner checks acceptance and applies digest]
~~~

The [process supervisor](../src/verification-process.ts) builds a minimal environment and bounds combined output, time, pipe drainage and process-group cleanup. The VM CLI has an independent 150-second watchdog. Its [VM supervisor](../src/verification-vm.ts) checks a dedicated 0.8.7 installation, takes a private runtime lock, reconciles prior work and journals a fresh name. The [SDK controller](../src/verification-guest.ts) inspects policy before transfer, checks the exported files in Linux before and after execution and destroys the guest. On every controller exit the supervisor independently checks the inventory, directories, sockets and VM processes, using the pinned CLI for forced removal. Unknown state blocks success. Host checks retain the user's OS permissions. Guest verification does not isolate the Worker or confer independent reviewer authority.

Only a successful, current run can write the receipt. It includes base, tree, input IDs and submission hashes, candidate digest, profile and command digest, backend, tools, duration, output count, result and cleanup. The verification event binds the receipt to this reviewer, integration and run. No new schema is required. The event digest detects stale or mismatched records within the trusted store. A same-account actor with database write access remains outside that guarantee. Submission and application check this binding and the owner must still accept the current inputs. Superseded, legacy or failed checks cannot authorize a new application.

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

## Worker reasoning and reviewed retries

The Coordinator selects the requested effort for a direct Worker. For a delegated objective it may set an inclusive range. The Orchestrator chooses the effort on its own child assignments. The [store](../src/store.ts) checks the reviewer and range before enrollment. [SQLite](../src/database.ts) also rejects assignments that bypass a range or a previously selected retry level.

The board returns [delivery parameters](../src/reasoning.ts) for the authorized reviewer to apply when sending the assignment. Only the harness can apply a reasoning setting. The reviewer matches the Worker and turn before recording the model and effort observed in Desktop. This is reviewer-supplied evidence. The MCP server checks identity, ownership and replay consistency but cannot independently attest to the harness setting. The board distinguishes a missing value from a mismatch. No model reasoning text is stored.

A reviewer can attach a higher level to a reasoned requeue of a terminal report. The review, acknowledgment and retry choice commit in one transaction. The subsequent assignment reads the previous attempt's choice and issues a fresh attempt ID. Review replay never sends a prompt or creates an attempt. Previous evidence, observed settings and the retry reason remain inspectable. See [the local and cloud trial](reports/stage-6b.md) and [operator steps](../README.md#worker-reasoning).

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

Dependencies govern **when** work may start. [Stage 5](reports/stage-5d.md#stage-5-isolation-and-trial-checklist) addresses **where** Workers edit. Assign disjoint files in a shared checkout. Isolate overlapping changes and resolve them during integration.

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
| `events` | Complete assignment, progress, review and delivery history |
| `attempt_activity` | Latest task event ID, kind and time per attempt |
| `cloud_routes` | Durable remote routing, grant generation and approval state |
| `operation_sources` | Unique hook and verification receipt keys with their event kinds |
| `verification_heads` | Latest verification start ID by integration |
| `workspaces`, `submissions` | Source, base, owned paths, restoration history and exact checkpoint or final bytes |
| `integrations` | Attempt IDs, merged bytes, digest, verification, application and retirement |

SQLite uses foreign keys, write-ahead logging and a busy timeout. Short write transactions serialize changes from independent clients. A read transaction gives the board a consistent snapshot. Local filesystem access remains a trust boundary.

### Build identity and operator diagnostics

[Package metadata](../package.json) supplies the product version for the server and Worker adapters. The [release digest](../src/release.ts) identifies executable contents independently of Git history. A build can come from uncommitted changes or be reproduced at several revisions. [Local evidence](../scripts/releases.mjs) associates a verified build and CLI schema with a fingerprint of the code, configuration, lockfile, scripts and tests. The [build command](../scripts/build.mjs) records a completed check only after all gates pass with unchanged inputs and the same bundle. These local records confer no trust or permission. [Inventory and recovery](operator.md#release-management) keep older releases available even when their schema is obsolete.

A running server checks the loaded, on-disk and selected IDs separately. [Diagnostics](../src/failures.ts) provide stable codes with fixed actions for common operator failures. Preflight includes a remedy for each issue. Harness probes fail before provider setup if the chosen executable is missing or incompatible. The foreground dispatcher keeps transport stderr out of reminder evidence. A timeout requires reconciliation of the current receipt and process before any retry.

### Operational state and upgrades

Schema 15 [backfills current state](../src/operational-state.ts) from existing events in the migration transaction. An SQLite trigger updates those tables when an event is inserted. This includes writes from older connections, although an upgrade still requires quiescent writers. The operational tables contain no session proofs. History remains intact. The recovery observation foreign key still references an event, so deleting history would require a separate design.

The [paged reader](../src/board-page.ts), [legacy export](../src/board-history.ts) and attempt inspection use the latest task activity independently of the displayed event window. Abandoned attempts determine recovery counts. A hook key prevents duplicate notices. A verification receipt must match the latest start for the integration and the stored receipt source, even after a failed recheck. The [typed task rules](../src/task-state.ts) validate lifecycle changes. Independent SQLite triggers reject invalid edges, while application checks still establish authority and attempt ownership.

The [operator command](../scripts/board.mjs) checks schema metadata without launching a potentially migrating legacy CLI. The [upgrade procedure](../README.md#upgrade-an-existing-board) binds a source version to a verified build. The [migration runner](../src/upgrade.ts) keeps a read connection to detect concurrent commits through SQLite data_version and checks file identity. It takes an online backup, copies the completed snapshot for rehearsal and checks the target release again under the source write lock. Integrity and foreign key checks run before commit. A pin change alone cannot convert a board.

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

The MCP tool `send_message` saves a message in the recipient's inbox. Workers read that inbox with `get_inbox`. For manual delivery, the operator uses Desktop's `send_message_to_thread` with direct permission.

### Managed Desktop delivery

**[16.7 development rehearsal](plans/stage-16-event-driven-coordinator.md#167-local-desktop-delivery).** On a disposable board, the [stdio process](../src/server.ts) that handled an approved write can call the existing queue transport after commit. A second connection can acquire the SQLite write lock before the recorder returns. No local MCP subscription is needed. The normal server and HTTP preview have no automatic sender.

The [test launcher](../test/desktop-commit.test.mjs) gives each participating connection the same reviewer, named Workers, delivery mode, optional reply recipient, starting attempt ID and expiry. The [rehearsal](../src/desktop-trial.ts) binds the first attempt per Worker after that ID, even across reconnects. Only mail from those claimed assignments can prompt the reviewer. Each writer can set one timer for known mail. SQLite arbitrates competing timers using the existing leases. A silent commit from another process can still go unseen. Keep the existing dispatcher in use until recovery and the packaged comparison pass.

The [schema 16 research path](operator.md#automatic-research-delivery) stores explicit local research scope on the attempt as part of assignment. Migration leaves all existing attempts unmarked. SQLite prevents scope changes and workspace attachment. The Store checks before provisioning and again at claim. Cloud grants exclude research attempts. The foreground dispatcher requires a separate operator choice, exact local targets and the active assignment. Research and workspace delivery share the send ledger, claim receipt and inbox loop. An interrupted queue call can still require inspection. Read-only scope limits managed operations under the shared-account trust model.

The [external repeat](reports/stage-8-system-review.md#external-objective-repeat) verified this sequence on two disjoint files. Setup includes preauthorizing the exact chats and edit scope, selecting a shared board and source, and starting the foreground dispatcher. Workers include stopped-writer evidence in their reports. The owner reconciles the entire inbox on wake-up and confirms the workspaces are safe to retire.

The development [foreground dispatcher](../src/desktop-delivery.ts) receives an explicit reviewer and Worker list from the authorized operator. It binds each target to one attempt, checks the reviewer, assignment state, local root and prepared checkout, and reserves the send in SQLite. It uses the [existing queue transport](../src/dispatcher.ts) outside the transaction. Only fixed wording and a numeric reference cross into Desktop. A reviewer reply is associated with the current blocked attempt and can wake the selected Worker once. [Operator instructions](../README.md#managed-desktop-delivery) describe manual paths, limits and recovery.

The [8.9 polling checks](reports/stage-8-9-concurrency.md#phase-c-evidence) in development skip an empty Worker or reviewer reservation using read-only eligibility hints. A Worker target stays bound to the first observed attempt even before preparation. Positive hints repeat eligibility under the write lock. A new item after a negative hint waits for the next pass. Explicit confirmed retries go directly through reservation.

Schema 14 adds `desktop_sends`. The attempt and purpose identify a send. Each confirmed retry advances its generation. An interrupted sender leaves a durable reservation. Claiming the work or acknowledging the reply records receipt in the same transaction. The sender cannot overwrite that evidence even if its response arrives late. The board remains authoritative about work state. A queue receipt cannot claim an attempt, resolve a blocker or accept a report. Existing reviewer reminders keep their own retry budget.

[Role-specific discovery](../src/desktop-catalog.ts) uses the current identity at list time and signals a tool list change on registration. A dedicated Worker connection also limits calls and registration. Store permissions still apply on each request. A host may retain the older list. The dedicated connection does not revoke another connection or limit shell access. The legacy greeting survives only as an [offline fixture](../test/fixtures/show-greeting.html). Earlier release digests still include it.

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

## Registered local ACP adapters

[Stage 6H](reports/stage-6h-acp-adapters.md) uses schema 13. A trusted developer adds an [adapter](../src/acp-adapter.ts) to the [compiled registry](../src/acp-registry.ts). Reviewer tools and the operator runner use the same catalog. Only the local foreground runner starts an executable. A board may select a registered ID and settings. It has no control over module paths, arguments, credential sources, endpoints or profiles. Ordinary Desktop delivery stays separate.

| Boundary | Responsibility |
| --- | --- |
| Registry and adapter | Name the provider, supported models, allowed efforts, authority unit, startup checks, permission policy and prompt guidance. Keep model-dependent settings in the adapter. |
| [Runner](../src/acp.ts) and [driver](../src/acp-driver.ts) | Resolve one selected adapter, check prerequisites before claiming work, track leases and deadlines, reserve turns and fence shutdown. Never reassign on silence. |
| [ACP v1 client](../src/acp-stdio.ts) | Negotiate stdio, create a fresh session, confirm model and effort by their adapter-specific select IDs, check updates and cancel. Only the adapter may grant a supported one-time permission. Ignore foreign session activity. |
| Provider and credentials | [MiniMax](../src/minimax-relay.ts) receives validated requests from a private loopback relay. Only the runner resolves its [credential](../src/minimax-credentials.ts). [Antigravity](../src/antigravity.ts) retains its own Google sign-in, profile checks and tool guard. |
| Billing | [Request approvals](../src/acp-provider.ts) bind the harness, provider, data and limits. Subscription and metered credentials have separate checks. [Turn grants](../src/acp-grants.ts) bind a harness and one launch to exact inputs and a bounded turn count. Neither unit estimates spending. |
| [Run ledger](../src/acp-runs.ts) and [Worker MCP](../src/acp-worker.ts) | Validate reviewer, task, active delivery, lease, workspace and report authority independently of harness permissions. A terminal receipt belongs to the reviewer. No adapter accepts its own work. |

The upgrade replaces the closed SQL list with harness IDs on the existing run and runner rows. Existing request approvals belong to OpenCode. Existing Gemini grants become Antigravity turn grants. The insert triggers check the matching route, and a run cannot switch grant or harness. Existing request fingerprints and queue order are retained. An earlier build's installed jobs stay scoped to that build. An old executable cannot reopen schema 13. Stop writers and reconcile outstanding effects before a separately authorized upgrade.

### Add a compatible harness

1. Start with the [isolated example](../scripts/acp-example/adapter.mjs) and [independent process](../scripts/acp-example/agent.mjs). Implement the contract under src, using a fixed trusted executable, private profile, minimal child environment and an empty cwd. Give it a stable ID. Validate the model and any effective inherited effort before delivery. Supply the option keys and explicit session and permission checks. A different wire vocabulary can be translated inside the adapter. Keep unsupported capabilities disabled.
2. Choose an existing policy only if the new path actually enforces it. Request accounting currently supports the MiniMax relay. A new metered provider needs its own request validation and credential handling before it can be enabled. For bounded turns validate the provider-specific grant fields, pass the common fields to the strict grant parser and decide whether to serialize runs. Authentication, payment authority and available quota are separate checks. Never pass a provider secret into an unrelated process.
3. Register the adapter once. Keep historical IDs stable. Rebuild and check the advertised harnesses, models and denied combinations. Extend the [catalog expectations](../test/adapters.test.mjs) deliberately. Use the [compatibility rehearsal](../test/compatibility.test.mjs) to exercise the actual entry points. It substitutes one registry in a temporary bundle, without a runtime extension switch.
4. Test wrong settings, update drift, permission denial, profile inheritance, cancellation, expired leases, uncertain sends, receipt races and independently verified files on disposable data. Exercise the actual harness with a scripted provider first where possible. Obtain separate authority before real data or subscription use. Record executable versions, grants, observations and operational limits.

## Local Antigravity pilot

The [Stage 6G candidate](reports/stage-6g-gemini-antigravity.md) uses schema 12. Existing runs and runner leases retain OpenCode as their default. Both paths use the reviewer allowlist, the [run ledger](../src/acp-runs.ts), a single installed runner per reviewer, [stdio transport](../src/acp-stdio.ts) and the scoped Worker MCP server. Select one harness per foreground process. The other queue waits. A board admits one unexpired Antigravity lease at a time. [Subscription grants](../src/acp-grants.ts) are keyed by launch UUID and cover a single reviewer, build, task, model, effort, exact data plan and one to four turns within one hour. Each queued turn consumes a slot. A new or replayed follow-up must also come from the run's original project and build. The MiniMax relay and its request accounting stay separate.

[Antigravity](../src/antigravity.ts) uses a fresh profile, an empty working directory and a custom agent on the Mac. Google sign-in remains inside the CLI. Check the personal tier, profile, model and thought_level before delivery. Refuse requests outside the assigned MCP tools. A hook provides a second denial for built-in helpers. The MCP server rechecks the current attempt, lease, installed runner and grant on every operation. Only synthetic trials are verified. Hooks and worktrees share the operator's OS account.

## Local OpenCode pilot

The [Stage 6C pilot](reports/stage-6c-opencode.md#development-checklist) established text assignments and managed worktrees. [Stage 6D](reports/stage-6d-opencode-release.md#production-upgrade-and-native-connection) supports these assignments on existing boards. Upgrading to schema 11 preserves Codex assignments and grants no OpenCode access. Desktop still owns ordinary chat delivery. The [reviewer tools](../src/server.ts) record a launch, report status, queue a follow-up or request a stop. A separate [foreground runner](../src/acp.ts) owns OpenCode across reviewer reconnects. See [operator instructions](../README.md#local-opencode-workers).

The [schema 9 migration](../src/database.ts) adds `acp_runs`, `acp_turns` and an empty `acp_reviewers` allowlist in the existing upgrade transaction. Schema 10 adds the managed runner records described below. Old disposable Stage 6C ACP fixtures already contain experimental tables and must be recreated. The runner and local grant commands open an explicit existing board without migrating it. Only the trusted local operator CLI exposes grant changes. Like other local commands, this assumes a trusted OS account with access to SQLite.

Granting a Coordinator access leaves every Orchestrator disabled until separately enabled. The store checks the reviewer and task on launch and the grant on follow-up and acquisition. SQLite checks new runs and turns. Disabling a reviewer cancels queued turns, signals active runs to stop and removes the grant in one transaction. Status, stop, recovery and review remain available to the responsible roles. Historical Worker identities remain reserved. Approval to spend or transmit data is a separate decision.

| Boundary | What it enforces |
| --- | --- |
| [Run and turn records](../src/acp-runs.ts) | Launch atomically checks reviewer scope, prerequisites and requested effort, reserves a fresh Worker UUID and saves the first request. Each request UUID identifies one payload. While enabled, replays return current status and a conflicting reuse fails. |
| [Delivery](../src/acp-driver.ts) | A runner takes one queued job for its reviewer. It confirms the model and effort, records the ACP session separately from the board identity and reserves each turn before sending. The run ID identifies the first turn in Coordinator. No transcript replay authorizes delivery. |
| [MiniMax credentials](../src/minimax-credentials.ts) | The operator [selects a source](../README.md#choose-a-minimax-credential-source) for the foreground runner. After checking prerequisites, it resolves the key once from the environment or OpenCode’s local API entry. Control commands skip saved credentials. Board input cannot select a file or grant provider access. |
| [OpenCode adapter](../src/opencode.ts) | OpenCode 2.6.7 uses ACP protocol 1, a private server, a fresh profile and an empty working directory. Ordered rules deny tools by default. The adapter and [relay](../src/minimax-relay.ts) share the same list of four reporting tools plus two scoped file tools for managed assignments. Prompt context leaves the machine when using a real provider. |
| [Worker MCP connection](../src/acp-worker.ts) | The runner claims the assignment. The Worker can report progress, a blocker, completion or failure. The assignment, Worker and lease come from the connection. SQLite checks access under the same lock as each write. |

The runner renews a 15-second lease every half second. It bounds startup to 30 seconds, a prompt to three minutes and idle follow-up time to five minutes. Status exposes the latest tool state, turn stop reasons, reported token counts and any terminal receipt. Only an idle, unfinished attempt can receive another turn. Repeated status checks leave the lease unchanged.

A stop first revokes tool access, then the runner requests ACP cancellation and waits for exit. A report that won the race stays in the inbox. An expired lease produces `interrupted` and blocks new Worker writes. The runner never reclaims that run. An abrupt crash can leave the private profile behind. The reviewer must inspect receipts, effects and process state before [recovery](#recovery-and-competing-updates). A lost response cannot prove that the provider received nothing.

After a terminal report commits, the runner gives ACP five seconds to finish. It then cancels a stalled turn and records `report_grace_elapsed`. This leaves the receipt intact for independent review. A missing report never triggers this shortcut.

### Installed runner lifecycle

The [installed release](reports/stage-6d-opencode-release.md#installed-runner-rehearsal) packages the runner and the restricted MCP server in `acp.mjs`. OpenCode starts that same artifact with `serve`. The [release verifier](../src/release.ts) reads the CLI schema header to select the file list. The digest includes the runner from schema 10 onward. Earlier builds keep their original five-file digest. Removing the runner from a new build fails verification.

The [operator commands](../README.md#manage-an-installed-runner) use the selected release and an explicit board path. The server records the canonical project directory and build on each installed launch. The foreground process checks the pin, installation path, contents and selected harness prerequisites. With the [v2 adapter](plans/stage-16-event-driven-coordinator.md#166-opencode-2-qualification), it probes the account-local CLI and its ACP command through the same macOS sandbox as the Worker. Older releases retain the v1 path and catalog check. Development and migrated schema 9 jobs have no installed scope and remain separate.

The [v2 launch](../src/opencode.ts) restricts outbound IP traffic to localhost for OpenCode and its children. This still permits other loopback services and does not isolate filesystem access. The parent alone holds the provider key. It supplies an ephemeral relay token through the child environment and binds the model variant to the approved effort. M3 uses `none`. Flash requires a specific level. The [ACP client](../src/acp-stdio.ts) verifies the agent, version and session settings. Each provider reservation independently checks the actual outgoing settings.

In development the timer still renews every 500 ms. The idle loop checks ownership and queued work by reading. Job acquisition rechecks both and renews under the write lock.

In each board, `acp_runners` records one renewable 15-second lease per reviewer. The row identifies the project, build and active run. A private token guards renewal and release so a stale process cannot displace its successor. The [queue](../src/acp-runs.ts) reserves the job and records the active run in one transaction. The job lease cannot outlive the runner lease. Stop signals the matching runner and revokes active work through the existing stop path. The process also checks for a changed pin. A restart can take queued jobs only. A lease expiring after delivery leaves the previous attempt for inspection and recovery.

### MiniMax approvals and reservations

The [subscription-only path](../README.md#minimax-subscription-only) binds the operator's verification of disabled automatic Credits to the existing approval JSON. The stored fact is a human check, never a provider readback. The runner requires the matching credential mode at pickup and reservation. It checks the fixed MiniMax quota endpoint with the same in-memory subscription key at startup and before each model request. Pending network operations hold no SQLite lock. Revalidate the turn and approval after lookup. A failed quota check sends no model request and consumes no model reservation. Failure after reservation retains the original charge. The existing relay remains the only route to MiniMax model traffic.

[Schema 11](../src/database.ts) adds `acp_approvals`, a nullable approval ID and denial reason on each run, and an `acp_sends` ledger keyed to approvals and turns. The [local operator](../README.md#approve-minimax-requests) issues one approval per enabled reviewer and queue. The board file, reviewer, project and build separate installed scopes. Development has a separate scope with no installed project or build. Migrated jobs have no approval and cannot inherit one. Only a new assignment can use a new grant.

[Launch](../src/acp-runs.ts) checks the [policy](../src/acp-provider.ts) after resolving any inherited effort in the assignment transaction. A failed check rolls the assignment back. A repeated request ID returns the recorded run. Follow-ups require the original approval. Before dispatch the [relay](../src/minimax-relay.ts) validates the body and binds it to the same active turn throughout upload. The reservation transaction checks the reviewer, current attempt, run and runner leases, observed and outgoing settings, workspace scope, grant and balance. SQLite also checks the active turn and balance on insert. Every accepted HTTP request gets its own reservation, including multiple requests within one turn.

The reservation commit is the authorization point. A revocation that commits first blocks the send. A request that already won may still reach MiniMax. The runner calls the fixed endpoint immediately after commit, outside the database lock. A crash in that gap can consume allowance without a send. The runner records HTTP EOF independently of the final event. The [v2 replay](../scripts/acp-stalls.mjs) exposed automatic retries after a partial response. A relay error or EOF without a complete `message_stop` now closes that run to further sends and requests ACP cancellation. No reservation is refunded. Review receipts remain independent.

Limits cover requests, encoded request bytes and requested output tokens. A monetary ceiling would require an enforceable pre-send bound for every billed input, output and additional charge, a verified price schedule and atomic reservation of the worst-case amount. Refuse an unknown bound before offering such a guarantee. This build reports neither price estimates nor invoice amounts. ACP usage can be missing and never sets the balance.

### Reviewed OpenCode retries

The [mixed trial](reports/stage-6c-opencode.md#first-high-timeout) exposed an interruption between sealing a patch and reporting. A Worker may now include an explicit summary and evidence in `submit_changes`. The workspace service validates ownership and writes the files, then records the seal and report under one SQLite transaction. A caught failure rolls back the transaction and restores the files. A process crash still requires inspection of the actual checkout. A seal without a report leaves the attempt open.

The reviewer records the gap and next effort in the same [review transaction](../src/store.ts) used for Codex. A fresh launch inherits that choice and checks model support before committing the new assignment. The original report, decision and sealed patch remain attached to the prior attempt. The new session starts with the task title and criteria, optional reviewer-supplied `instructions` and the assigned file scope. The adapter never copies the private review note into the prompt. The request fingerprint includes the instructions, and reserving the first turn clears their queued text. Later follow-ups use their own message body.

### Concurrent worktree isolation

The development pilot can reserve concurrent jobs from one queue. An installed runner processes its reviewer's queue serially. The reviewer binds the configured source, exact base and sorted ownership list to the request. Before claim, the runner checks its configured root, then provisions a detached worktree through the [workspace service](../src/workspaces.ts). SQLite rejects workspace attachments outside that plan.

The model has no general filesystem or shell tools. The per-attempt server offers `read_file` and `submit_changes` only when a worktree is attached. It derives the attempt from the lease, verifies the checkout and enforces the exact path list. Submission checks the starting snapshot, writes a bounded UTF-8 patch, checks the resulting bytes and seals the receipt. If sealing fails it rolls the file writes back. Successful completion requires a sealed submission. Review and cleanup remain separate actions.

This is an application-level boundary for trusted local processes. A Git worktree does not sandbox arbitrary programs running under the same OS account. The [mixed-team trial](reports/stage-6d-opencode-release.md#verified-live-integration) used a disposable installation. The production upgrade left the packaged runner stopped.

## Cloud Workers

### Installed cloud gateway

The [6E release](reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) preserves Desktop stdio and adds a separate, opt-in [gateway](../src/cloud-gateway.ts). The operator selects one mode at startup. The single-operator trial used a private ChatGPT connection on disposable data. OAuth was rehearsed locally with synthetic access tokens. See [operator instructions](../README.md#installed-cloud-worker-gateway).

```mermaid
flowchart LR
  C[Cloud Worker] --> P[Private MCP connection]
  P --> T[Secure MCP Tunnel]
  T -->|Private mode| U[Unix socket and per-run secret]
  T -->|OAuth mode| H[Loopback HTTP and account token]
  U --> A[Session, proof and attempt checks]
  H --> A
  R[Local reviewer] -->|Control socket| A
  R --> D[Desktop stdio]
  A --> S[Coordinator Store]
  D --> S
  S --> B[(SQLite board)]
```

**Catalog.** The verified CLI header selects the [release file list](../src/release.ts) independently of SQLite version. The digest includes `cloud.mjs`, `cloud-tools.json` (OAuth) and `cloud-private-tools.json` alongside the six existing files. The [catalog generator](../src/cloud-catalog.ts) hashes the sorted definitions with a fixed placeholder, then binds that SHA-256 ID into the registration schema. The two modes have different security metadata and IDs. The installer verifies both manifests against the server and the [seven allowed names](../scripts/cloud-tools.json). A stale literal fails before challenge creation. A correct ID is public and conveys no authority. Only a fresh native check establishes remote discovery.

**Access.** In OAuth mode the [HTTP adapter](../src/cloud-http.ts) validates a signed access token for the selected subject on each tool call. In private mode it serves HTTP over a Unix socket in an owner-only directory and requires a per-run header from the dedicated tunnel client on tool calls. This checks the local transport. It provides no account identity. The trusted local account and unshared app are part of the boundary. Revisit OAuth before sharing or hosting.

**Assignment.** In both modes the [grant layer](../src/cloud-grants.ts) binds registration to an opaque session and a random short-lived proof. The reviewer independently matches the challenge in the intended Worker thread before local approval. Someone with connection access, session metadata and the proof could replay the grant while valid. The proof can appear in tool traces. Never put a durable key in a tool call.

**Lifetime.** An explicit existing database is opened without migration. The process holds the grant hashes in a connection-local SQLite TEMP table. The approval and revocation events persist alongside the current route. The latest approval or revocation ID identifies the grant generation. Only an approved generation can authorize a request. The grant, expiry, current task and generation are checked in the same transaction as a protected write. A new approval fences an old connection. An approved attempt stays on the cloud path even after revocation. Local workspace and ACP attempts cannot be converted. A restart loses every pending registration and grant while preserving earlier receipts.

**Operation.** A separate Unix socket accepts local commands for one board, reviewer and build under the trusted OS account. The [tunnel supervisor](../src/cloud-tunnel.ts) supplies the key by file reference and configures one local destination. In private mode the child reads the per-run secret from its minimal environment. A stale pin, expired health check or client exit prevents further access. The release never starts the gateway automatically. Remote account configuration, board access and actual Worker launch require separate authorization.

### Earlier disposable pilot

**Stage 5 pilot, disposable boards only.** The Coordinator, reviewers and authoritative SQLite board stay on the Mac. [Experiments A–C5](reports/cloud-workers.md) tested routing and isolation. [Trial 1](reports/stage-5a.md) verified one cloud Worker writing through a separate [stdio adapter](../src/cloud.ts). [Trial 2](reports/stage-5b.md) verified two cloud Workers sharing that adapter under an independent local Orchestrator. Both paths use the same assignment, evidence, review and [recovery rules](#recovery-and-competing-updates). The cloud adapter runs from the working copy, outside the installed Desktop release.

```mermaid
flowchart TB
    R[Local reviewer] -->|Start via Codex CLI| W[Codex Cloud Worker]
    R <-->|Observe and resume via Desktop| W
    W -->|Native tool call| P[Connected custom MCP app]
    P -->|Secure MCP Tunnel| T[Tunnel client on Mac]
    T -->|Shared stdio| A[Worker adapter]
    R -->|Local stdio| M[Coordinator MCP]
    A --> S[Coordinator Store]
    M --> S
    S --> D[(Project SQLite)]
```

### Launch and follow a chat

Use the Codex harness for the demo. With direct user authorization in the acting chat, start a Worker with `codex exec --cloud` in the intended environment. Record the thread ID as soon as the CLI emits it. Resolve its host in Desktop before sending work. If launch or delivery is uncertain, inspect the existing thread before retrying.

Track each response by host, thread and turn. Read the matching turn and evidence after a completion notice or cursor reset. A chat can still appear active after its turn completes. Only the assigned reviewer can accept a result.

### Route each call and check its authority

The custom MCP app reached a stdio child on the Mac through an outbound tunnel. This path needs no public listener on the Mac. Direct HTTPS over Tailscale also worked from the cloud shell, but that configuration did not add a native tool to the Worker.

Keep [Desktop pairing](../src/server.ts) on separate local connections. Its single paired identity cannot represent several Workers sharing a tunnel process. The cloud adapter should expose only the Worker operations needed for the assignment. Keep the DevTools preview, board snapshots, pairing administration and reviewer actions off the tunnel.

| Question | Source of truth |
| --- | --- |
| Which chat should receive a prompt? | Desktop host and thread ID. Use the turn ID to reconcile the response. |
| How do we route this tool call? | Treat `openai/session` as an opaque routing hint. The trials correlated it with a known chat using a fresh marker. No equivalence to the Desktop thread ID was established. |
| What may this caller do? | Authenticate the caller and require an independently approved, expiring binding to one board, Worker and attempt. The tunnel credential covers the connection. Session metadata alone grants no permissions. |

The [pilot](../src/cloud-pilot.ts) uses the [shared grant logic](../src/cloud-grants.ts) and returns a public challenge and private proof on registration. Neither grants board access on its own. The local reviewer verifies the challenge in the intended thread and approves that exact Worker and attempt within five minutes. Approval consumes the challenge, retires the unused Desktop pairing code and replaces any prior grant for that attempt. The 15-minute grant requires the same session and proof on every call. SQLite stores keyed hashes of both in a pilot-only table. The process holds the key, so a restart requires fresh approval.

For delegated work the Orchestrator approves each child grant. Within one adapter process, a chat with a valid grant for an open attempt cannot receive a second grant for a different open attempt. A rejected approval preserves the existing grants. The Orchestrator receives blockers and child reports. The Coordinator reviews the integrated objective after the Orchestrator has verified the children.

The proof is visible to the Worker and can appear in tool traces. This design tests assignment authorization on a disposable board. It provides no account OAuth or protection against disclosure of both the proof and session metadata. See [pilot setup](../README.md#disposable-cloud-worker-pilot).

Resolve the binding on every request. Reject missing, unknown, ambiguous or expired mappings. Check the current attempt and allowed operation in the [Store](../src/store.ts), in the same transaction as any write. Recovery or reassignment must invalidate the old grant immediately, even if the chat remains connected. Issue a fresh grant for the replacement attempt.

The Store lets a Worker inspect its own abandoned attempt. The cloud adapter must withhold historical fields when serving current work. After a lost report response, the reviewer can reconcile the recorded receipt without reopening write access.

### Isolate edits and integrate the result

[Trial 3](reports/stage-5c.md) used a separate repository sandbox for each cloud Worker. [Stage 5D](reports/stage-5d.md) paired local Git worktrees with prepared cloud sandboxes. The Orchestrator assigns, inspects and reviews through the same board in both cases. Local Workers use the pinned client and an explicit pilot database. Cloud Workers use a reviewer-approved grant through the adapter. In 5D the Director handled launch, delivery and file transfer. The [5E replay](reports/stage-5e.md) used managed submissions and integration. Workspace isolation protects files during editing. Two Workers can still return incompatible changes.

1. **Set the scope.** Record the repository, approved commit and tree, owned paths and checks. In the first message, limit read-only work to preflight and specify the exact edits and checks authorized after assignment, approval and claim. Confirm each Worker’s actual Git output and clean status before editing. Local changes may be absent from the published base.
2. **Preserve the checkpoint.** Save the partial changes, file hashes and side effects. For a planned pause, confirm that the attempt remains current and the files still match before resuming. If the Worker stopped and needs replacement, follow [supervised recovery](#recovery-and-competing-updates) and give the replacement a fresh attempt.
3. **Review the returned files.** Compare the actual bytes with the evidence and inspect the diff, including new files. Keep changes outside the assigned scope out of integration. Avoid exposing raw tool traces or credentials in reports.
4. **Combine in isolation.** Apply the reviewed changes against the common base. Stop on an overlap and inspect both versions against the original. Record the resolution. Run combined checks on the published base and on an isolated copy of the intended destination if it differs.
5. **Accept and integrate.** The Orchestrator verifies each child and the combined result. The Coordinator checks the destination for intervening edits and applies only the reviewed changes. Preserve unrelated user work and verify the final checkout.

For a [prepared cloud checkout](../README.md#prepare-a-repository-worker), verify the repository mount and the installed dependencies separately. The setup machine records the Node and pnpm versions, platform, architecture and a digest of the manifest, workspace settings and lockfile after a successful frozen install and full check. A Worker checks that record and local executables before assignment. A match does not prove that every dependency is intact. Run the full suite in each edited checkout and again after combining the edits. If preparation is stale, refresh the environment before launching new Workers.

The prepared checkout can lag behind the published branch even when all dependency checks pass. Stop on a mismatch by default. An [explicitly authorized refresh](../README.md#prepare-a-repository-worker) binds a known clean starting revision to an exact public target and tree. Never overwrite a dirty checkout to satisfy preflight.

After an interruption, keep the old workspace separate. Confirm that its writer has stopped, compare the partial file with the recorded digest and have the reviewer recover the observed attempt revision. Transfer only the inspected checkpoint into a new workspace. A resumed chat must inspect its old attempt before writing. SQLite rejects superseded updates, while the separate directories keep the replacement’s files out of the original writer’s normal path. Managed submissions transport scoped changes. Worktree isolation does not restrict a local process with filesystem access.

If the board later moves to a hosted service, move the authenticated interface and authoritative store together.

### Managed workspaces

[Stage 5E](reports/stage-5e.md) separates board authority from file operations. SQLite binds a workspace to an attempt. A trusted local process selects the source root and creates private directories. A cloud Worker receives the base and owned paths and returns file contents through its existing attempt grant. It never chooses a path on the Mac. No workflow requires an agent to copy file bytes through the Director chat.

The [Orchestrator skill](../.agents/skills/coordinator-orchestrate/SKILL.md#manage-code-workspaces) directs review. The [workspace service](../src/workspaces.ts) checks reviewer identity, current attempts and one common base. The [filesystem layer](../src/workspace-files.ts) provisions the checkout and checks path ownership. The Orchestrator inspects and combines sealed submissions against one base. Overlaps with different content require a recorded decision. An isolated candidate is verified by a local check command chosen by the operator. Only the Coordinator applies accepted changes after comparing the destination again. For delegated code work the final candidate must cover all accepted managed attempts before the Orchestrator submits success. The Coordinator checks the reported digest and applies the full candidate while reviewing the objective. A checkpoint from a stopped attempt can seed a new local workspace. Cleanup retires the working files independently of the stored evidence.

A caught application error can undo published files. The [interrupted publication rehearsal](findings.md#interrupted-file-publication) shows why a process death requires inspecting destination hashes separately from the SQLite receipt. The current path has no automatic filesystem recovery after a hard stop.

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

The [macOS controller](../scripts/reminders.mjs) keys the launchd job by database path and reviewer UUID within the current user's GUI session. It checks the existing schema and role read-only, verifies the release contents and launches that exact CLI with an explicit database and recipient. A second start leaves the running build in place. The controller discards the temporary job definition after loading it. Logout removes the job. Manual dispatch remains independent.

The job, the Desktop app and the reviewer's MCP connection have separate lifetimes. An interrupted dispatcher may have queued a reminder before recording success. A replacement waits for the lease deadline before sending again. The [Stage 6 replay](reports/stage-6.md) tested dispatcher relaunch, reconnect and review replay. A closed Desktop app or unloaded chat may require the user to reopen the reviewer.

A successful CLI call moves the batch to `awaiting_ack`. An acknowledgment can arrive first and takes precedence over a late CLI update. Expired leases and missing acknowledgments allow bounded retries. Exhausted deliveries become `needs_attention` and remain readable. A busy hint defers reminders. See [delivery timing and startup](../README.md#delivery).

The decision transaction moves `deliveries.next_at` forward by 30 seconds for due, pending, zero-try completion and failure reports in the same inbox when the decided report was awaiting acknowledgment. The reviewer rechecks the inbox immediately. This avoids a second wake during overlapping reviews without marking the entire session busy. An undelivered or slow first turn still has the usual retry budget.

On startup or a reminder, the reviewer reads `get_inbox`. Use `review_result` for completion and failure, `resolve_recovery` for a hold and `ack_message` for ordinary notices and blockers. A review decision and acknowledgment commit together. Replaying the same decision and note is safe. Conflicting decisions are rejected.

### Coordinator delivery

Design new coordination workflows for a hosted dot such as Buddy. The user can [plan and review in the Director chat](future-work/cloud-coordinator.md#one-board-and-two-conversations). The dot manages the approved objective and follows up with Workers. The Mac stays online to run Coordinator MCP, enforce grants, execute local work and keep the SQLite board. Both routes use the same assignment, evidence and review rules.

[Stage 16](plans/stage-16-event-driven-coordinator.md#findings-and-proposed-design) uses the existing Orchestrator role for one delegated objective. The owner keeps final acceptance. This path is outside the installed release.

The [16.1 listener](../src/dot-events.ts) runs separately in an [offline replay](plans/stage-16-event-driven-coordinator.md#161-offline-replay). Skybridge verifies the callback and signs the wake. The existing inbox lease controls delivery. The reviewer still needs the paired session, proof and current reference to decide the report. The test host supplies a simulated subject. The private Worker gateway supplies no subscriber identity.

The [16.2 request board](../src/dot-requests.ts) stores the operator's approved brief and binds its request ID to the objective and first attempt in the same transaction as delegation. The Director can submit and check status through a local channel without joining the board. The [offline handoff](plans/stage-16-event-driven-coordinator.md#162-offline-handoff) returns only the original decision and, after acceptance, a finding with approved source references. Reviewer proofs stay in memory. Each new pairing invalidates the previous one across connections. The extra table exists only on disposable request boards.

In [16.3](plans/stage-16-event-driven-coordinator.md#163-offline-mixed-review) the host keeps the subscription filter separate from each job's queue, proof and reference. After owner acceptance it can attach the same reviewer's next paired board. The [mixed assignment](../src/dot-mixed.ts) uses the existing cloud grants and ACP run ledger. It reserves both assignments together and returns a stored correction reason on a fresh cloud attempt.

Each mixed report carries a JSON array of up to 16 file and line citations within the approved inputs. The request board derives the final citations and report IDs from the two current acceptances, local first, and checks the local exit and outstanding sends. It rechecks those links before releasing the owner's accepted finding. The host still supplies task identity and revision observations. The reviewer and owner check what the cited lines establish.

For [16.4 recovery](plans/stage-16-event-driven-coordinator.md#164-offline-recovery), the trusted host calls `followReview` in the [recovery fixture](../scripts/dot-recovery.mjs). Call `signal()` at startup, on reconnect, after watch changes and after controlled commits including decisions. Call `stop()` at shutdown. The listener tries any eligible reminder through the existing inbox lease, then reads the objective, attempts, receipts, outstanding messages and ACP state together. The host keeps one timeout for the earliest relevant lease, retry, expiry or missed callback check. The latter runs once 30 seconds after observed task activity. A silent attempt stays available for inspection. Recovery never starts a Worker.

Each new disposable request board stores a random wake ID per request. A trigger changes it in the delivery transaction on confirmed delivery or when the last attempted message is acknowledged. This preserves the ID across an uncertain send even if the owner gets an unrelated reminder. Callback and signing material stay in memory. Only the latest pending verification may replace the watch. A restarted listener needs fresh pairing and subscription. Replacement invalidates prior cloud approval. The new reviewer can decide saved reports and recover accepted citations, while an unfinished remote assignment requires inspection.

| Reviewer | How work resumes | Status |
| --- | --- | --- |
| Hosted dot | MCP Events wake the dot for approved work and unresolved decisions. Native Codex Cloud callbacks handle routine follow-ups in the same task. | Target for development. Tested on disposable boards only. |
| Local Desktop reviewer | The dispatcher queues inbox reminders. The [team dispatcher](../src/desktop-delivery.ts) also delivers authorized Desktop assignments and blocker replies. | Installed and supported with cloud access off. |

**One reminder sender per reviewer.** Keep Worker delivery independent of reviewer selection. The current team dispatcher also polls the reviewer's inbox, so it cannot run unchanged alongside an event sender for that reviewer. A webhook receipt leaves the decision outstanding. The [recovery fixture](../scripts/dot-recovery.mjs) reuses the dispatcher's SQLite leases and retries. In the [interrupted mixed review](plans/stage-16-event-driven-coordinator.md#167-interrupted-mixed-review), the second report arrived while the first awaited acknowledgment. One scheduled event brought Buddy back to read both. Only the first report spent a retry.

**[16.7 candidate](plans/stage-16-event-driven-coordinator.md#167-first-implementation).** The same timeout also considers every current assigned, running or blocked child while the pairing and watch are active. The candidate checks at assignment update plus 60 seconds until claim, then at claim plus 60 seconds. Progress cannot postpone that check. The earliest deadline wins even while a sibling needs review. When inspection discovers mail already due after publication, the same timer schedules the next turn in 1 ms. Normal lease and retry checks still apply. An overdue attempt stays visible to the trusted host alongside the reviewer step. It causes no repeating scan. Concurrent signals share one reconciliation and retain a pending signal for a fresh read after delivery settles.

The [private listener](../src/dot-events.ts) uses the [request grant](../src/dot-requests.ts) to select current completions and questions from blocked managed Desktop Workers with a received assignment and active workspace. Only the newest blocker ID per attempt qualifies, including on a replay. Answering it cannot expose an older question. The recovery snapshot also skips a question superseded by a later blocker on the same attempt between the same participants. The original message and delivery record remain available locally. The same IDs govern the notice, reminder deadline and lease. The [dispatcher](../src/dispatcher.ts) checks the scope again under the reservation lock. Other mail stays available for local inspection. The event carries only the review reference and reason. The paired reviewer reads question text as untrusted data and can answer by blocker ID. SQLite records the direct reply and the blocker acknowledgment together. The acknowledgment note links the reply ID. A matching retry for the current question returns that ID. A changed answer or a stale attempt fails.

The host reconciles on controlled operations even if a response is lost. An observed writer exit is another opportunity to signal. A silent independent commit after the last check can still escape discovery. Keep the existing local dispatchers and the Events reservation for hosted reviewers. Never start a second reminder sender as a fallback. No filesystem watcher runs in the candidate.

The [15B.6 comparison](reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) stopped Desktop dispatch before starting the hosted watch. One subscription served two approved jobs. Each had a fresh board, event reference, cloud task and expiring reviewer grant. The Mac scheduled one recovery wake when a review stopped. Returning to local operation was tested separately with cloud off. Automatic transfer of an active review between hosts remains unverified.

### Foreground reviewer rehearsal

The [16.6 private trial](plans/stage-16-event-driven-coordinator.md#166-live-project) uses a separate [development fixture](../scripts/dot-project.mjs). One temporary catalog advertises both roles. After an operator checks Buddy’s public challenge, the host can verify a separate watch credential and restrict the callback destination. A second challenge binds the reviewer to the submitted objective. Only the paired session can present its proof and reference. This verifies possession for one run. It provides no signed-in account identity. The existing Worker grant still checks the cloud session, proof and attempt.

For a mixed brief, Buddy receives the cloud task’s exact criteria when approving it. The local Worker receives its own instructions through ACP. The approved project files cover both assignments. Each Worker uses only its subset. A claim in the native cloud task releases the local run. Each completed report can wake Buddy for review. Blockers still need a separate response path. The trial leaves the packaged listener and normal catalogs unchanged.

The [16.5 candidate](plans/stage-16-event-driven-coordinator.md#165-installed-rehearsal) adds [review.mjs](../scripts/dot-foreground.mjs) to the CLI-declared [release digest](../src/release.ts). Older formats retain their file lists. The child checks its installed path, package bytes and temporary pin before opening an existing request board. It rechecks the marker and pin on host calls and before delivery. It runs only in the [offline rehearsal](../README.md#rehearse-the-foreground-reviewer-offline).

The trusted parent verifies the subject outside MCP. The [fixture](../test/dot-installed.test.mjs) simulates that verification. On private Node IPC, send a sequence number `seq` with each request and match replies by that number. Start with `mode: "verified-subject"`, `subject`, the fixed HTTP loopback `callback`, request `id` and `reviewer`. Check the returned build and challenge. After independent confirmation send `operator` and `challenge`. Keep the returned proof private and use the filter for subscription. The host supplies `method`, `params` and verified `authInfo` separately to the [stateless MCP handler](../scripts/dot-rpc.mjs). Never forward caller-selected control fields or trust identity in tool arguments. The candidate exposes `read_trial_reports`, `review_trial_report`, `answer_trial_blocker` and one event. It has no network control endpoint or Worker launch command.

By default the answer only writes mail. For one [separately authorized reply prompt](operator.md#managed-desktop-delivery), the trusted host can also supply `replyTo` with a single Worker UUID in `worker` and an attempt ID in `attempt` at startup, with an absolute `COORDINATOR_WORKSPACE_ROOT`. This permission ends with the foreground grant. After commit, [Desktop delivery](../src/desktop-delivery.ts) checks that the exact answer is the eligible unread message, reserves the existing receipt and queues fixed text. A duplicate call cannot retry a reserved or uncertain send. The Worker acknowledges the reply separately.

The host uses `op: "health"` for the build, last recovery step and any overdue attempt IDs, and `op: "signal"` to reconcile. The listener also signals after subscription changes and tool calls, including error paths. A private directory beside the canonical board reserves one foreground process through shutdown and receipt recording. The child refuses hard links. The unique reviewer binding predates delegation and reserves Events for that identity on this board, including during outages. Both Desktop dispatch commands check before starting. The shared [dispatcher](../src/dispatcher.ts) rechecks before leasing a Desktop reminder. Other reviewers retain their usual delivery path.

## The live side panel

The [board reader](../src/board-page.ts) resolves the reviewer in a SQLite read transaction and applies owner and team predicates to each query. Counts and attention queues are independent of the latest task or event page. Recovery uses the [current activity record](#operational-state-and-upgrades) for that attempt and the shared stale threshold. The inactive roster excludes open work and unacknowledged correspondence. Archive filters change no state.

The default response bounds preview rows and text. A page uses an exclusive descending ID boundary with one extra row to detect continuation. Session IDs order the combined Worker and Orchestrator page. Each cursor binds the reviewer, section, task and filter. Authorization is checked again at each read. New records can appear ahead of the cursor and state changes can move an item between filters. Start over to reconcile changes. The [legacy snapshot](../src/store.ts) remains explicit through `get_board` or the CLI. See [page arguments](../README.md#read-a-paged-board).

Message bodies come from the current recipient's inbox. Task evidence and delivery status retain the existing reviewer permissions. The integrations page checks receipts against their current candidates before showing verification details. Workspace and integration pages omit patches and absolute checkout locations. Opening a page cannot acknowledge a message or retry a reminder.

`show_board` returns the current reviewer's selected page and points Desktop to the bundled [Skybridge React view](../src/views/show-board.tsx). Desktop chooses placement. The board requests fullscreen beside the conversation and offers **Expand** when displayed inline.

While visible in fullscreen, the board calls `get_board` every 30 seconds without starting a model turn. **Refresh** repeats the current selection immediately. A changed viewer or coordinator invalidates the refresh. Closing the panel stops its polling. Workers and a running dispatcher continue independently.

`show_mission_control` opens a second [Skybridge view](../src/views/show-mission-control.tsx) on the same server. Reviewers share the bounded snapshot and read additional pages through `get_board`. The `tasks/attention` filter selects decisions by reviewer and recovery holds by owner. It counts each task once. Exhausted reminders are a separate recipient-specific query. [Manual refresh](../src/mission-control.ts) checks the reviewer and board identity and rejects older snapshots. Neither view needs a remote asset or a second database.

The [Director observer](../src/observer.ts) is a local connection mode outside SQLite sessions. A [local command](operator.md#director-observation) puts the board owner ID, expiration time and code digest in a private file beside the database, keyed by Director thread. A new grant atomically replaces the old one. The server recognizes the distinct code prefix at registration and skips enrollment and inbox delivery. An observer connection stays restricted even after expiry or revocation.

The [Desktop catalog](../src/desktop-catalog.ts) advertises `show_mission_control` before registration so a Director can use the first tool list after binding. Opening the view or reading its resource still requires a reviewer or a valid observer grant. Known Workers and dedicated Worker connections never list the tool.

Observers open, paginate and refresh through `show_mission_control` alone. The server checks the grant on each read, uses the selected owner as the board boundary and returns only explicitly selected fields. The attention list spans blocked, in-review and stalled tasks across teams. Activity omits event text because it can duplicate private messages. Observer and reviewer cursors are distinct. The original board, `get_board`, correspondence and all writes remain unavailable to observers.

For pairing and reminder routing, see [accessing an existing board](findings.md#accessing-an-existing-board-from-another-chat).

## Where to look in the code

| Question                                   | Implementation                                                                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Which tools and views can Desktop call?    | [Server registration and session identity](../src/server.ts)                                                                        |
| What persists across restarts?             | [SQLite schema](../src/database.ts) for `sessions`, `tasks`, `task_dependencies`, `attempts`, `messages`, `deliveries` and `events` |
| Who can claim, update or review a task?    | [Store and transaction rules](../src/store.ts)                                                                                      |
| How do I run a board and enable reminders? | [Project setup and delivery](../README.md#run-one-project)                                                                          |
