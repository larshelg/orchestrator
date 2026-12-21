---
id: "9"
title: Persistent Coordinator service
status: proposed
owner: director
depends_on: ["8.9"]
current_phase: "9.1"
---

# Stage 9 · Persistent Coordinator service

**9.0 complete.** The user approved consolidation and local integration. The remaining service plan is proposed. The first new work would be [Experiment 12](#91--experiment-12--implementation-requests). No service is installed by this work.

## Objective and scope

Let a Director submit a bounded implementation objective, leave the conversation and return to a verified result or an explicit request for review. The [development instance](../future-work/development-instance.md) is the first use case. Keep the Director outside the board and free to work directly. The Coordinator owns assignment, review and application. A local service would preserve the work and enforce decisions across restarts.

Start with a disposable local board and synthetic repository. Keep existing MCP contracts and direct operation available on boards outside service management. Defer remote hosting, autonomous spending, multiple simultaneous Directors on a shared destination, production installation and migration. Chat creation, delivery, provider use and publication each retain their own authorization requirements.

## Acceptance criteria

- A reconnecting requester can recover its reviewed result or see which decision is pending. A request cannot grant access to a board, authorize edits or choose its own reviewer.
- At most one service owns a managed board. After interruption, preserve committed decisions and reconcile uncertain effects before continuing. A stale client or Worker cannot change the result.
- Existing MCP clients retain tool discovery, visibility, denials and receipt semantics. Operators can drain, diagnose, recover and roll back on copies.
- Repeat a bounded external objective across teams with a controlled interruption. Independently reproduce the verified change, match the application receipt, account for every unresolved effect and count setup and relays.

## Findings and proposed design

[Stage 8.9G](../reports/stage-8-9-concurrency.md#corrected-measurements) compared database access patterns. [Experiments 1–11](../reports/development-pilot.md) tested delegation, recovery evidence and execution ownership. They answer different questions.

| Decision | Evidence and consequence |
| --- | --- |
| Keep optimized direct SQLite as the reference. | [Idle polling](../findings.md#sqlite-writes-during-idle-polling) fell from 35 write attempts to two. A bounded writer helped synchronized bursts, but all strategies missed deadlines with an 800 ms hold. Repeat measurements through the actual service before selecting a writer. |
| Test the request path first. | [Research](../reports/development-pilot.md#experiment-10--live-research-delegation) returned four reviewed answers. [Implementation](../reports/development-pilot.md#experiment-11--live-implementation-and-verification) still required a manually supplied objective. Test that gap on the existing Store before adding a daemon. |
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

## Development checklist

### 9.0 · Research consolidation and prototype adoption

- [x] [Integrate the pilot](#phase-90-evidence) as experimental code and preserve [all eleven experiments](../reports/development-pilot.md).
- [x] Combine [8.9 and pilot findings](#findings-and-proposed-design) and record the [component decisions](#component-review).
- [x] Establish [40 regression checks](#phase-90-evidence) on the merged build and verify the saved benchmark evidence.
- [x] Link the plan from the [roadmap](../roadmap.md), [architecture](../architectur.md#development-requests-and-service-ownership) and [handoff](../director-handoff.md#current-handoff). Keep unverified behavior explicit.

### 9.1 · Experiment 12 · Implementation requests

- [ ] Record the baseline in [the scripted handoff tests](../../test/director-handoff.test.mjs). The current catalog-only channel must reject a synthetic implementation objective without creating a task. Add a failing test for the new implementation path and preserve the research contract.
- [ ] Introduce a distinct request type. Bind the requester and reviewer outside the payload. Resolve the repository, base, allowed paths, approved checks and application scope against an independent grant. Reject unauthorized scope, a conflicting replay and another requester's lookup.
- [ ] Reuse the [hours fixture](../reports/development-pilot.md#experiment-11--live-implementation-and-verification). Disconnect after submission, lose a reply and retry the same ID. Recover one task and attempt, execute through a managed worktree, and withhold application until review and authorization both pass.
- [ ] Reconnect and verify the result against the accepted attempt, integration digest, successful check and application receipt. Verify the source independently. Return only scoped evidence. With a stale base, revoked scope or uncertain publication, require attention and leave the destination untouched by retries.
- [ ] With separate authorization, repeat with one real Desktop Coordinator and Worker. Keep the objective out of the setup prompt. Count launches, queued sends, manual relays, decisions and cleanup separately. Require zero manual objective or result relays and no Director board session.

### 9.2 · Service lifecycle

- [ ] Run one foreground service for a disposable board. Refuse competing owners including aliases, reconnect a client and drain cleanly.
- [ ] Interrupt the owner mid-request. Return unavailable until ownership is reconciled. Prove no silent fallback to direct writes.

### 9.3 · Database ownership

- [ ] Compare direct and bounded writes with the [corrected workload](../reports/stage-8-9-concurrency.md#corrected-measurements), realistic transport, slow publication and bounded admission. Record latency, fairness, overload and recovery before choosing.
- [ ] Recover a committed command after reply loss, reject changed payloads under the same ID and demonstrate how older direct writers are excluded from managed boards.

### 9.4 · MCP compatibility

- [ ] Compare stdio clients across direct and managed boards for discovery, role limits, paged reads, decisions and denied writes. Bind identity on connection and recheck authorization at execution.
- [ ] Reconnect after losing a response. Recover one receipt and prove viewer access cannot mutate state.

### 9.5 · Scheduling and delivery

- [ ] Reserve authorized work durably, wake after commit and recover a missed notification by scanning. Verify assignments and reviewer reminders have independent receipts.
- [ ] Exercise duplicate turns, delayed responses and revocation. Never resend solely because a queue snapshot is empty.

### 9.6 · Worker management

- [ ] Launch only within an active grant. Fence stale leases and prove a second execution cannot use a copied token. Require explicit handover for a follow-up.
- [ ] Revoke mid-attempt, preserve checkpoints and account for stopped writers and outstanding reservations without double spending. Use synthetic providers first.

### 9.7 · Monitoring and recovery

- [ ] Route interrupted work to the responsible reviewer with the last durable receipt and next safe action. Distinguish unknown outcomes from confirmed failures.
- [ ] Interrupt multi-file application, compare source hashes and receipts after restart and withhold automatic replay on mixed or uncertain results. Reject competing publication to the same destination.

### 9.8 · Operations

- [ ] Demonstrate health checks, drain, backup, migration, restore and rollback on disposable copies with matching build and schema. Block incompatible clients and avoid implicit migration during status checks.

### 9.9 · Acceptance

- [ ] Under separate authorization, repeat the [external objective](../reports/stage-8-system-review.md#external-objective-repeat) with several teams and a controlled interruption. Compare setup, interventions, uncertain effects and cleanup with earlier trials.
- [ ] Independently verify the resulting files, accepted inputs and receipts. Reconcile all outstanding effects and document remaining operator responsibilities before proposing rollout.

## Evidence

### Phase 9.0 evidence

**21 December 2026.** Pilot commit `861706d` from `fc9a298` merged into local `main` at `b16bdc9` with `c49c324` as first parent. Both branches contributed findings. The merge added eight experimental scripts and five test files alongside the notes. Product sources, MCP registration and package dependencies were unchanged.

**Checks.** Node 26.7.0 and pnpm 11.25.0. On the merged tree, `pnpm check` built `541de60a428d` (schema 15) and passed 245 tests. The [focused command](../reports/development-pilot.md#reproducing-the-scripted-checks) independently passed 40. Biome warned about a dangling local pnpm cache link to a former 6H checkout. No tracked file needed correction. `node scripts/concurrency/audit.mjs` verified eight saved files covering 254 runs and 20,296 acknowledged commands. The audit preserves measured deadline failures, including the 800 ms delay. It does not run a new benchmark. The documentation check resolved local links and parsed all 36 Mermaid diagrams.

**Limit.** The two live pairs and harness diagnostics belong to the earlier pilot. Consolidation ran scripted tests only. The project pin remained `357ee01efbb1` (schema 13). No new chats, service, provider use, live migration, activation or push.

## Outcome and lessons

The local checkout now includes reproducible regression coverage for a research handoff. The next unproven result is one implementation request followed through reconnection to its verified receipt. Service ownership, transport identity and recovery after interrupted publication remain open.
