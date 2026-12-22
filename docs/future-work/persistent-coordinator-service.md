# A persistent Coordinator service

**Design background · 21 December 2026** · The [Stage 9 plan](../reports/stage-9-persistent-coordinator.md) owns current scope, sequencing and evidence. Keep these design alternatives for reference, including later hosting and multi-instance work.

**Direction agreed with the user on 21 December 2026.** Keep authorized work recoverable when a chat closes, a Worker crashes, a harness restarts or a new Director takes over. Give a persistent local service responsibility for execution and continuity. Keep planning and judgment with the people and agents who own each decision.

The user raised SQLite concurrency as teams grow. The Director suggested measuring it first and treating service ownership as a separate design decision. The [Stage 8.9 report](../reports/stage-8-9-concurrency.md#phase-f-evidence) records the completed comparison. The [development pilot](../reports/development-pilot.md) supplied the first local workflow. The [9.3 trial](../reports/stage-9-persistent-coordinator.md#phase-93-evidence) tests operational ownership on the direct path. The bridge and shared writer below remain design alternatives. [Stage 8](../reports/stage-8-system-review.md#repeatability-results) remains complete. No service, migration, new chat, background activity or rollout is approved by this note.

Two related questions can be tested independently. [MCP Events](mcp-events.md) examines how to wake an idle reviewer. The [cloud Coordinator](cloud-coordinator.md) examines where supervision and the board must run when the Mac is offline.

## What we know today

At `241fff3`, the development build uses schema 15. The [installed 6H release](../reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery) remains on schema 13. The following diagram shows the development paths available for one board. Each process opens its own connection. Optional components run only when enabled.

```mermaid
flowchart LR
    C[Coordinator and Orchestrator chats] --> M[Desktop MCP processes]
    W[Desktop Workers] --> M
    V[Board view] --> M
    M --> B[(Board SQLite)]
    D[Foreground dispatcher] --> B
    R[Optional ACP runner] --> B
    G[Optional cloud gateway] --> B
    X[Cloud Worker] --> G
```

The [8.8 repeat](../reports/stage-8-system-review.md#external-objective-repeat) delivered two assignments and woke the reviewer without manual relays. The operator still selected a team, supplied the board and workspace paths, and started and stopped a dispatcher. A successful two-Worker run gives us a recovery and delivery scenario to preserve. It establishes no capacity limit.

### SQLite baseline

- [Initialization](../../src/database.ts) requests WAL for a new file. Opening an existing current-schema board takes an earlier return path. Inspect the effective journal mode when measuring an existing copy. The store configures a 5,000 ms busy timeout and foreign keys on each connection.
- [Write transactions](../../src/database.ts) use `BEGIN IMMEDIATE`. The [board summary](../../src/board-page.ts) and [history](../../src/board-history.ts) use read transactions. WAL lets readers overlap a writer. Each database still has one active writer. A busy timeout lets some contenders wait and can still end in `SQLITE_BUSY`. See [SQLite WAL](https://sqlite.org/wal.html), [transactions](https://sqlite.org/lang_transaction.html) and [busy handling](https://sqlite.org/c3ref/busy_timeout.html).
- A local in-memory probe of Node 26.7.0 reported SQLite 3.53.4 and `DEFAULT_WAL_SYNCHRONOUS=2` (`FULL`). The application leaves that choice to the runtime. This probe did not inspect the live board. Preserve full durability for approvals, spending and receipts. In WAL mode, [SQLite's synchronous settings](https://sqlite.org/pragma.html#pragma_synchronous) explain why `NORMAL` can lose recent commits after power loss.

### Where to measure first

| Path | Observed in the code | What to measure |
| --- | --- | --- |
| [ACP runner](../../src/acp.ts) and [job acquisition](../../src/acp-runs.ts) | A 500 ms timer calls the lease renewal. The idle loop checks the same lease and [takes a job](../../src/acp-driver.ts), which renews it again before checking the queue. At two iterations per second this can approach six update attempts per second per installed runner. | Count renewals, changed rows and commits separately. Test whether fewer renewals preserve cancellation, expiry and ownership checks. |
| [Team dispatch](../../src/desktop-delivery.ts) and [review reminders](../../src/dispatcher.ts) | Each pass opens a write transaction per target before determining eligibility, then checks the reviewer. With 16 targets and a two-second sleep, that can approach eight Worker lock requests per second plus the reviewer check. Empty reservations may write no rows. | Compare idle and busy loops. Try a read-only eligibility check followed by a transactional recheck before reserving a send. |
| [Integration application](../../src/workspaces.ts) | Publication to the filesystem occurs while the write transaction is open. The code rechecks the verified inputs and can undo publication on failure. | Time the lock, file publication and commit separately. Preserve stale-input rejection and recovery from interrupted publication. |

These estimates predate the [corrected measurements](../reports/stage-8-9-concurrency.md#corrected-measurements). The earlier implementation showed contention during bursts. Fifty reasoning Workers may generate fewer writes than a handful of polling processes.

## Proposed service boundary

Start with one local service responsible for a board. Existing MCP clients would keep their tool contracts and pass requests through a thin bridge. The service would validate identity, role, assignment, active permission and board scope on each action. A client must never acquire a role merely by naming it.

```mermaid
flowchart TB
    A[Coordinator, Orchestrators and Workers] --> M[MCP bridge]
    B[Board UI] --> M
    M --> I
    subgraph S[Persistent local Coordinator service]
        I[Identity and permission checks] --> Q[Scoped reads]
        I --> T[Task and review rules]
        T --> W[Shared write path]
        P[Scheduler and recovery] --> T
        P --> D[Delivery manager]
        P --> R[Worker manager]
        D --> W
        R --> W
    end
    Q --> DB[(Board SQLite)]
    W --> DB
    DB -->|Pending committed work| P
    D --> C[Authorized Desktop prompts]
    R --> H[Local ACP harnesses]
    R -. Optional .-> G[Cloud gateway]
```

Central ownership can simplify lifecycle management even if direct SQLite transactions prove fast enough. The [matched comparison](../reports/stage-8-9-concurrency.md#phase-f-evidence) favors a bounded shared writer for synchronized completions. Direct access remains competitive for staggered traffic. A queue in every MCP process would still leave multiple independent contenders. If a shared writer is selected, define limits, admission failures and fair scheduling so progress updates cannot starve cancellation or revocation. If the service is unavailable, clients should report it and reconnect without silently starting another writer.

### Who decides and who acts

```mermaid
flowchart LR
    U[User] -->|Objective and permissions| C[Coordinator]
    C -->|Delegated objective| O[Orchestrator]
    C -->|Direct assignment| W[Worker]
    O -->|Team assignment| W
    C -->|Approved actions| S[Service]
    O -->|Actions in scope| S
    W -->|Progress and evidence| S
    S -->|Receipts and pending decisions| C
    S -->|Team receipts and blockers| O
```

| Decision | Responsible party | Service responsibility |
| --- | --- | --- |
| Product direction and development scope | User and Director | Accept explicitly delegated development work through the dedicated development Coordinator. The Director retains direct repair capability and no production board role. |
| Work split, harness, reasoning effort and retry | Coordinator or assigned Orchestrator within grant limits | Validate scope, reserve resources and launch or notify an authorized Worker. |
| Interruption or uncertain external effect | Assigned reviewer, escalating to the owner when needed | Detect evidence of interruption, preserve receipts and request a decision. Silence alone cannot prove stoppage. |
| Verification, acceptance and application | Reviewer judges the evidence. The board owner controls application within user permission. | Run approved checks, bind the receipt to the inputs and apply only the accepted digest. |

### Delivery after commit

```mermaid
sequenceDiagram
    participant C as Coordinator
    participant S as Service
    participant DB as Board SQLite
    participant W as Worker
    C->>S: Assign a scoped task
    S->>DB: Commit assignment and pending delivery
    DB-->>S: Commit confirmed
    S-->>C: Return assignment receipt
    S->>W: Deliver authorized prompt
    W->>S: Claim current attempt
    S->>DB: Record claim and settle delivery
    W->>S: Submit result and evidence
    S->>DB: Commit result and pending review
    DB-->>S: Commit confirmed
    S-->>W: Return report receipt
    S->>C: Notify reviewer
    C->>S: Review evidence and decide
    S->>DB: Commit decision
    S-->>C: Return decision receipt
```

Use a committed pending record to wake the service immediately. On restart and periodically, reconcile outstanding records against actual claims, acknowledgments and active grants. If a process dies after sending but before saving confirmation, flag the uncertain delivery for inspection. A retry of an already committed request should return its receipt. Never infer that a missing response authorizes another external effect. Keep CLI and network calls outside write transactions.

## What must commit together

The [completion path](../../src/store.ts) updates the attempt, changes task state and posts to the reviewer in one transaction. [Schema 15 triggers](../../src/operational-state.ts) maintain current operational state from events. Preserve that boundary.

```mermaid
flowchart LR
    W[Worker report] --> T[One board transaction]
    T --> A[Attempt outcome and evidence]
    T --> B[Task awaiting review]
    T --> C[Reviewer message]
    T --> D[Event and operational state]
    T --> E[Delivery record]
```

| Data | Proposed treatment |
| --- | --- |
| Assignments, claims, cancellation, approvals, provider reservations, authoritative events, review and application receipts | Keep in one board database. Confirm success only after commit. [WAL across attached databases](https://sqlite.org/wal.html) cannot guarantee an atomic commit across files. |
| Progress and heartbeats | Consider coalescing redundant updates only if activity, lease expiry, inspection revisions and recovery decisions remain correct. |
| Performance samples | Try a separate telemetry store if useful. Compare immediate writes with a batch flushed at 50 ms or 100 samples, whichever comes first. These are experimental values. |
| Reviewed organizational knowledge | Allow an [independent memory service](memory.md#two-mcp-services) to ingest approved observations asynchronously. Memory availability must never decide whether an assignment is valid. |

Local board reads should stay scoped through the service. A direct database connection for an agent could bypass the MCP role checks. A shared OS account still requires the [Trusted execution assumptions](../architectur.md#trust-boundaries). Moving code into a process does not establish isolation.

## Multiple Directors and releases

Keep the [two versions and three environments](development-instance.md#two-versions-three-environments) distinct. Two Directors can discuss separate features with the user while one development Coordinator resolves overlapping ownership and integration order.

```mermaid
flowchart TB
    U[User] --> A[Director A]
    U --> B[Director B]
    U --> C[Production Coordinator]
    A --> D[Development Coordinator]
    B --> D
    D --> S[Stable development service]
    S --> DB[(Development board)]
    S --> T[Development teams]
    T --> X[Disposable candidate service]
    X --> F[(Test board)]
    X -->|Evidence| D
    C --> P[Stable production service]
    P --> PB[(Production boards)]
    P --> PT[Production teams]
```

Use separate identities, databases, credentials, workspaces and delivery routes. A candidate can fail without stopping management or production. Promotion requires separate review and rollout authorization. A future hosted service could use authenticated remote MCP and distributed runtimes. The local trial can answer lifecycle questions without choosing a hosted database or granting remote filesystem access.

## How to evaluate the direction

### Evidence for a possible Stage 9

The [8.9 comparison](../reports/stage-8-9-concurrency.md#phase-f-evidence) supports evaluating a single bounded writer for synchronized work. The optimized direct path is the development implementation. A shared service remains a proposal. The prototype assumed trusted private pipes and one driver. It neither authenticates external clients nor controls other SQLite processes.

| Design question | Evidence still required before adoption |
| --- | --- |
| Local supervision | Prove one owner per canonical board, a bounded start and drain, crash detection, explicit unavailable responses and reconnect without silent writer fallback. Separate operational health from permission to run. |
| Transport and write ownership | Bind identity to the connection, revalidate scope at execution and bound bytes and requests before admission. Exercise fairness under slow publication and audit idempotency per command across restarts. Decide how to fence older direct clients. |
| MCP compatibility | Preserve stdio, tool schemas, discovery changes, viewer scope, paged reads, decisions, denials and lost-response recovery. Compare real tool latency including serialization with direct access. |
| Worker lifecycle | Fence obsolete leases, preserve stopped-writer evidence and provider reservations, and require inspection of uncertain effects. Distinguish queued work from authorized delivery, and reminders from assignment sends. |
| Multiple instances | Test separate project, board, release, credential and workspace identities. Competing supervisors must agree which owns a board. Two board locks cannot arbitrate one destination. |
| Recovery and upgrades | Reconcile file hashes and verification with application receipts before resuming. Rehearse partial publication, draining, backup, migration and rollback on copies, including schema-skewed clients. |
| Eventual hosting | Measure network partitions, ambiguous replies, storage durability and isolation separately. Define authenticated remote authority and placement of files and verification. The local Mac experiment cannot select a hosted database. |

Recovery and lifecycle supervision are independently useful even on the direct path. A persistent process would also need an operator, diagnostics, upgrades and recovery when it fails. Test that trade-off with an interrupted real objective only under separate authorization.

### Possible Stage 9 · Persistent Coordinator service

The [current plan](../reports/stage-9-persistent-coordinator.md#development-checklist) supersedes the original sequence. Consolidation is 9.0. The completed [Experiment 12](../reports/stage-9-persistent-coordinator.md#91--experiment-12--implementation-requests) tested the development request path before lifecycle work. The user replaced the database ownership phase with a narrower supervision experiment. The original eight service steps now correspond to 9.2–9.9.

An operator might eventually use `coordinator start`, `status`, `stop`, `restart`, `upgrade` and `doctor`. Status should identify the instance, build, schema, database health, queue depth, running Workers by harness, pending reviews, blockers and uncertain deliveries. These commands are illustrative. Use the [current runbook](../operator.md) for today's project.

**When to revisit.** Return here when planning persistent execution, when multiple teams need independent supervision, or when observed lock waits affect delivery. The development instance is the first proposed workload. Hosting and multiple simultaneous Directors require separate evaluation. Keep [skill governance](../plans/stage-7-skill-governance.md) independently schedulable.
