---
id: "9"
title: Persistent Coordinator service
status: completed
owner: director
depends_on: ["8.9"]
current_phase: null
---

# Stage 9 · Persistent Coordinator service

**Completed on disposable boards.** [Two Desktop teams](#phase-99-evidence) delivered verified changes without manual relays. The single-Worker service path passed separate scripted replays. The [subsequent project upgrade](#project-upgrade-and-recovery) installed the core release only.

## Objective and scope

Let a Director submit a bounded implementation objective, leave the conversation and return to a verified result or an explicit request for review. The [development instance](../future-work/development-instance.md) is the first use case. Keep the Director outside the board and free to work directly. The Coordinator owns assignment, review and application. A local service would preserve the work and enforce decisions across restarts.

Start with a disposable local board and synthetic repository. Keep existing MCP contracts and direct operation available on boards outside service management. Defer remote hosting, autonomous spending, multiple simultaneous Directors on a shared destination, production installation and migration. Chat creation, delivery, provider use and publication each retain their own authorization requirements.

## Acceptance criteria

- A reconnecting requester can recover its reviewed result or see which decision is pending. A request cannot grant access to a board, authorize edits or choose its own reviewer.
- At most one service owns a managed board. After interruption, preserve committed decisions and reconcile uncertain effects before continuing. A stale client or Worker cannot change the result.
- Existing MCP clients retain tool discovery, visibility, denials and receipt semantics. Operators can drain, diagnose, recover and roll back on copies.
- Repeat a bounded external objective across teams with a controlled interruption. Independently reproduce the verified change, match the application receipt, account for every unresolved effect and count setup and relays.

## Findings and proposed design

[Stage 8.9G](stage-8-9-concurrency.md#corrected-measurements) compared database access patterns. [Experiments 1–11](development-pilot.md) tested delegation, recovery evidence and execution ownership. They answer different questions.

| Decision | Evidence and consequence |
| --- | --- |
| Keep optimized direct SQLite as the reference. | [Idle polling](../findings.md#sqlite-writes-during-idle-polling) fell from 35 write attempts to two. A bounded writer helped synchronized bursts, but all strategies missed deadlines with an 800 ms hold. Repeat measurements through the actual service before selecting a writer. |
| Test the request path first. | [Research](development-pilot.md#experiment-10--live-research-delegation) returned four reviewed answers. [Implementation](development-pilot.md#experiment-11--live-implementation-and-verification) still required a manually supplied objective. Test that gap on the existing Store before adding a daemon. |
| Treat delivery, action and review as separate facts. | [Harness observations](../findings.md#worker-turns-and-director-requests) show that repeated submissions with one client ID can produce distinct turns. A matched turn can still lack a claim. Inspect an uncertain send before retrying. |
| Reconcile the filesystem as well as SQLite. | [Interrupted publication](../findings.md#interrupted-file-publication) can leave changed bytes without a committed application receipt. Stop for inspection on any mismatch. |

See the [proposed service boundary](../future-work/persistent-coordinator-service.md#proposed-service-boundary) and [architecture](../architectur.md#development-requests-and-service-ownership) for roles, transport assumptions and deferred decisions.

## Component review

Keep the original fixtures available as regression tests. The decisions below describe how to use them when building the service. No runtime module imports a pilot adapter.

| Component | Decision | Required change or limit |
| --- | --- | --- |
| [Request channel](../../scripts/research-channel.mjs) | Adapt | Keep requester-scoped IDs, conflict rejection and reviewed projections. Replace the in-process port, test table and catalog-only payload with a versioned request and independently bound identity. |
| [Research fixture](../../scripts/research-fixture.mjs) | Keep for tests | Retain temporary boards and real stdio clients. Replace the scripted opt-in with stored, revocable scope. Do not infer permission from task text. |
| [Restart](../../scripts/research-restart.mjs) | Adapt | Bind assignment and send reservation transactionally. Replace title matching and the single-attempt assumption with explicit request, task and attempt references. Hold ambiguous allocations. |
| [Queue reconciliation](../../scripts/research-reconcile.mjs) | Replace simulated transport | Keep retry arbitration tests. The simulated queue can prove permanent rejection. Desktop did not establish that guarantee. |
| [Delivery evidence](../../scripts/research-evidence.mjs) | Adapt | Keep read-only correlation and an unknown outcome for incomplete history. Recheck the installed harness version before depending on fields. |
| [Wake-up](../../scripts/research-wakeup.mjs) | Adapt | Require a fresh successful claim before acting. Replace the fixed prompt and synthetic criteria with verified scope. Send duplicate or interrupted work to review. |
| [Interruption](../../scripts/research-interrupt.mjs) | Keep for tests | Retain both process interruption points. Inspect the action record since board receipts can look identical. |
| [Claims and turn selection](../../scripts/research-claims.mjs) | Replace test enforcement | Keep ownership, transfer, rollback and revocation checks. A trusted runner must control the execution proof. Turn metadata alone cannot authenticate it. |
| [Stage 8.9 benchmark](../../scripts/concurrency/audit.mjs) | Keep as reference | Preserve corrected measurements. Evaluate a supervised writer under real transport and recovery costs before adoption. |
| [Managed workspaces](../../src/workspaces.ts) and [delivery](../../src/desktop-delivery.ts) | Reuse product paths | Continue using existing scope, verification and application checks. Replace temporary trial wrappers and foreground setup only as equivalent behavior is verified. |

## Decision history

| Date | Decision | Effect | Authority |
| --- | --- | --- | --- |
| 2026-12-21 | Consolidate the pilot with 8.9G and preserve eleven experiments. | Merge experimental files locally, establish the regression baseline and prepare the plan. | User approved 9.0. |
| 2026-12-21 | Make Experiment 12 the first new milestone. | The [earlier sequence](../future-work/persistent-coordinator-service.md#possible-stage-9--persistent-coordinator-service) began with lifecycle. Insert implementation intake first and shift the eight service phases to 9.2–9.9. | Director proposal for remaining work. |
| 2026-12-21 | Run 9.1 on `codex/stage-9-1` from local main `b525af5`. | Reuse the pilot and direct Store. Preserve separate requester, reviewer, edit and application authority. Leave 9.2, integration and activation out of scope. | User authorized implementation, isolated verification and local branch commits. |
| 2026-12-21 | Run a real pair, then a fresh pair after a discovery failure. | Bound each foreground run to one assignment and one reminder on its own disposable board. No paid providers. | Separate direct user approvals for the first live trial and the repeat. |
| 2026-12-21 | Integrate 9.1 and publish the consolidated branch. | Fast-forward `main` to `118917b` and carry forward the [simplicity guidance](../../.agents/skills/coordinator-director/SKILL.md#keep-the-system-simple). Keep 9.2 a separate decision. | User authorized consolidation and push. |
| 2026-12-21 | Limit 9.2 to one foreground owner on disposable boards. | Reuse the 9.1 channel and direct SQLite. Add only the reservation needed through drain. Defer database ownership and any writer decision. | User authorized 9.2 and local branch commits. Director selected the [small experiment](#phase-92-evidence). |
| 2026-12-21 | Integrate 9.2 and publish the consolidated branch. | Fast-forward `main` to `3f3f95e`. Keep the foreground adapter experimental and the original 9.3 checklist open for discussion. | User authorized integration, verification and push. |
| 2026-12-21 | Reconsider database ownership after independent review of 9.2. | Replace the original 9.3 tests below with one authorized operational supervisor, direct MCP clients and recovery on disposable boards. Defer writer comparisons and legacy writer exclusion. A reproducible counterexample is a valid result. | User authorized revised 9.3 research, implementation, isolated checks and local commits from `a8f7e8e` only. |
| 2026-12-21 | Keep direct SQLite and restrict the two operations that proved unsafe on a disposable board. | A lock alone left a manual allocation path and an independent dispatcher. Guard provisioning and reservation. Keep reviewer judgment, ordinary MCP clients and production schema unchanged. | Director experiment within revised 9.3. Product adoption and later phases remain user decisions. |
| 2026-12-21 | Integrate the 9.3 experiment into `main` at `b9276a6`. | Keep 9.4 open for discussion. The experiment used direct clients and simulated delivery. | User authorized integration, verification and push. |
| 2026-12-21 | Run 9.4 as a compatibility check on `codex/stage-9-4` from `05941cc`. | Compare direct MCP clients with supervision absent, active and interrupted. Interpret “prove viewer access cannot mutate state” as testing board reads and the existing read-only status connection. Defer a separate viewer identity. | User requested 9.4 only. Director selected the narrow experiment. |
| 2026-12-21 | Run 9.5 on top of local 9.4 in the same isolated worktree. | Use one submitted request and one reviewer selection. Compare a post-commit wake with a missed signal. Keep uncertain sends on hold even after timeouts. Reuse the existing assignment and reminder receipts. | User requested 9.5 and approved two disposable local Codex threads with scripted loopback responses. No live board or installation. |
| 2026-12-21 | Run 9.6 in the same isolated worktree. | Bind the 9.5 assignment to one trusted local runner. Exercise copied credentials, transfer, lease loss, checkpoint retention and spending with synthetic calls. | User requested 9.6 only. No new chats, paid calls or live changes. |
| 2026-12-21 | Integrate 9.4–9.6 together. | Fast-forward local `main` from `05941cc` to `a99c73d`. The controller remains experimental. | User approved local commit and integration. No publication, activation or 9.7 work. |
| 2026-12-21 | Run 9.7 on `codex/stage-9-7` from `7ac1eff`. | Reconstruct reviewer guidance from existing receipts. Kill a disposable publisher between file writes, compare both hashes and check a second board targeting the same checkout. No automatic repair. | User approved the next phase. No rollout or live data. |
| 2026-12-21 | Integrate 9.7 into local `main`. | Fast-forward from `7ac1eff` to `e8d59e5`. Keep recovery in the disposable pilot. | User authorized integration. No push, activation or 9.8 work. |
| 2026-12-21 | Run 9.8 from `13cd9ed` on `codex/stage-9-8`. | Rehearse active WAL backup, drain, migration and paired release rollback in temporary projects. Check client compatibility and read-only health. | User requested 9.8. No production pin or live board changes. |
| 2026-12-21 | Integrate 9.8 into local `main`. | Fast-forward from `13cd9ed` to `9f6412c`. Keep the listener and operations rehearsal experimental. | User authorized commit and integration. No push, activation or 9.9 trials. |
| 2026-12-21 | Run 9.9 on `codex/stage-9-9` from `9ffdbca`. | Two local teams repeat the ms objective on independent boards. Interrupt one foreground dispatcher after a recorded assignment and reconcile before restart. | User authorized six Desktop chats, follow-ups, disposable edits, tests, application and temporary dispatchers. No live changes or publication. |

## Development checklist

### 9.0 · Research consolidation and prototype adoption

- [x] [Integrate the pilot](#phase-90-evidence) as experimental code and preserve [all eleven experiments](development-pilot.md).
- [x] Combine [8.9 and pilot findings](#findings-and-proposed-design) and record the [component decisions](#component-review).
- [x] Establish [40 regression checks](#phase-90-evidence) on the merged build and verify the saved benchmark evidence.
- [x] Link the plan from the [roadmap](../roadmap.md), [architecture](../architectur.md#development-requests-and-service-ownership) and [handoff](../director-handoff.md#current-handoff). Keep unverified behavior explicit.

### 9.1 · Experiment 12 · Implementation requests

- [x] Record the baseline in [the scripted handoff tests](../../test/director-handoff.test.mjs). The current catalog-only channel must reject a synthetic implementation objective without creating a task. Add a failing test for the new implementation path and preserve the research contract. [Scripted evidence](#scripted-results)
- [x] Introduce a distinct request type. Bind the requester and reviewer outside the payload. Resolve the repository, base, allowed paths, approved checks and application scope against an independent grant. Reject unauthorized scope, a conflicting replay and another requester's lookup. [Scripted evidence](#scripted-results)
- [x] Reuse the [hours fixture](development-pilot.md#experiment-11--live-implementation-and-verification). Disconnect after submission, lose a reply and retry the same ID. Recover one task and attempt, execute through a managed worktree, and withhold application until review and authorization both pass. [Scripted evidence](#scripted-results)
- [x] Reconnect and verify the result against the accepted attempt, integration digest, successful check and application receipt. Verify the source independently. Return only scoped evidence. With a stale base, revoked scope or uncertain publication, require attention and leave the destination untouched by retries. [Scripted evidence](#scripted-results)
- [x] With separate authorization, repeat with one real Desktop Coordinator and Worker. Keep the objective out of the setup prompt. Count launches, queued sends, manual relays, decisions and cleanup separately. Require zero manual objective or result relays and no Director board session. [Live results](#live-desktop-results)

### 9.2 · Service lifecycle

- [x] Run one foreground service for a disposable board. Refuse competing owners including aliases, reconnect a client and drain cleanly. [Lifecycle results](#lifecycle-results)
- [x] Interrupt the owner mid-request. Return unavailable until ownership is reconciled. Prove no silent fallback to direct writes. [Interruption results](#lifecycle-results)

### 9.3 · Operational ownership with direct SQLite

- [x] Prove one authorized supervisor can execute a reviewer-selected assignment on a disposable board. Deny missing, wrong or revoked scope and competing processes, including path aliases. [Results](#supervisor-results)
- [x] Keep independent stdio MCP clients reading and writing directly. Check the Worker claim, report, role denial and reviewer decision during supervision. [Results](#supervisor-results)
- [x] Kill and restart real processes around allocation, reservation, simulated delivery and confirmation. Recover the committed IDs. Reconcile each interruption before any retry, holding ambiguous effects for review. [Results](#supervisor-results)
- [x] Count assignments, checkouts, reservations, transport calls, simulated effects and receipts independently. Check integrity, cleanup, operator cost and which later work is still justified. [Results](#supervisor-results)

#### Original proposal · Database ownership

Superseded for 9.3, preserved from `a8f7e8e`. The [service proposal](../future-work/persistent-coordinator-service.md#proposed-service-boundary) would route clients through a bridge to centralize enforcement. Older writers could bypass it. [8.9G](stage-8-9-concurrency.md#corrected-measurements) also showed a burst advantage for one writer. Neither that advantage nor the [9.2 stale reservation](#lifecycle-results) establishes that supervision requires controlling all writes. Revisit these tests if representative contention or a concrete bypass warrants the operating cost.

- Compare direct and bounded writes with the [corrected workload](stage-8-9-concurrency.md#corrected-measurements), realistic transport, slow publication and bounded admission. Record latency, fairness, overload and recovery before choosing.
- Recover a committed command after reply loss, reject changed payloads under the same ID and demonstrate how older direct writers are excluded from managed boards.

### 9.4 · MCP compatibility

- [x] Compare the same stdio clients with supervision absent, active and restarted. Check discovery, identity binding at registration, permissions at execution, paged reads, decisions and denied writes. [Results](#phase-94-evidence)
- [x] Reconnect after losing a response and recover one receipt. Check that viewing the board leaves pending decisions untouched and a read-only status connection cannot acknowledge them. [Results](#phase-94-evidence)

### 9.5 · Scheduling and delivery

- [x] Reserve authorized work durably, wake after commit and recover a missed notification by scanning. Verify assignments and reviewer reminders have independent receipts. [Scripted evidence](#phase-95-evidence)
- [x] Exercise duplicate turns, delayed responses and revocation. Never resend solely because a queue snapshot is empty. [Queue evidence](#phase-95-evidence)

### 9.6 · Worker management

- [x] Launch only within an active grant. Fence stale leases and prove a second execution cannot use a copied token. Require explicit handover for a follow-up. [Results](#phase-96-evidence)
- [x] Revoke mid-attempt, preserve checkpoints and account for stopped writers and outstanding reservations without double spending. Use synthetic providers first. [Results](#phase-96-evidence)

### 9.7 · Monitoring and recovery

- [x] Route interrupted work to the responsible reviewer with the last durable receipt and next safe action. Distinguish unknown outcomes from confirmed failures. [Results](#phase-97-evidence)
- [x] Interrupt multi-file application, compare source hashes and receipts after restart and withhold automatic replay on mixed or uncertain results. Reject competing publication to the same destination. [Results](#phase-97-evidence)

### 9.8 · Operations

- [x] Demonstrate health checks, drain, backup, migration, restore and rollback on disposable copies with matching build and schema. Block incompatible clients and avoid implicit migration during status checks. [Results](#phase-98-evidence)

### 9.9 · Acceptance

- [x] Under separate authorization, repeat the [external objective](stage-8-system-review.md#external-objective-repeat) with several teams and a controlled interruption. Compare setup, interventions, uncertain effects and cleanup with earlier trials. [Results](#phase-99-evidence)
- [x] Independently verify the resulting files, accepted inputs and receipts. Reconcile all outstanding effects and document remaining operator responsibilities before proposing rollout. [Results](#phase-99-evidence)

## Evidence

### Phase 9.0 evidence

**21 December 2026.** Pilot commit `861706d` from `fc9a298` merged into local `main` at `b16bdc9` with `c49c324` as first parent. Both branches contributed findings. The merge added eight experimental scripts and five test files alongside the notes. Product sources, MCP registration and package dependencies were unchanged.

**Checks.** Node 26.7.0 and pnpm 11.25.0. On the merged tree, `pnpm check` built `541de60a428d` (schema 15) and passed 245 tests. The [focused command](development-pilot.md#reproducing-the-scripted-checks) independently passed 40. Biome warned about a dangling local pnpm cache link to a former 6H checkout. No tracked file needed correction. `node scripts/concurrency/audit.mjs` verified eight saved files covering 254 runs and 20,296 acknowledged commands. The audit preserves measured deadline failures, including the 800 ms delay. It does not run a new benchmark. The documentation check resolved local links and parsed all 36 Mermaid diagrams.

**Limit.** The two live pairs and harness diagnostics belong to the earlier pilot. Consolidation ran scripted tests only. The project pin remained `357ee01efbb1` (schema 13). No new chats, service, provider use, live migration, activation or push.

### Phase 9.1 evidence

**Experiment 12 · 21 December 2026.** Can the Director lose a submission reply, leave the conversation and recover proof that the Coordinator applied exactly the reviewed change? Fail if the initial prompt must carry the objective, a replay creates new work, evidence appears before the decision or an uncertain application is repeated. The [hours fixture](../../scripts/hours-fixture.mjs) reconstructs [Experiment 11](development-pilot.md#experiment-11--live-implementation-and-verification) from its report. Its temporary original was removed. The starting parser handles seconds and minutes but fails whole hours. Only `duration.mjs` may change. The approved host check is `node --test duration.test.mjs`.

**Boundary.** [Code at 7c0962b](../../scripts/implementation-channel.mjs) uses one private stdio invocation per request, a random requester key held outside the payload and a single-use, revocable grant on a fresh disposable board. The operator binds the board, registered Coordinator, canonical repository, base, tree, path, test and application destination. A separate switch permits application. A strict versioned submit or status message cannot choose a reviewer, supply a command outside the grant or issue a board action. The [Coordinator adapter](../../scripts/implementation-review.mjs) uses the existing Store to create and bind a task, attempt and managed checkout in one transaction. Managed delivery reserves separately against that exact assignment. No background controller, product migration or new MCP tool.

#### Scripted results

| Check | Observed result |
| --- | --- |
| [Baseline](../../test/director-handoff.test.mjs) and [new request](../../test/implementation.test.mjs) | The original catalog route rejected both implementation shapes with zero requests, tasks and attempts. The new test first failed on the missing fixture and then the missing adapter. A fresh process recovered the same submission after stdout was discarded. Scope changes, a conflicting ID replay, another requester and a different reviewer or checkout were denied. |
| Assignment and delivery | A forced failure attaching the workspace rolled back the task, attempt and binding and discarded the new checkout. Dropping the committed assignment reply recovered the original IDs. Two polling connections produced one simulated prompt. A lost send response stayed uncertain. Revocation blocked delivery and claim. |
| Review and application | Real stdio clients claimed, sealed, reported, reviewed and retired both workspaces. The scripted Coordinator verified a separate candidate. Neither authorization alone nor acceptance alone allowed publication. Direct MCP application without the private transaction permit failed. The requester recovered one receipt after a lost apply reply. The applied source passed three tests and an independent 390 cases. |
| Stale or invalid evidence | Requeue, revoked scope, changed HEAD, failed check, superseded verification, missing receipt or later source edit returned `needs_attention`. Retries preserved the destination. The status projection checks the accepted current input, sealed patch, integration digest, current bound host verification, applied event and destination bytes. It omits raw reports, notes, credentials, absolute paths and routing identities. |
| [Hard termination](../../scripts/concurrency/faults.mjs) | Both kills left the new bytes on disk. Immediately before SQLite commit there was no application receipt. The separately committed intent held retries, even after the test restored the original bytes. Immediately after commit a fresh reader recovered one application. No automatic repair was attempted. |

**Corrections.** A nested Node test inherited the parent test environment and exited zero after skipping every test. Reproduced the warning, passed a minimal environment and asserted the expected two passes and one failure before editing, then three passes after. A superseded verification initially blocked publication but still showed `awaiting_application`. Status now validates the same receipt as publication. The moved-base test also matched the Store's specific `Destination moved` diagnostic. Repeated all affected cases.

**Reproduce.** On Node 26.7.0 and pnpm 11.25.0, `pnpm check` passed 259 tests at `f931048` including the original 40. Build `541de60a428d` and schema 15 stayed unchanged. Run `node --test test/director-handoff.test.mjs test/implementation.test.mjs test/research-*.test.mjs` after building for the 54 focused checks. No Desktop chats or provider calls are needed for those commands. SQLite, Git worktrees, processes, host verification and termination are real. Decisions, identities, Worker edits and sends are scripted. The historical pilot command now includes the new catalog rejection test, so it counts 41 on this branch. The additional 13 are in `implementation.test.mjs`.

#### Live Desktop results

**Setup.** On `codex-cli 0.177.4`, each separately authorized run used two fresh local Desktop chats, a fresh board, a synthetic Git repository, candidate [portable clients](../../scripts/call.mjs) and a foreground loop bounded to eight minutes, one assignment and one reminder. The operator prepared the repository and wrappers and selected the two chats. Neither setup prompt contained the implementation objective. After the Coordinator registered, the operator bound the grant, separately allowed application, submitted through the requester process with stdout discarded and resubmitted the same ID. The Coordinator discovered the objective and ID with `pending` and selected the waiting Worker. Only the dispatcher sent the fixed Desktop prompts. The Director observed from outside the board.

| Measurement | First run | Fresh repeat |
| --- | ---: | ---: |
| Desktop launches / completed turns | 2 / 3 | 2 / 4 |
| Queued assignments / inbox reminders | 1 / 0 | 1 / 1 |
| Manual objective / result relays | 0 / 0 | 0 / 0 |
| Tasks / attempts / claims | 1 / 1 / 0 | 1 / 1 / 1 |
| Reports / acceptance decisions / applications | 0 / 0 / 0 | 1 / 1 / 1 |
| Director board sessions / pairing operations | 0 / 0 | 0 / 0 |
| Worker / integration checkouts removed | 1 / 0 | 1 / 1 |

**First failure.** The Worker registered but guessed `list` for discovery. The dedicated connection rejected it and the Worker stopped before claiming. The thread confirmed the prompt arrived while the board still said queued. No retry, further prompt or same-run correction. Both chats were idle. The operator confirmed an unclaimed attempt, no changes and no reports, revoked the grant, confirmed the dispatcher exited on that guard and retired the untouched checkout before disposing of the board. A [scripted regression](../../test/implementation.test.mjs) reproduces the denial, checks `list-tools` and confirms discovery leaves the attempt unclaimed. The user authorized a fresh pair. Both new setup prompts specified the discovery command.

**Independent repeat.** The second pair completed without intervention after setup. The board recorded 22.8 s from assignment to claim, 47.5 s to report, 94.4 s to acceptance and 102.2 s to application. The Worker sealed only `duration.mjs` and confirmed stopped writers. The Coordinator inspected it, verified a separate candidate, accepted the report and applied the reviewed digest. The assignment reached received, the reminder was acknowledged on its first try and both stopped workspaces were retired.

| Independent Director check after reconnect | Observed evidence |
| --- | --- |
| Request and board | `submitted` → `in_progress` → `awaiting_review` → `applied`. A fresh status call and identical resubmission agreed after retirement. Sessions were Coordinator and Worker only. |
| Inputs and decision | Disposable base `deaec3a4a72d9cdbd83e63956318fda1801a6c10`, accepted attempt 1, integration 1, one final submission, one acknowledged acceptance and one application event 12. Sealed patch and candidate SHA-256 both `97e3a72a1a30e1eb7bed1e088c628f583d7770a17fe2b320fe781282dcd023d8`. |
| Check and source | Current bound host receipt, expected command digest, exit 0 and confirmed cleanup. Applied file SHA-256 `d1a1331248fa0267b4bd440d09abd3932d371e893bf2871671da019c4b6b70ec`. The source matched the sealed patch, HEAD and test file were unchanged and Git showed exactly the owned change. Two tests passed and the hours case failed before the edit. All three passed afterward. |
| Independent oracle | 390 cases passed on the applied source. For each unit, compare 0–119 and four values near or beyond the safe boundary with BigInt arithmetic. Reject 18 malformed or non-string inputs. |
| Cleanup | Both boards passed integrity and foreign key checks. Each Git repository had only its source worktree before removal. Both foreground loops exited. Both temporary directories, including boards, wrappers and keys, were removed. The four completed Desktop chats remain idle. |

**Repeating under fresh authorization.** Use the test setup as a reference. Create a private temporary directory, run `hours(dir)` and point every candidate process at the same explicit `COORDINATOR_DB` and `COORDINATOR_WORKSPACE_ROOT`. Bind portable wrappers to the intended thread IDs, set `COORDINATOR_CANDIDATE=1` and use `scripts/call.mjs --worker` for the waiting Worker. Register only the Coordinator before assignment. Use `grant` and, if authorized, `allowApplication` separately. Keep the private key in the launcher. Let the Coordinator call `scripts/implementation-review.mjs pending` after submission, then `assign` with the discovered ID and selected Worker. Run [pollDesktop](../../src/desktop-delivery.ts) and [pollInbox](../../src/dispatcher.ts) only for approved targets with explicit send limits. Review the sealed submission and prepare the candidate through MCP. Use the adapter's `verify`, MCP review decision and adapter's `apply` with the inspected digest. Retire both stopped checkouts, compare the returned result to source and board, then dispose of the fixture. Never send a replacement prompt on silence alone.

**Limits.** The requester processes ended and reopened. The observing Director chat remained open. This demonstrates a trusted local handoff for one request, Worker, file and check. The operator still supplied identities, grants, wrappers and foreground delivery. No authenticated service transport, per-turn fencing, isolation from same-account code, automatic crash repair, multi-file recovery, production migration or release activation was tested. The live result establishes workflow feasibility only. The scripted cases supplied the crash evidence.

### Phase 9.2 evidence

**21 December 2026 · `76c9b28` on `codex/stage-9-2`.** A foreground process can reserve a disposable implementation board and stop safely without changing how SQLite commits requests. The failure to prevent is a second operator starting a replacement while the first still has admitted work. The design question is whether a local listener alone suffices.

**First observation.** On this Mac with Node 26.7.0, a bare Unix listener accepted a client. Calling `close()` removed the socket name immediately. A second listener bound the same name while the original peer was still connected. The first probe required local socket permission outside the filesystem sandbox. The repeat established the race. Keep ownership through the last connection, including the interval when new clients cannot reach the owner.

**Smallest change tested.** The [foreground script](../../scripts/lifecycle-service.mjs) reserves a private directory next to the canonical board with one exclusive `mkdir`. It opens an existing Experiment 12 fixture read-only for startup validation. Each admitted submission or lookup uses the [same 9.1 handler](../../scripts/implementation-channel.mjs) and its own direct Store. The [managed client](../../scripts/lifecycle-client.mjs) receives only a Unix socket path and private requester key. It has no database path, Store import, launch command or retry path. No production code, dependency, schema, worker, installation or writer queue changed. The two small scripts add 132 lines, plus an export of the existing handler and 286 lines of tests.

#### Lifecycle results

| Scenario | Observed result |
| --- | --- |
| Simultaneous start | Racing the board name and a file symlink yielded one ready owner. A subsequent direct start and a directory symlink were refused. A second hard link blocked startup and requests until the ambiguity was removed. Missing boards and missing pilot grants failed without leaving new reservations. |
| Reconnect | Each request used a new connection. Submission and subsequent status agreed. An abandoned partial upload left no request. A fresh client succeeded. A wrong key, oversized input and conflicting replay could not change the request. After a clean stop, direct status and a fresh owner reached the same record. |
| SIGTERM during admission | HTTP `100 Continue` confirmed the first request had reached the server before the body was sent. Shutdown refused a new submission and competing owner while the first body remained outstanding. The admitted request then committed and replied, the process exited zero and the reservation disappeared. SIGINT also shut down cleanly. |
| Stalled upload | An unfinished body was disconnected at the five-second drain deadline. No request committed and the owner exited zero. This bounds socket waiting. It cannot interrupt synchronous Store or Git work already executing. |
| SIGKILL inside the submission update | A temporary SQLite trigger killed the foreground process during the write. The requester got `unavailable` and the original request field stayed empty. |
| SIGKILL after commit | The [8.9 fault injector](../../scripts/concurrency/faults.mjs) killed the process after the status read committed, following the autocommitted submission and before the reply. The requester got the same `unavailable` but the original ID survived. |
| Both interruptions | The stale directory blocked a restart. Status and submit stayed unavailable and left storage unchanged, including after cleanup before restart. The fixture observed the exact child's exit, checked the stored ID, integrity and foreign keys, then removed its stale socket and empty directory. Only the confirmed precommit case was resubmitted after explicit restart. The other recovered by status alone. |

**Reproduction.** Run `pnpm check` from the worktree, then `node --test test/lifecycle.test.mjs` for the [seven lifecycle cases](../../test/lifecycle.test.mjs). They need local Unix sockets and disposable Git and SQLite fixtures. Node 26.7.0 and pnpm 11.25.0 passed 266 tests on unchanged build `541de60a428d`, schema 15. Three more focused runs of the alias race, drain and both interruptions passed all 12 checks. Processes, signals, sockets, Git and SQLite were real. Requesters, identities, fault injection and operator reconciliation were scripted. All owners exited and the fixtures removed their private directories. No production connection, Desktop launch, provider or external action.

**Integration check · 21 December 2026.** On `main` at `1b98892`, `pnpm check` passed all 266 tests on build `541de60a428d`. All seven lifecycle cases passed again in isolation. The [8.9 audit](../../scripts/concurrency/audit.mjs) reconciled 254 runs and 20,296 acknowledged commands across eight saved files. This verified the existing measurements without collecting new throughput data. The project pin stayed at `357ee01efbb1`.

#### Operator cost and decision

Three local pairs used fresh [hours repositories](../../scripts/hours-fixture.mjs), board registration, grants, one submit, one status, a stored-ID check and integrity checks. Fixture creation through grant took 206–251 ms across the six runs. The direct path required no owner management. The foreground path added a child launch to readiness of 97, 90 and 90 ms and an idle signal to exit of 4, 4 and 3 ms. Automated receipt and integrity inspection took 0–1 ms per run. These are local setup observations, excluding request latency and human review. No team or human review was needed for these synthetic submissions. There was no throughput comparison.

**Benefit and limits.** The operator gains a visible refusal when another owner is active or may have crashed. Clients can reconnect without launching another owner. This did not remove the operator's board, identity, grant or recovery steps. An interruption still requires checking process exit and actual effects before manually clearing that fixture's reservation. The pilot assumes a trusted local account, stable filesystem and short absolute socket path (at most 103 bytes). It cannot exclude legacy direct writers or protect against a process that removes another owner's files. This phase exercises only implementation intake and lookup. It provides no general service transport, MCP bridge or publication recovery.

### Phase 9.3 evidence

**Plan before implementation · 21 December 2026.** A 9.2 restart still requires manual stale-directory cleanup and tells the operator nothing about downstream work. Test a foreground supervisor for one explicitly approved Experiment 12 request. Keep intake and MCP independent. Try the [VM supervisor](../../src/verification-vm.ts) lock pattern on a separate empty file, leaving all board writes on existing connections. Losing the lock only permits a new inspection. It proves nothing about the last effect.

Use the [managed allocator](../../scripts/implementation-review.mjs), [assignment reservation](../../src/desktop-delivery.ts) and [simulated transport](../../scripts/research-reconcile.mjs). Script the reviewer, Worker and operator. No Desktop, provider, live board, installation or real send. Count calls even when the receiver would deduplicate. Fail the hypothesis on overlapping owners, unauthorized work, broken ordinary MCP actions, lost committed work, blind retries or duplicates. Compare the recovery actions with 9.2 before recommending more infrastructure. Leave publication, general scheduling and compatibility work to later decisions.

#### Supervisor results

**Local code `4a7483e` on `codex/stage-9-3`.** The [supervisor](../../scripts/implementation-supervisor.mjs) runs one approved assignment and one simulated assignment delivery. It reads the grant and committed work at startup, then observes task changes until stopped. It works independently of the 9.2 socket. An operator launches each process explicitly. The [ten tests](../../test/supervisor.test.mjs) use real Node processes, signals, Git worktrees, direct SQLite connections and stdio MCP. The operator supplies a new key after reviewer selection. The child receives no requester key, task or attempt ID. A retry additionally needs the operator's exact ticket. No live chat, provider, service installation or production connection.

| Process case | Observable result |
| --- | --- |
| Two authorized starts, canonical name and symlink | One process reached `queued`, the other reported `Busy`. A third start during the Worker turn also failed. Hard links, missing key, requester key, mismatched reviewer or root and revoked grants produced no work. Revoking after the assignment commit prevented dispatch on restart. |
| Direct clients during supervision | The reviewer read the assignment. The dedicated Worker registered, was denied a board read, claimed, edited and sealed the hours change. Replaying completion returned the same receipt. The reviewer inspected the bytes, verified the integration separately and accepted it. One acknowledged inbox delivery. The owner observed assigned, running, review and done. Restart retained done and the requester saw `awaiting_authorization`. No application authority or publication. |
| Kill just before assignment commit | SQLite rolled back the task, attempt and workspace. Git still listed a clean second worktree. The durable intent held a restart at `inspect_checkout`. Requester saw `needs_attention`. The manual adapter refused a second checkout. After confirming exit the test inspected and removed that exact orphan. No automatic repair. |
| Kill just after assignment commit or just before send reservation commit | One bound task, attempt and Worker checkout, zero send rows, zero calls. Restart delivered once using the same IDs. A further kill after confirmation and restart preserved generation one. |
| Kill just after reservation commit | Board said `sending`, with zero calls or effects. Unknown outcome stayed held even with a supplied ticket. After the simulator permanently closed the original ticket, absent or mismatched approval and an active send guard still blocked retry. The test aged the receipt by 61 seconds. Two approved restarts raced. One won, one generation-two call succeeded and the closed original could not arrive late. Replaying the approval caused no further call. |
| Kill after receiver acceptance before the board update | The same `sending` state, this time with one call and one accepted ticket. Restart inspected that ticket and settled `queued` without a second call. In a separate run the Worker claimed via direct MCP while the owner was down. Restart retained `received` and running even with a retry ticket. |
| Separate dispatcher after assignment commit | With the new trigger, an ordinary [direct dispatcher](../../src/desktop-delivery.ts) could not reserve the supervised send. Its simulated callback ran zero times. The new owner recovered and dispatched once. |

**Failures and corrections.** The first run passed three of seven. An immediate SIGTERM after the first status could precede handler installation. Install both handlers before printing. The test also mistook the independent integration checkout for another Worker checkout. Count the source, Worker and candidate separately. The rerun passed seven of seven. Moving the two pilot fields into fixture creation briefly duplicated the column declaration. Removing the old setup statement restored the control. Further controls exposed two bypasses.

- The requester initially showed `submitted` after a killed allocation. The 9.1 manual adapter ignored the supervisor's hold and created another checkout. The [request projection](../../scripts/implementation-channel.mjs) now reports the hold. The [allocator](../../scripts/implementation-review.mjs) checks the grant and commits intent before provisioning. The regression fails without those changes.
- The owner lock excluded competing supervisors but the existing dispatcher could still reserve the send while the owner was dead. A disposable SQLite trigger now requires a function installed on the lock holder's connection for send insertion. An ordinary connection lacks that function. Claim updates still succeed. This is a workflow check for cooperating clients under one trusted account.

**Cost and benefit.** The direct 9.1 path already deduplicated committed work. It required a separate allocator invocation, dispatcher and operator inspection after reply loss. Here the operator still prepares the board, hours repository, identities, submission and reviewer choice. It adds one explicit supervisor grant, a private key to retain, a stable empty lock file and one foreground process. Startup combines allocation and dispatch. Restart reads committed work without clearing stale files or reconstructing IDs. The simulator adds a separate transport ledger and append-only call log for testing. Two fields and a trigger live only on the disposable grant fixture. The supervisor is 195 lines, with 49 other script insertions and six deletions, plus 495 test lines. No product, dependency, build or schema version change.

**Reproduce.** From this worktree on Node 26.7.0 and pnpm 11.25.0, use `pnpm install --offline --frozen-lockfile` with a populated store, then `pnpm check` (two passes including the clean code revision, 276 tests per run, build `541de60a428d`, schema 15). Run `node --test test/supervisor.test.mjs` separately. All ten passed again in 18.0 s at `4a7483e`. The alias race through scripted review, restart and cleanup took 3.32 s including setup. The approved retry case took 2.99 s including the forced aging. These are test durations, with no human review timing or throughput claim. To isolate the bypasses use `node --test --test-name-pattern 'precommit allocation|direct dispatcher' test/supervisor.test.mjs`. The tests count calls independently of receiver deduplication, verify integrity and foreign keys, wait for child exits and retire or remove disposable checkouts. Temporary boards, lock files, transport records and failed-run checkouts were removed. Documentation checks resolved 1,444 local references across 77 Markdown files and parsed 36 Mermaid diagrams.

**Integration check · 21 December 2026.** On `main` at `b9276a6`, `pnpm check` passed 276 tests on build `541de60a428d`. All ten supervisor cases passed again separately, with no skipped tests. The [saved audit](../../scripts/concurrency/audit.mjs) reconciled 254 runs and 20,296 acknowledged commands across eight files. Product sources, dependencies and the installed pin were unchanged.

### Phase 9.4 evidence

**21 December 2026 · MCP compatibility.** The [three cases](../../test/supervisor.test.mjs) exercised the same reviewer and Worker workflow on fresh disposable boards with independent stdio processes. They build on the [catalog](../../test/desktop-catalog.test.mjs), [paging](../../test/board-page.test.mjs) and [reconnect](../../test/stdio.test.mjs) tests. A scripted failure forced a real review decision without repeating the [successful integration](#supervisor-results).

| Assignment | Interruption | Observed after both clients reconnected |
| --- | --- | --- |
| Direct | Manual assignment and simulated send, no supervisor grant | One failed report, one requeue, one attempt |
| Supervised | Foreground owner running throughout | Same result, one simulated send |
| Restarted | Killed the owner after claim. Worker reported during downtime. Restarted before review. | Owner recovered the failure. Same result, one simulated send |

- The waiting client discovered Worker tools after assignment. After registration, changing the thread identity failed. A Worker could neither cancel the task nor read the board. The reviewer could not accept a failed report. Requeue invalidated the old attempt, so the same Worker connection could no longer write progress.
- The test discarded the report and review replies after commit. A fresh Worker process recovered the pending receipt and replayed the report with the same message ID. A fresh reviewer process repeated the decision. Each board recorded one acknowledged delivery and one requeue event. No replacement was launched.
- A cursor from `get_board` continued in `show_board` and returned the same events as the [status reader](../../src/cli.ts). A separate connection observed no change in SQLite's data version across the reads. The pending inbox item remained. The read-only Store rejected the same acknowledgment the Coordinator later committed. [Pairing as Coordinator](../findings.md#what-pairing-changes) still grants write authority. No separate viewer role was tested or added.

**Reproduce.** After building, run `node --test --test-name-pattern '9.4' test/supervisor.test.mjs`. All three passed in 5.85 s on Node 26.7.0. Git, SQLite, MCP, process termination and restart were real. Assignment delivery and chat identities were simulated. Replies were intentionally discarded, without injecting a transport fault. The tests verified database integrity and retired the checkouts. The full `pnpm check` passed all 279 tests with none skipped on pnpm 11.25.0. Build `541de60a428d` and schema 15 were unchanged.

### Phase 9.5 evidence

**21 December 2026 · Scheduling and delivery.** One disposable board, one submitted request and one explicit reviewer selection. The [foreground pilot](../../scripts/implementation-supervisor.mjs) waits for that selection. The operator commits it before signaling. A lost signal costs one scan interval (one second by default). The signal carries no instructions. The listener checks scope and acquires the existing owner lock before provisioning. A restart requires the retained operator key.

| [Scripted checks](../../test/supervisor.test.mjs) | Observation |
| --- | --- |
| Immediate wake and omitted wake | Both paths reserved the assignment before sending. A duplicate claim failed. Claim and review committed during their respective queue calls. The delayed responses preserved both receipts. |
| Assignment reply lost | Restart with an aged uncertain reservation sent nothing. Only the older simulator supports a retry after permanent rejection. |
| Reminder reply lost | The dispatcher recorded one try. Even with the deadline forced into the past, a restarted listener did not resend. |
| Revoked after report | No reminder attempt. Restart refused the revoked grant. |
| Report during downtime | A competing dispatcher could not reserve it. Restart found the committed report, sent one fixed reminder and awaited the review decision. |

Use `node --test --test-name-pattern '9.5' test/supervisor.test.mjs` after building. Only the disposable fixture opts in. It reuses `desktop_sends` and `deliveries` with a guard on the reminder lease. The ordinary dispatcher retains its own retry policy. No notification service, production migration, transport credentials or installed configuration changes.

**Installed queue.** On Codex CLI 0.177.4 a disposable Worker turn completed against a scripted loopback provider. The exact client ID and prompt were present in history. My launcher resolved the MCP build relative to the temporary directory and failed before claim. The empty reviewer thread had no saved rollout when the app server exited. The corrected launcher resolves the build from the worktree. The user approved replacing the unsaved reviewer and resuming the same Worker.

**Repeat · 21 December 2026.** A fresh disposable board used the installed Codex app-server queue and a scripted loopback provider. The replacement reviewer completed a readiness turn first. The supervisor sent one assignment. The test deliberately queued a second copy with the same text and client ID. Both Worker turns completed. The [history observer](../../scripts/research-evidence.mjs) reported the first match and classified the duplicate as ambiguous. The scripted MCP client claimed once, received a denial on the duplicate claim and reported a synthetic failure. The fixed reminder reached reviewer history. The reviewer client escalated that report once.

A separate read confirmed one generation of the assignment marked `received`, one reminder try marked `acknowledged` and one reviewed failure. SQLite integrity and foreign keys passed. The worktree was retired and the temporary Codex home, scripts and board were removed. The queue and MCP connections were real. The test driver made the decisions and invoked MCP. The Worker edited no files. A denied second claim does not fence a second turn that ignores the denial. That remains a [9.6 question](#96--worker-management).

**Checks.** All six cases passed separately in 6.26 seconds. `pnpm check` passed 285 tests with none skipped, including the 9.4 comparison. Build `541de60a428d` and schema 15 were unchanged.

### Phase 9.6 evidence

**21 December 2026 · Worker management.** The [disposable controller](../../scripts/implementation-worker.mjs) runs inside the 9.5 assignment callback. It checks the operator key, grant, selected Worker, attempt and pending send before binding the first execution. It uses the [claim adapter](../../scripts/research-claims.mjs) to keep the handle and claim token in the trusted controller. Each protected write also checks the active grant and a fixed 60-second lease inside the transaction. The controller reserves one synthetic request before launch. A fresh approval and additional budget would be needed for another launch.

| [Checks](../../test/supervisor.test.mjs) | Observed outcome |
| --- | --- |
| Wrong key, repeat start, revocation or closure before launch | Wrong key and second start rejected. Revocation or closure before spawn left the reservation empty. |
| Explicit handover | The controller refused transfer while the writer was alive. After exit it rotated the execution binding. Only the successor could update progress. |
| Revocation and forced expiry after checkpoint | Late progress, final submission, failure report and transfer were denied. The monitor stopped the Node child. The reviewer recovered the identical checkpoint digest and file content. |
| Clean exit without provider response | A fresh database connection saw a stopped writer, one outstanding charge and no response. A second launch failed. A process exit alone cannot settle a request. |

**Independent controls.** The [claim tests](../../test/research-claims.test.mjs) deliberately copied the token between two connections for one Worker. The bearer-only control allowed the second write. The execution binding used by the controller denied the copied token and unbound MCP writes. [Provider tests](../../test/provider.test.mjs) separately raced two processes for one remaining request and kept the reservation after the winner died. The pilot does not implement billing.

**Limits.** One synthetic writer edited a disposable Git checkout per launch. It received no execution handle or board credential. The controller polls every 50 ms and waits for child closure. The board rejects stale writes independently. This does not establish instant filesystem isolation, control of descendants, survival of controller death or fencing in ordinary Desktop chats. Keep an unconfirmed writer or reservation for inspection. The explicit handover exercised a follow-up board write within one attempt, without a second provider call.

**Reproduce.** `pnpm check` passed all 291 tests on Node 26.7.0 and pnpm 11.25.0. Build `541de60a428d` and schema 15 were unchanged. After building, `node --test test/supervisor.test.mjs test/research-claims.test.mjs test/provider.test.mjs` passed all 47 checks independently. The six new cases used disposable boards and no Desktop chats or paid calls.

**Integration check · 21 December 2026.** On local `main` at `a99c73d`, `pnpm check` passed all 291 tests with none skipped on build `541de60a428d`. Biome reported a broken link to a removed Stage 6H fixture in the ignored pnpm store. Lint and formatting passed separately on all five changed JavaScript files. Documentation validation resolved 1,426 links and parsed 36 diagrams.

### Phase 9.7 evidence

**21 December 2026 · Monitoring and recovery.** On one disposable request the [reviewer adapter](../../scripts/implementation-review.mjs) returns a [recovery view](../../scripts/implementation-recovery.mjs) when the assigned reviewer polls `pending` after allocation. The reviewer can also call `recovery` directly, including after revocation. The original board, workspace and reviewer must match. The requester still receives only its scoped status. Reading the view leaves messages and reservations untouched. No extra Desktop notification or background process is involved.

| Interruption or control | What a fresh reviewer connection saw |
| --- | --- |
| Assignment reserved without confirmation | Unknown outcome, send generation and instruction to inspect history and claim evidence before any resend |
| Confirmed failure on the same attempt | Failed report and message ID, then the recorded escalation. Repeated reads left a single inbox delivery. |
| Writer stopped after revocation, expiry or lost provider reply | Preserved checkpoint digest, stop time and unanswered reservation. Keep the charge and inspect provider usage. |
| Killed between two writes | First file matched the approved content, second matched its baseline. No application receipt. The reviewer saw a mixed result and the requester saw `needs_attention`. |
| Killed on either side of SQLite commit | Identical reviewed bytes. The pre-commit outcome was unknown. The post-commit receipt confirmed application and the remaining checkout hold still required inspection. |
| Successful two-file application followed by an unrelated edit | Both reviewed hashes and the receipt first agreed. Changing the second file invalidated the result. No replay overwrote that edit. |

**Competing publishers.** Two independent boards verified candidates for the same temporary Git checkout. The first publisher created an exclusive hold in the checkout's Git directory and committed intent before application. A child process executed the real write and received `SIGKILL` immediately after the first file. The test restored that file to its baseline on the disposable copy to remove the content mismatch as a reason for rejection. The second board still could not publish. Both application event counts remained zero.

**Limits and decision.** Keep uncertain outcomes on hold. Only an uninterrupted successful publisher removes its own marker. A crash can leave the marker even after commit. Check the owner, all writers, both boards, verification, destination hashes and application receipt before deciding on manual recovery. No automatic unlock, repair or replay. This assumes cooperative pilot publishers and a stable local Git checkout. The exercise covers one or two existing UTF-8 files, process death and a competing board. It provides no power-loss guarantee or protection against unrelated programs editing the checkout.

**Verification.** On Node 26.7.0 and pnpm 11.25.0, `pnpm check` passed 294 tests with none skipped. Build `541de60a428d` and schema 15 were unchanged. After building, repeat the nine focused checks with `node --test --test-name-pattern '9\.7|9\.6 managed Worker|across (before|after)$' test/implementation.test.mjs test/supervisor.test.mjs`. They passed separately in 21.64 seconds. See the [publication cases](../../test/implementation.test.mjs) and [reviewer cases](../../test/supervisor.test.mjs).

**Integration check · 21 December 2026.** On local `main` at `e8d59e5`, `pnpm check` passed all 294 tests with none skipped on build `541de60a428d`. Biome flagged the pre-existing broken pnpm cache link to the Stage 6H fixture. All six changed JavaScript files passed separate lint and format checks. Documentation validation resolved 1,436 links and parsed 36 diagrams.

### Phase 9.8 evidence

**21 December 2026 · Operations.** Two rehearsals used private temporary directories. The first exercised the foreground pilot with a path-bound request grant. The second used real packaged stdio MCP servers, an ordinary synthetic board and the existing installer and board commands. Neither needed a live board, Desktop chats or provider credentials.

| [Listener checks](../../test/lifecycle.test.mjs) | Observed behavior |
| --- | --- |
| Health and compatibility | An authenticated health request returned the running build and schema. Missing, stale-build and mismatched-schema client headers failed before submission. The wrong key received no health information. A schema mismatch blocked health, status and submission without migration. |
| Drain | An admitted submission completed while shutdown refused new requests and a second owner. The existing timeout bounded a stalled upload. Health failed after exit. |
| Restore | A SQLite backup captured the committed request while the listener was running. An alternate path could not start a second owner with the copied grant. After drain and closure of the remaining database handle, the test preserved the original, restored a copy at the bound path and recovered the same request ID across restart and resubmission. |

**[Packaged rollback](../../scripts/operations-replay.mjs).** Build `357ee01efbb1` (schema 13) created an assignment and pending report. With the MCP clients still connected and a nonempty WAL, the rehearsal preserved all rows in all 17 source tables. After closing both clients, the explicit migration to `541de60a428d` (schema 15) matched the rehearsal across all 22 tables. The two mismatched CLI status probes refused the board. Fresh matching MCP connections confirmed their loaded and configured builds and recovered the same pending message.

The rehearsal kept the upgraded board and restored a separate copy of its pre-upgrade backup under the old release. It then returned to the upgraded pair and accepted the report. That decision changed the newer board. The rehearsal refused another rollback, preserved the acknowledged delivery and left the older copy pending. SQLite integrity and foreign-key checks passed. The comparison is an assertion for this stopped, synthetic fixture. The installer does not automatically reconcile later work.

**Reproduce.** Run `pnpm check` first. With a verified local copy of the 6H bundle, run `node scripts/operations-replay.mjs /absolute/path/to/.coordinator/releases/357ee01efbb1`. The argument is a release directory. The script generates all board paths and cleans up its temporary project. For the independent checks run `node --test test/lifecycle.test.mjs test/upgrade.test.mjs test/installation.test.mjs`.

**Verification.** Node 26.7.0 and pnpm 11.25.0. All 296 tests passed in `pnpm check` with none skipped. The packaged rehearsal passed again after rebuilding. The 20 focused tests passed separately. The live board and project pin were untouched.

**Integration check · 21 December 2026.** On local `main` at `9f6412c`, `pnpm check` passed all 296 tests with none skipped on build `541de60a428d`. The two-release replay preserved the pending review across restore and blocked rollback after acceptance. Documentation checks resolved 1,442 links and parsed 36 diagrams. Biome reported the existing broken link to the Stage 6H fixture in the ignored pnpm cache. All four changed JavaScript files passed separate lint and format checks.

### Phase 9.9 evidence

**21 December 2026 · Accepted on disposable boards.** Two independent local teams worked concurrently on the [8.8 objective](stage-8-system-review.md#external-objective-repeat). Each Coordinator assigned two Workers, reviewed their submissions, verified a combined candidate, accepted both reports and applied the exact verified bytes. Neither team needed a Director message after setup. The Director interrupted and restarted one dispatcher.

**What ran live.** One approval covered six Desktop chats, scoped edits, checks, application to two copies and temporary dispatch. For each team the Director prepared the repository, board and portable client, started two waiting Workers and a Coordinator with their identities and objective, then started a dispatcher. Same six setup groups as 8.8 per team. The wrapper selected the candidate build, Worker catalog by thread, repository and board. It inherited the caller’s identity. A foreground loop used [pollDesktop](../../src/desktop-delivery.ts) and [pollInbox](../../src/dispatcher.ts) every two seconds. Each team used a separate SQLite file and destination. Both ran Trusted under one local OS account.

| Seconds from each team’s first Desktop turn, rounded | 8.4 | 8.8 | 9.9 A | 9.9 B |
| --- | ---: | ---: | ---: | ---: |
| Initial chats | 3 | 3 | 3 | 3 |
| Director assignment / review prompts | 2 / 1 | 0 / 0 | 0 / 0 | 0 / 0 |
| Both claimed by | — | 86 | 85 | 92 |
| Last completion | — | 125 | 108 | 114 |
| Automatic reviewer reminder | — | 119 | 105 | 108 |
| Applied | 178 | 185 | 138 | 158 |
| Last workspace retired | 184 | 190 | 143 | 163 |

Prior trials measured from launch. Here the first turn timestamp has one-second precision. Setup before launch is excluded. These are individual observations, insufficient to infer a speedup or isolate interruption cost.

**Interruption.** B recorded generation one as queued for the parser. The harness killed its own dispatcher with SIGKILL before polling the second Worker. An initial read-only SQLite open returned error 14. The same read-only error recurred after clean shutdown with the WAL sidecars absent, so it was insufficient to diagnose a crash. A normal open on the disposable board passed `quick_check` and showed exactly one queued send and both tasks assigned. The Director restarted the dispatcher after 10.1 seconds on the same board and targets. It queued only the missing test assignment. On both boards each Worker had one assignment turn, one generation-one received receipt, one claim and one final report. Each reviewer received one reminder for the first report and reconciled both reports in that turn. All four deliveries were acknowledged. No retries, uncertain effects or manual relays remained. This cut tests a committed queue receipt. For a send interrupted before recording its outcome, follow [9.5](#phase-95-evidence).

**Independent audit.** Both clean ms 2.1.3 repositories matched the [four published hashes](fixtures/ms-weeks/SHA256SUMS) and tree `62ca6f16a59edd918b154f3c83fea23b4640bc86`. Syntax passed and no bundled tests ran. Before edits all 126 new inputs returned undefined and 42 compatibility checks passed. The Director inspected both parser diffs and both test files, then reconstructed each result from its sealed submissions on a fresh baseline. Against the original parser exactly four new cases failed per suite. Against both the reconstruction and applied copy A passed 9/9 and B passed 10/10. The [independent matrix](../../scripts/week-acceptance.mjs) passed all 126 alias and 42 compatibility checks on each. All five files matched byte for byte with HEAD unchanged.

| SHA-256 | A | B |
| --- | --- | --- |
| Accepted parser submission | `2ee7e072a08800cf78591b30d3429eb7f8019ec9b950a4f85f9ba68e2e2be140` | Same |
| Accepted test submission | `3ae409f8922f2b7d54bc7987e72118689ed82a4840eb1a9ddb2d59d92c2b67b8` | `8dc09c026adb66809c3cfd5f9e75371b791c0bab4ed5dad3905849f9541ade41` |
| Applied index.js | `cc7f5f5b8d365e7576f432cee4244ad39d73b205b0fee0d41ccabc1f21a63c3d` | Same |
| Verified and applied candidate | `4a64b6f1227af706605c0e0518256812167e4efc270f526c2247ef8d55c24271` | `aaa3473987c804a1688ec34b4159890f369571e4fc367247af20e3ffc3387a1b` |

Both databases passed integrity and foreign key checks. Rehashing each final patch reproduced the receipt inputs for attempts 1 and 2. Their ordered union matched the candidate patch. The base, tree, integration ID, host profile for `node --test weeks.test.cjs`, exit 0, confirmed cleanup and candidate digest matched. Checks took 256 and 259 ms. Both acceptance decisions preceded application. Each board had one matching verified event and one matching applied event.

**Reproduce the bytes.** From a disposable clean baseline follow the [8.8 replay](stage-8-system-review.md#reproduce-the-external-check), applying only the parser with `git apply --include=index.js` and the [same patch](fixtures/ms-weeks/weeks.patch). Copy [A](fixtures/ms-weeks/team-a.txt) or [B](fixtures/ms-weeks/team-b.txt) as `weeks.test.cjs`. Hash the UTF-8 bytes of `JSON.stringify(["index.js","weeks.test.cjs"].map(path => ({path,content:readFileSync(path,"utf8")})))` using Node’s `readFileSync` from `node:fs`. Repeat the test command and independent matrix.

**Separate service check.** The [pilot grant](../../scripts/implementation-channel.mjs) binds one Worker to existing files and an approved `.test.mjs` command. It cannot express the live two-Worker split with a new CommonJS test. In two additional scripted replays the Director preloaded the reviewed suite and an ES module importing it, granted only `index.js`, submitted the objective and ran the [scheduler](../../scripts/implementation-supervisor.mjs) and [controller](../../scripts/implementation-worker.mjs). A synthetic child copied the reviewed parser and signaled its response. A scripted reviewer verified the candidate, accepted, authorized application, published and retired both checkouts. A fresh requester status returned `applied` in both cases. The single-file digest matched the live parser submission and the independent matrix passed twice. These runs exercised the service components separately from real Desktop delivery. They provide no evidence of unattended multi-Worker service execution.

**Closeout.** On `9ffdbca` the candidate passed all 296 tests with none skipped. Both foreground dispatchers exited cleanly after the restart exercise. All six Desktop chats finished and remain in history. All six live trial workspaces were retired and their paths absent. Temporary boards, scripts and copies were removed. No live board, provider integration, installation or publication changed.

## Outcome and lessons

**Stage decision.** Keep direct MCP for trusted local teams. Keep service ownership experimental and defer rollout. Operators still select destinations, authorize identities and host execution, provision boards and grants, start dispatchers, inspect ambiguous effects, and verify cleanup. The next simplification opportunity is repeated setup. No new scheduler or database layer was needed for this trial.

**Recommendation after 9.2.** Keep optimized direct SQLite for ordinary projects. Preserve the foreground experiment as a regression for future supervision. Defer a shared writer. The [8.9 comparison](stage-8-9-concurrency.md#corrected-measurements) found a burst advantage but adequate staggered behavior and missed deadlines with slow publication. The saved audit still reconciles eight files, 254 runs and 20,296 acknowledged commands. Nothing in this lifecycle trial identifies a new contention problem.

At 9.2 close the Director left the [original 9.3 proposal](#original-proposal--database-ownership) open for review. The user subsequently selected the narrower operational experiment above.

**Recommendation after 9.3.** Keep direct SQLite and the existing MCP processes. In this one-board trial, exclusive operational ownership was sufficient **with** durable intent, guarded reservation and independent evidence. The lock alone was insufficient. Direct access remains valuable when supervision is unavailable. Retain the regression and defer a bridge, shared writer, batching and database redesign. Nothing here measures contention or requires replacing the working intake path.

**Limits.** The lock file must stay on a stable local filesystem. This is one grant, one attempt, one controlled retry and one simulated prompt. The owner observes the task after its startup pass. It does not restart itself, schedule other work, control Worker turns, send reviewer reminders or repair a checkout. Trust includes the operator, code and local filesystem. A hostile writer, older unguarded allocator, arbitrary direct SQL, lock file replacement, power loss, multiple boards sharing a destination and real Desktop delivery remain outside this result. Never infer absence from silence, elapsed time or an empty queue. Desktop has no demonstrated terminal rejection like the simulator. Hold unresolved sends for review. See [operational ownership](../findings.md#operational-ownership-and-interrupted-assignment).

**Recommendation after 9.4.** Keep direct clients and the compatibility tests. The interruption exposed no need for a bridge or a shared writer. Revisit viewer permissions if a user needs to grant another chat read-only access.

## Project upgrade and recovery

**21 December 2026.** Published main through `0b33f53` and ran all 296 tests successfully. Closed the two old project stdio connections. Saved the project configuration and 6H pin privately. With no open board handles, rehearsed the schema 13 to 15 migration on a SQLite backup before selecting build `541de60a428d`. The [upgrade command](../operator.md#upgrade-an-existing-board) took a second backup and rehearsed again before applying. Project workspace access stayed enabled. The experimental service, cloud gateway and external providers remained off.

Both backups, rehearsals and the upgraded board passed integrity and foreign key checks. All 77 rows across the original 17 tables matched. Seven activity entries matched the latest events. The other four new tables were empty. The live result matched the rehearsal. On private copies the old and new releases returned the same three Coordinator views and one Orchestrator view after checking the snapshot times separately.

Board check confirmed the pin and database both use schema 15. Installed verification passed for 29 tools, offline resources and 12 dedicated Worker tools. A fresh Desktop chat confirmed the loaded and configured builds matched without registration. Reconnect older chats before using them. To roll back, stop writers, preserve newer changes and restore the matching private schema 13 backup, config and build `357ee01efbb1` together. Changing only the pin leaves the board incompatible.
