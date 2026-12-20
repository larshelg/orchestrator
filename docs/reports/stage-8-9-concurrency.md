---
id: "8.9"
title: Concurrency and service readiness
status: completed
owner: director
depends_on: ["8"]
current_phase: null
---

# Stage 8.9 · Concurrency and service readiness

**Completed and integrated locally · 21 December 2026.** [Independent review corrections](#phase-g-evidence) · [Comparison and recommendation](#phase-f-evidence) · [Failure and recovery trials](#phase-e-evidence) · [Reproduce and audit](#clean-repeat-and-audit)

## Objective and scope

When several teams finish work together, can Coordinator still record every decision, deliver each result to the right reviewer and recover safely after an interruption? Measure where time goes and recommend a write strategy for the [persistent service proposal](../future-work/persistent-coordinator-service.md#proposed-service-boundary).

This is a follow-up to the [completed Stage 8 trial](../reports/stage-8-system-review.md#external-objective-repeat). The user selected the service direction and requested a plan. The user approved all six phases on the dedicated branch. Keep Stage 9, provider integrations, hosted storage, schema changes and production activation separate.

Use temporary, file-backed SQLite boards and disposable repositories. Run real store operations from independent local processes. Simulate Workers, provider responses and Desktop delivery. No live board, credentials, paid calls, actual chat messages, persistent jobs or changes to the selected release. The Director must be able to run the fixture with the service stopped.

## Acceptance criteria

1. A second operator can reproduce the baseline and comparisons from a clean checkout with documented commands, pinned inputs and a fixed workload seed. Include one failing control that the verifier catches.
2. Compare the current code, optimized direct access and a bounded shared writer using the same workload, hardware, durability and correctness checks. Publish results for each tested load, including overload and inconclusive results.
3. Independently reconcile committed requests against the final board and simulated external effects. Require zero lost acknowledged operations, duplicate effects, wrong recipients, unauthorized transitions or applications of stale evidence. Reconcile every accepted request whose reply was lost. Never silently count an unresolved outcome as a success.
4. Identify the highest tested load that met the agreed budgets for each workload. Recommend an approach, state what evidence could change it and explain what Stage 9 would still need to establish. The shared writer can lose the comparison and the stage can still pass.

## Findings and proposed design

The [8.8 repeat](../reports/stage-8-system-review.md#repeatability-results) verified delivery with two local Workers and zero manual relays. It did not measure lock waits. [Idle polling](../findings.md#sqlite-writes-during-idle-polling) can request a write lock without changing any rows. [Workspace application](../../src/workspaces.ts) also publishes files during a transaction. Measure those paths separately from useful task writes.

The [SQLite baseline](../future-work/persistent-coordinator-service.md#sqlite-baseline) records the inspected runtime, WAL behavior, timeout and durability assumptions. Check effective settings on each fixture connection. Keep authoritative events, messages, attempts and [operational state](../architectur.md#operational-state-and-upgrades) in the same transactional boundary. A process-local queue cannot serialize other processes.

| Variant | What changes | Question |
| --- | --- | --- |
| A · Current direct access | Preserve the published Stage 8 behavior. Use an uninstrumented control to estimate measurement overhead. | Where does work wait today? |
| B · Optimized direct access | Reduce redundant lease writes and skip unnecessary reservations. Recheck eligibility and ownership under the write lock. | How much can we gain without another process? |
| C · Shared writer prototype | Route the same commands from independent clients to one temporary writer. Include transport and queue time. Keep scoped reads and the same store rules. | Does central scheduling improve useful throughput or tail latency enough to justify its failure modes? |

### Measurement rules

Use a fixed arrival schedule for comparisons. Keep the number of open sessions, offered operations per second and number of actual concurrent writers separate. Count scheduled, attempted, committed, acknowledged, rejected, timed-out and unresolved operations. Record retries against the original request. Include time spent waiting before dispatch so a saturated queue cannot appear fast by omitting delayed requests.

Measure time waiting to enter `BEGIN IMMEDIATE`, time inside the transaction, commit duration, queue delay and end-to-end latency separately. Track implicit writes such as lease renewals as well. Report sample counts, p50, p95 and p99 by operation where sample sizes support them, throughput, busy errors, lock acquisitions, changed rows, CPU, peak memory, WAL growth and checkpoint progress. Keep measurement output off the board under test. Use synthetic IDs and exclude prompt contents, credentials and private paths.

Before optimizing, record the target workload, latency and resource budgets, minimum useful improvement and repeatability rule in the evidence section. Choose them using the baseline and operational deadlines. Retain the [runner lease](../../src/acp-runs.ts) and [delivery lease](../../src/dispatcher.ts) as correctness constraints. A faster median cannot compensate for missed cancellation, lease expiry or duplicate delivery. If differences fall within run-to-run variation, prefer the simpler design and report the uncertainty.

## Decision history

| Date | Decision or proposal | Reason and effect | Source |
| --- | --- | --- | --- |
| 2026-12-21 | Explore persistent local execution with agent judgment preserved. | Evaluate database ownership separately from service lifecycle and deployment. | User direction and [service research](../future-work/persistent-coordinator-service.md) |
| 2026-12-21 | Publish the completed Stage 8 checkpoint and formalize 8.9. | Keep one checklist here. Stage 8 stays closed, Stage 9 remains unscheduled and Stage 7 remains independently schedulable. | User accepted the Director's proposed sequence |
| 2026-12-21 | Approved 8.9A–F at `fc9a298`, including one commit per phase. | Run only disposable experiments in the dedicated checkout. Independent review precedes any integration. No change to trust or deployment. | Direct user authorization to the Development Director |
| 2026-12-21 | Retain optimized direct polling on this branch. Recommend evaluating a bounded writer for burst traffic. | [Matched and clean repeat](#phase-f-evidence). Keep service design, integration and rollout separate. | Director recommendation for independent review |
| 2026-12-21 | Add 8.9G to the completed record after independent review. | Correct the benchmark, add regression tests, repeat affected measurements and perform final review before local integration. No push or activation. | User authorized corrections and merge to main |

## Development checklist

### 8.9A · Instrument one complete workflow

- [x] Record the revision, build, schema, host resources, runtime versions and effective SQLite settings. Exercise assignment, claim, report, review and receipt recovery on a fresh board from separate processes. Compare the final state with an independent expected record. [Evidence](#phase-a-evidence)
- [x] Hold a write transaction from another process for a known interval. Show the wait in the correct measurement and demonstrate a bounded busy failure with unchanged protected state. Compare instrumented and uninstrumented runs. [Evidence](#phase-a-evidence)
- [x] Publish the repeat command, sample output, fixture cleanup check and predeclared comparison rules. A deliberately missing receipt must make the check fail. [Evidence](#phase-a-evidence)

### 8.9B · Establish the load curve

- [x] Replay 1, 5, 10, 25, 50 and 100 simulated Workers under idle polling, steady work and synchronized completions. Add a busy reviewer, a long reader and a slow file publication as separate cases. Report any host limit or aborted run. [Evidence](#phase-b-evidence)
- [x] Repeat each measured case from the same starting snapshot after warm-up. Preserve per-run results. Compare constant work spread over more sessions with increasing total demand. Keep the [16-target Desktop dispatcher limit](../../src/desktop-delivery.ts) explicit. Synthetic load does not demonstrate live Desktop capacity. [Evidence](#phase-b-evidence)

### 8.9C · Reduce contention in the current design

- [x] Measure each change independently. Start with [runner renewal](../../src/acp.ts) and [idle delivery checks](../../src/desktop-delivery.ts). Verify an idle interval produces fewer unnecessary write attempts while newly eligible work is still found. [Evidence](#phase-c-evidence)
- [x] Recheck stale reservations, replacement Workers, revocation and competing claims. Preserve the [review and recovery rules](../architectur.md#recovery-and-competing-updates) and the ability to undo failed file publication. Drop an optimization if its safety or benefit cannot be demonstrated. [Evidence](#phase-c-evidence)

### 8.9D · Prototype a shared writer

- [x] Run a single temporary writer with a bounded queue, explicit overload response and per-request receipts. Compare it with A and B including client transport costs. Validate scope at execution time and acknowledge authoritative changes only after commit. [Evidence](#phase-d-evidence)
- [x] Test fair access for cancellation and revocation during a progress burst. Compare immediate recording with optional batching of independent telemetry at 50 ms or 100 samples, whichever comes first. Keep telemetry loss separate from board correctness. [Evidence](#phase-d-evidence)

### 8.9E · Verify failures and recovery

- [x] Interrupt before commit, after commit before reply, and after simulated delivery before confirmation. Restart, reconcile receipts and prove uncertain sends require inspection before retry. Race cancellation against completion and check both valid commit orders. [Evidence](#phase-e-evidence)
- [x] Exercise saturation, expired ownership, interrupted publication and a stale verification digest. A rejected operation must have no effect. After each run, check database integrity, foreign keys, reviewer visibility, final file hashes and absence of leftover processes and workspaces. Record failed variants even if discarded. [Evidence](#phase-e-evidence)

### 8.9F · Recommend the service boundary

- [x] Publish the A/B/C comparison, failures, interventions and highest passing load per workload. Independently repeat the deciding case from a clean checkout. Run `pnpm check` for any code changes. [Evidence](#phase-f-evidence)
- [x] Recommend retaining direct writes, adopting a shared writer or investigating a specific remaining constraint. Explain the cost of another process and whether lifecycle management alone warrants a persistent service. [Evidence](#phase-f-evidence)
- [x] Hand off the [Stage 9 design questions](../future-work/persistent-coordinator-service.md#possible-stage-9--persistent-coordinator-service) with evidence. Cover local supervision, transport, MCP compatibility, Worker ownership, multiple instances, upgrades and eventual remote hosting. Keep implementation and rollout as separate decisions. [Evidence](#phase-f-evidence)

### 8.9G · Independent review corrections

- [x] Fix delayed dependencies, percentile validation and dispatcher grouping. [Evidence](#phase-g-evidence)
- [x] Add regression tests for each finding. [Evidence](#phase-g-evidence)
- [x] Repeat affected measurements and distinguish superseded evidence. [Evidence](#phase-g-evidence)
- [x] Record independent review evidence and reconcile the recommendation. [Evidence](#phase-g-evidence)
- [x] Perform final integration review and merge to local main. [Evidence](#local-integration)

## Evidence

### 2026-12-21 · Planning baseline

Published implementation `241fff3` and research checkpoint `6f93210`. The [Stage 8 report](../reports/stage-8-system-review.md#repeatability-results) records development build `af73b82cd2e1`, schema 15, and 196 passing tests. The selected release remains `357ee01efbb1`, schema 13. The [polling estimates](../future-work/persistent-coordinator-service.md#where-to-measure-first) come from code inspection. At planning time no 8.9 benchmark had run.

The original comparison rules are preserved in [phase A](#comparison-rules-fixed-before-optimization).

### Phase A evidence

**21 December 2026.** Run `pnpm install --frozen-lockfile`, `pnpm check` and `node scripts/concurrency/control.mjs` from the project root. At `fc9a298` plus the [fixture](../../scripts/concurrency/fixture.mjs), the 197 tests passed. Apple M1 Max, 10 cores, 32 GiB, Darwin 25.6.0 arm64, Node 26.7.0, pnpm 11.25.0, build `af73b82cd2e1`, schema 15. Every Store reported SQLite 3.53.4, WAL, synchronous 2, FK 1, timeout 5000 ms, 4096-byte pages and 1000-page auto-checkpoint. The first check stopped on an undefined timeout. SQLite labels that column `timeout`. Read the scalar directly and verify every connection.

Two child processes assigned, claimed, reported, recovered message 1 by inspection and accepted. The observer checked task, attempt, activity, sender, recipient, events, evidence, decision, delivery, integrity and foreign keys. Removing the delivery in a rolled-back transaction failed with `missing receipt`. A third process held the writer for 150 ms. Progress spent 209.57 ms entering BEGIN, 0.90 in the body and 1.12 committing. With a 60 ms test-only timeout and 200 ms hold, busy returned in 75.41 ms, zero acquisitions and rows, identical inspection. Busy timeout is not a wall-clock deadline. Reaped the children and verified removal of all seven directories.

Summed local operation times including probes, excluding IPC and startup, were 4.14/4.15/4.65 ms plain and 4.55/3.92/4.64 instrumented. Median difference +9.5%, overlapping ranges. Keep identical instrumentation across comparisons. The [actor](../../scripts/concurrency/actor.mjs) measures explicit lock acquisition, body and commit separately, implicit writes as a whole and total changes including triggers. Never infer committed effects from a changes counter.

#### Comparison rules fixed before optimization

Use seed 89, 1/5/10/25/50/100 sessions, up to eight independent client lanes, one warm-up and two measured replays per cell from the same closed snapshot. Target 25 Workers across teams, stress through 100. One-second windows with an idle dispatcher sweep (groups of at most 16) and two runner ticks, 100 fixed progress calls, or one progress, terminal report and review per Worker staggered or in waves. Include late work from scheduled time through receipt. Stress reviewer, reader and publication separately at 25. Require both repeats to pass. No loss, unresolved requests, busy errors, rejection or incorrect state at passing loads. Explicit overload and fault injections are separate negative tests.

Budget p95 ≤100 ms, p99 ≤250 ms and every operation ≤500 ms, including cancellation and revocation. These allow substantial headroom over the single workflow while keeping oversight inside one runner pulse and well below 15/30 s runner/delivery leases. Use nearest ranks, max below 20 samples, suppress p99 below 100. Limit aggregate CPU to 1 core-second per offered second, summed process peak RSS to 2 GiB and WAL growth to 32 MiB with eventual checkpoint drain. Require ≥20% reduction in unnecessary lock requests for an idle change. To recommend a writer require a repeated extra passing load or ≥20% better useful throughput or p95 at target, beyond the observed run ranges, without losing passing cases or safety. Repeat the deciding case from clean sources. Prefer simplicity for ties or mixed evidence. These are local engineering budgets, not service guarantees.

### Phase B evidence

Run `node scripts/concurrency/curve.mjs A` after the build. [All 54 measured runs](data/89-baseline.jsonl) include one host record then JSON lines. Each cell restores a closed file with fresh synthetic identities, one owner and up to three delegated teams. The [driver](../../scripts/concurrency/curve.mjs) excludes setup and a full warm-up. A, B and C denote access strategies, distinct from phase letters. The [control](#phase-a-evidence) covers assignment and claim. The timed curve starts with claimed work. No real provider or transport participates.

Eight child processes multiplex sessions. Active lanes bound the number of simultaneous contenders. SQLite still admits one writer. From scheduled time, include timer slip, prerequisite delays, IPC and pending commands in latency. Queue measures through start of execution. Each offered second includes two 500 ms runner ticks and one dispatcher sweep for idle (a compressed two-second poll, with the original 100-Worker grouping corrected in [8.9G](#corrected-measurements)), 100 updates at 10 ms intervals for fixed, or progress/report/review at 20/320/650 ms plus a seed-89 rotation over 240 ms for steady. Burst removes the offsets. Dependencies still wait for receipts. Count whole commands separately from explicit write transactions and implicit UPDATE calls. Throughput uses at least the full offered second. Resource figures sum CPU deltas and process lifetime RSS peaks, a conservative bound that can include earlier parent peaks. WAL bytes measure allocated size after truncation and replay. End frames can be lower after auto-checkpoint.

**Correction.** Discarded a 25-session smoke run. Async IPC handlers overlapped in a process and clobbered instrumentation (10 explicit transactions instead of 31 on one idle sweep, null percentiles). Serialize each connection's work and reject nonfinite series. Replayed the full matrix, including 31 explicit transactions plus four implicit renewals at idle 25. All 4,394 commands reconciled. No host aborts, busy failures or retries. Peak 282.4 ms CPU, 934,512 KiB summed RSS and 4,169,472 WAL bytes. Every final checkpoint drained and every child exited before fixture removal.

**Results.** Idle, fixed and steady passed through 100. Burst passed at 1, 5 and 25. At 10 both p95s narrowly exceeded 100 ms. At 50 and 100 only one repeat passed. At 100 report lock waits reached 155 ms despite a 0.005 ms median. This is a noisy tail, not a monotonic capacity limit. At 25 the busy reviewer deferred the reminder, and a pinned read allowed zero of 732 frames to checkpoint until released. Both passed. Injecting 150 ms alongside real file publication under a write lock missed the budget twice (p95 214/209 ms). This isolates lock residence. Phase E tests the full integration path. Synthetic scale does not extend the 16-target Desktop command or establish live chat capacity. `pnpm check` passed 198 tests.

### Phase C evidence

Run `node scripts/concurrency/curve.mjs ARDB 25 idle`. [Separate replays](data/89-idle.jsonl) at build `541de60a428d` use the original loop calls (A), runner checks alone (R), delivery checks alone (D) and both (B) in forward then reverse order. Both repeats gave identical counts. Runner checks reduced renewal attempts from six to two (67% on that path, 35 to 31 overall), retaining the 500 ms timer, 15 s lease and transactional pickup. Delivery eliminated 29 of 29 empty reservations (35 to six overall). Together 35 to two, a 94% reduction. p95 was 22/22 ms for A and 1.5/1.5 ms for B. R alone was noisy at 13/24 ms. Keep the two independent reductions for their demonstrated write savings.

The [runner test](../../test/runner.test.mjs) observes newly queued work, expiry, successor and disable. The [delivery test](../../test/desktop-delivery.test.mjs) injects a claim or acknowledgment after eligibility. An initial assertion counted preparation's own lock. Reset the counter immediately after preparation. The repeat passed with no stale send and a new eligible target delivered once. The full 200-test check also covers replacement, competing claims, interrupted work and failed publication rollback. All fixtures closed. No change to the schema, explicit retry rule or production pin.

### Phase D evidence

Run `node scripts/concurrency/curve.mjs ABC` and `node scripts/concurrency/pressure.mjs`. [Matched runs](data/89-comparison.jsonl) use the same seed-89 schedule, snapshot bytes, Store code and durability. Each order ABC warms up, then ABC and CBA are measured. A invokes the Stage 8 operations directly on the new build. B adds the read hints. C runs B through [one queue](../../scripts/concurrency/writer.mjs) and a single short-lived Store process. Clients exchange opaque sequence IDs over private IPC with the trusted driver, which binds each operation to its channel. Execution still checks current scope. No listener, authentication claim or permanent receipt table. Existing Store receipts survive restart. In-memory queue IDs correlate replies during a run only.

The queue admits 128 waiting commands plus one executing, reserves two places for controls and serves at most two urgent items before waiting ordinary work. The limit covers admission, not all upstream IPC buffers. Latency includes the return path. Queue includes schedule slip through execution start. WriterQueue isolates just time awaiting the writer. Transport is residual round-trip time after subtracting execution and writer queue, including any client backlog. Do not sum overlapping metrics. C clients load less code than direct clients, so RSS is a fixture comparison only. An early small-load sweep overlapped a brief pressure replay. The deciding case ran separately in the clean repeat.

**Pressure.** Three runs of 183 requests each gave 128 committed (126 progress, cancellation and ACP disable), 53 explicit overloads, two denials and zero unresolved. The cancellation overtook queued progress on its attempt and the stale command failed. A mismatched Worker failed too. All recorded progress IDs matched. Cancel/revoke ms were 2.65/3.02, 7.96/12.41 and 1.78/2.13, ahead of normal drain at 46.82, 106.61 and 46.06 ms. Timed at queue admission, excluding the client hop. This cannot preempt an executing transaction.

**Separate telemetry.** In a disposable FULL WAL database, issuing 240 samples took 12.54/12.01/13.42 ms immediate versus 0.32/0.29/0.24 ms producer time with batching. The latter committed at 100, 100 and a 50 ms timer for 40. Simulated shutdown before the next flush lost ten more samples versus zero with immediate recording. This tests volatile loss and producer cost, not durable latency. Never batch board evidence this way.

**Comparison.** Across 162 measured runs, all 13,182 commands reconciled. A/B/C passed 44/45/52 of 54 runs respectively. No host abort, busy error or lease failure. At 25 synchronized Workers, B report p95 lock acquisition took 93/123 ms. C took 0.034/0.012 ms there, with 25/20 ms waiting in the writer queue and 3.9/4.4 ms residual transport p95. These are separate distributions. C peaked at 104 waiting in the matrix. All strategies missed the slow publication budget. All child processes exited and disposable data was removed. `pnpm check` passed 201 tests. The final comparison and independent repeat follow in phase F.

### Phase E evidence

Run `node scripts/concurrency/recovery.mjs`, `node scripts/concurrency/pressure.mjs` and `node scripts/concurrency/control.mjs`. [Fault hooks](../../scripts/concurrency/faults.mjs) kill only a disposable child. [Recovery](../../scripts/concurrency/recovery.mjs) passed on initial and repeated runs, again after tightening IPC cleanup and in the 202-test check. Each fixture checks integrity and foreign keys, reviewer-visible outcomes, any affected files, child exits and removal. The final control also removed the message after removing its delivery. Both omissions failed reconciliation.

| Interruption or conflict | Independent observation and response |
| --- | --- |
| Writer killed immediately before report commit | Caller received no success. Fresh writer found identical inspection, no receipt and no message. One retry of request 1 committed receipt 1. |
| Killed immediately after commit before reply | Fresh writer found receipt 1 and the expected sender. Replaying request 1 returned that receipt. Both cases ended in one review and delivery acknowledgment each. This uses Store idempotence for terminal reports, with no general exactly-once claim. |
| Cancellation versus completion | Two independent writers synchronized at BEGIN and COMMIT in both orders. The losers waited 41.3 and 39.9 ms in the final standalone run, changed zero rows and did not commit. Cancellation left no report. Completion left one reviewable message. |
| Simulated assignment sent before confirmation | A separate effect file recorded the authorized recipient exactly once. A killed dispatcher left generation 1 sending. After aging by 61 seconds the restart skipped it. Inspection found the send, claim marked received and another poll skipped. Explicit retry still requires confirmed absence. Reviewer reminders have their own bounded retry policy. |
| Expired runner | A scripted provider stream returned a stop marker for one reservation. Advancing the fixture clock 20 s allowed a successor. The old token could neither renew, reserve again nor report. The new runner did not reclaim the job. No external call. |
| Saturation and scope | The repeated [pressure check](#phase-d-evidence) reproduced the counts three times. Zero unaccounted effects. |
| Stale verification and crash during apply | Superseded verification text and a wrong digest were separately refused with original bytes intact. SIGKILL after publication but before COMMIT left the accepted file hash, zero application events and an unapplied integration. Restart refused to overwrite the changed destination. One scripted owner intervention after confirming exit and hashes restored the known fixture baseline. Fresh verification and application produced one recorded application and the expected final hash. Both workspace directories retired. |

**Limit.** The final case deliberately demonstrates a [recovery gap](../findings.md#interrupted-file-publication). Rewriting the fixture after inspection is a compensating action. There was one interrupted file write and a subsequent authorized publication. No blind retry, duplicate committed application or stale application occurred. An OS crash or partially published multi-file patch still needs separate investigation.

### Phase F evidence

**Decision for independent review, 21 December 2026.** Retain optimized direct writes in the development build. Recommend a bounded shared writer as the first design to evaluate for a separately authorized local service handling simultaneous completions. Its measured advantage is burst latency. The experiment did not establish a higher sustained throughput ceiling. No database ownership, deployment or trust change is approved by this result.

#### Highest load passing both repeats

These are simulated Worker sessions in the matched ABC comparison. Single-load stress cases ran only at 25. A dash means no tested size passed twice. The [original baseline](#phase-b-evidence) and clean repeat are independent checks on variability.

| Workload | A current | B optimized | C shared |
| --- | ---: | ---: | ---: |
| Idle sweep and ticks | 100 | 100 | 100 |
| Fixed 100 updates/s | 100 | 100 | 100 |
| Staggered progress, completion and review | 100 | 100 | 100 |
| Synchronized waves | 10 | 10 | 100 |
| Busy reviewer | — | 25 | 25 |
| Pinned reader | — | — | 25 |
| Slow publication | — | — | — |

**All matched measurements.** Each cell gives the two p95 values in ms, using the maximum for fewer than 20 calls. A failure means the whole run missed a predeclared budget. [Full distributions and resources](data/89-comparison.jsonl) include queue, transport, lock and transaction breakdowns. The same schedule offered 300 commands/s at 100 active Workers and all three completed that steady load. Resource maxima across the matrix were 327.2 ms CPU, 944,480 KiB summed RSS and 4,169,472 bytes of WAL. No checkpoint remained pinned after reader exit.

| Case and sessions | A | B | C |
| --- | --- | --- | --- |
| idle 1 | 2.6 / 2.1 | 1.6 / 5.0 | 4.3 / 5.5 |
| idle 5 | 24.4 / 24.3 | 1.6 / 1.7 | 4.2 / 2.7 |
| idle 10 | 40.0 / 24.3 | 5.7 / 6.5 | 9.8 / 3.2 |
| idle 25 | 28.3 / 23.1 | 1.7 / 1.5 | 4.5 / 5.1 |
| idle 50 | 12.0 / 24.8 | 2.1 / 2.1 | 7.0 / 7.0 |
| idle 100 (superseded in [8.9G](#corrected-measurements)) | 26.6 / 42.5 | 2.8 / 2.9 | 10.9 / 13.0 |
| fixed 1 | 5.3 / 3.8 | 5.3 / 5.0 | 4.0 / 4.8 |
| fixed 5 | 3.3 / 4.5 | 6.4 / 5.4 | 5.5 / 5.6 |
| fixed 10 | 5.0 / 5.2 | 5.3 / 4.9 | 5.2 / 5.4 |
| fixed 25 | 5.2 / 3.8 | 5.0 / 3.0 | 4.7 / 5.0 |
| fixed 50 | 2.5 / 6.6 | 7.9 / 4.4 | 2.6 / 7.2 |
| fixed 100 | 7.3 / 4.4 | 6.6 / 2.0 | 3.7 / 2.0 |
| steady 1 | 6.2 / 5.4 | 3.6 / 7.5 | 4.0 / 6.2 |
| steady 5 | 7.0 / 7.2 | 6.9 / 3.9 | 8.5 / 7.7 |
| steady 10 | 7.6 / 3.5 | 6.9 / 2.8 | 7.0 / 7.2 |
| steady 25 | 6.1 / 4.4 | 2.6 / 5.6 | 5.8 / 5.2 |
| steady 50 | 3.1 / 3.8 | 2.9 / 3.7 | 3.9 / 4.5 |
| steady 100 | 2.2 / 2.0 | 3.8 / 2.2 | 3.3 / 3.2 |
| burst 1 | 7.7 / 3.2 | 7.0 / 3.4 | 10.1 / 9.3 |
| burst 5 | 44.6 / 42.4 | 44.4 / 25.6 | 11.3 / 9.7 |
| burst 10 | 99.2 / 50.2 | 67.9 / 97.5 | 9.9 / 13.7 |
| burst 25 | 110.8 fail / 105.5 fail | 102.4 fail / 133.7 fail | 28.7 / 23.9 |
| burst 50 | 134.6 fail / 125.9 fail | 100.1 fail / 123.1 fail | 39.3 / 38.2 |
| burst 100 | 106.2 fail / 101.7 fail | 158.1 fail / 126.7 fail | 62.1 / 47.5 |
| busy 25 | 99.6 / 130.2 fail | 99.6 / 99.1 | 29.7 / 16.2 |
| reader 25 | 104.4 fail / 97.7 | 98.9 / 104.8 fail | 26.6 / 30.7 |
| slow 25 | 467.3 fail / 475.9 fail | 256.6 fail / 471.1 fail | 148.5 fail / 151.8 fail |

#### Clean repeat and audit

The first clean index export passed 201/202 tests. [Cloud workspace preflight](../../test/cloud.test.mjs) uses the checkout as a Git root and rejected an uncommitted plain directory. Repeated inside a fresh disposable repository in the dedicated checkout using all 222 tracked files from `d652698`. Matched every file and Git tree `5f15ed51c765e1dee8f0c39964bf823b6ae87954`. The temporary fixture commit `de78166` in the [repeat header](data/89-repeat.jsonl) refers to that tree. No linked worktree or clone. Ran the frozen offline install, all 202 tests and the deciding case on a clean build `541de60a428d`, schema 15, then rechecked files and removed the export. Same host and Director, independent build, fresh snapshots and child processes. The supervising Director subsequently repeated the review in [8.9G](#phase-g-evidence).

From a clean committed checkout on the [recorded host versions](#phase-a-evidence), use the following commands. Omit `--offline` if the pnpm cache has not been populated. Only dependency installation may need network access.

```sh
pnpm install --offline --frozen-lockfile
pnpm check
node scripts/concurrency/control.mjs
node scripts/concurrency/curve.mjs A
node scripts/concurrency/curve.mjs ARDB 25 idle
node scripts/concurrency/curve.mjs ABC
node scripts/concurrency/pressure.mjs
node scripts/concurrency/recovery.mjs
node scripts/concurrency/curve.mjs ABC 25 burst
node scripts/concurrency/audit.mjs
```

The last command checks the saved datasets, independently recomputes verdicts from aggregates and prints the comparison. It does not rerun the measurements. Before 8.9G the [audit](../../scripts/concurrency/audit.mjs) checked 230 measured runs and 18,274 scheduled and acknowledged commands across the four files. Negative controls and warm-ups are separate. A missing or erroneous reply stops a normal replay before publishing a passing row. Initial headers record dirty development revisions because the instrumentation was under construction. Use the clean repeat as the exact source checkpoint for the deciding case. The phase F branch also passed `pnpm check` with 202 tests. Closure checks resolved 496 local references across eight documents and confirmed all 19 existing Mermaid diagrams were unchanged.

**Independent 25-Worker burst p95, ms.** A produced 103.9/98.2, B 68.5/98.3 and C 22.4/22.8. B passed twice here after missing twice in the matched comparison. A passed twice in the earlier baseline. Treat exact direct cutoffs as uncertain. Across matched and clean cases, even the slowest C p95 (28.7) beat the fastest B (68.5) by 58%. C met the predeclared improvement rule and retained every passing B case. A single Worker burst and the optimized idle sweep often favored direct access. The original 100-session idle figures are superseded by [8.9G](#corrected-measurements). No clear general benefit for staggered work.

### Phase G evidence

**Independent review of `c7abb51`, 21 December 2026.** The supervising Director reported a clean build, 202 tests, 230 audited runs and 18,274 commands, and reproduced the pressure controls and the drop from 35 to two idle write attempts at 25 Workers. Their separate 25-Worker burst p95 measurements were A 65.8/69.4, B 125.2/133.6 and C 25.0/22.7 ms. These are the reviewer's reported results, separate from the datasets below. They found no blocker in the polling code and requested three benchmark corrections before integration.

| Finding | Change and regression evidence |
| --- | --- |
| An 800 ms publication could leave a scheduled review without a report promise. | The [scheduler](../../scripts/concurrency/curve.mjs) links command IDs before replay. Each review awaits its own report and each report awaits progress. A delayed chain retains its original arrival times while other attempts proceed. A deterministic test holds one attempt past both deadlines and verifies the other completes. |
| Two failed B burst rows could pass after changing p95 to zero and the verdict to true. | The [auditor](../../scripts/concurrency/audit.mjs) now checks sample counts, finite nonnegative values, required and unsupported percentiles, ordering, agreement of maxima and possible pooled ranks against per-operation summaries. The exact two-row change in a disposable copy now exits nonzero. The regression also tests missing ranks, impossible pooled values and invalid per-operation data. Summaries cannot authenticate raw samples. |
| The 100-Worker idle schedule put up to 25 targets on one dispatcher and mixed reviewers. | Group by reviewer and split each group at 16. Each dispatcher checks its own inbox. The regression verifies eight groups, one reviewer per group, exactly one inbox check each and complete, unique Worker coverage. The last dispatcher shares a process with the runner. |

[All three regression tests](../../test/concurrency.test.mjs) passed. These corrections change only the benchmark, tests and evidence. The production source matches the independently reviewed version. No changes to the 16-target CLI limit, lease, database schema or trust model.

#### Corrected measurements

Run `node scripts/concurrency/curve.mjs` with each argument list below after the [clean setup](#clean-repeat-and-audit). Each file includes a host record and two measured repeats per strategy after warm-up. Values are p95 milliseconds, including dependency and queue delays.

| Arguments and data | A direct | B optimized | C shared |
| --- | ---: | ---: | ---: |
| [`ABC 100 idle`](data/89-dispatch.jsonl) | 96.9 / 65.9 | 2.8 / 3.5 | 13.8 / 11.3 |
| [`ABC 25 slow 800`](data/89-delay.jsonl) | 1302.5 / 1300.7 | 1098.1 / 1091.9 | 804.0 / 798.3 |
| [`ABC 25 slow`](data/89-slow.jsonl) | 359.1 / 361.4 | 270.7 / 212.3 | 146.6 / 153.6 |
| [`ABC 25 burst`](data/89-burst.jsonl) | 117.9 / 71.4 | 67.1 / 137.2 | 28.4 / 21.8 |

**Superseded measurements.** Retain the two original baseline and six comparison idle rows at 100 for traceability. Use the corrected idle file for capacity. Four teams each had groups of 16 and 9. Each repeat issued 110 commands including eight inbox checks and two runner ticks. A requested 114 writes including implicit updates. B and C requested two each. All six corrected runs passed. The 25-Worker idle finding remains unchanged.

**Missed deadlines.** With the 800 ms hold, all six runs completed and failed the latency budget. Each recorded 50 reports or reviews delayed past their scheduled start by a prerequisite. Counts over the 500 ms end-to-end deadline were A 60/66, B 51/54 and C 51/50. These calls eventually returned and reconciled, so they are separate from transport timeouts. With the original 150 ms hold, every run exceeded the p95 budget and none exceeded 500 ms. In the burst repeat, A and B each passed once, C passed twice. The service recommendation stands. Direct thresholds remain variable and interrupted file publication still needs inspection.

**Integration review.** The Development Director checked the complete diff from `fc9a298`, confirmed that positive hints still recheck ownership and eligibility in the transaction, and verified that the prototype stays outside production entry points. The final `pnpm check` passed 205 tests on `541de60a428d`, schema 15. The expanded audit checks 254 recorded runs and 20,296 acknowledged commands in eight files, including superseded historical rows. The 24 new runs account for 2,022 commands with zero unresolved replies. No new release or provider access was needed.

#### Local integration

On 21 December 2026 the Development Director verified a clean local `main` at `fc9a298`, checked ancestry and the complete integration diff, and fast-forwarded it to `488b991` after the 205-test check. Both checkouts were clean at the same revision. The closing documentation records this verified merge. Nothing was pushed, activated or migrated. The development build remains separate from the installed schema 13 release.

## Outcome and lessons

The bottleneck depends on arrival timing. A single writer reduced lock contention when many reports arrived together. It also adds IPC, admission limits, one point of failure and a recovery obligation for every unconfirmed reply. Direct reads and writes remain adequate for the measured staggered work. Keep the simpler path if representative teams rarely burst, or if authenticated MCP transport, longer runs, ordinary background load or a different host eliminate the advantage. Two repeats on one Mac cannot predict hosted performance, real provider traffic or a live Desktop team limit.

Lifecycle supervision has its own rationale. A closed chat cannot settle an uncertain send, fence a stale runner or reconcile published bytes by itself. A supervised service could retain that responsibility while leaving judgment with reviewers. It would still need explicit ownership, durable recovery and an operator. The [Stage 9 questions](../future-work/persistent-coordinator-service.md#evidence-for-a-possible-stage-9) include multi-instance fencing, transport, Worker ownership, upgrades and hosting. Investigate interrupted and slow publication before depending on automatic restart. No service was installed or left running. No live board, real provider calls, credentials, Desktop messaging, activation or push were used. The recorded installed baseline stays `357ee01efbb1`, schema 13.
