---
id: "8.9"
title: Concurrency and service readiness
status: proposed
owner: director
depends_on: ["8"]
current_phase: "8.9A"
---

# Stage 8.9 · Concurrency and service readiness

## Objective and scope

When several teams finish work together, can Coordinator still record every decision, deliver each result to the right reviewer and recover safely after an interruption? Measure where time goes and recommend a write strategy for the [persistent service proposal](../future-work/persistent-coordinator-service.md#proposed-service-boundary).

This is a follow-up to the [completed Stage 8 trial](../reports/stage-8-system-review.md#external-objective-repeat). The user selected the service direction and requested a plan. **Execution remains proposed.** Keep Stage 9, provider integrations, hosted storage, schema changes and production activation separate.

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

## Development checklist

### 8.9A · Instrument one complete workflow

- [ ] Record the revision, build, schema, host resources, runtime versions and effective SQLite settings. Exercise assignment, claim, report, review and receipt recovery on a fresh board from separate processes. Compare the final state with an independent expected record.
- [ ] Hold a write transaction from another process for a known interval. Show the wait in the correct measurement and demonstrate a bounded busy failure with unchanged protected state. Compare instrumented and uninstrumented runs.
- [ ] Publish the repeat command, sample output, fixture cleanup check and predeclared comparison rules. A deliberately missing receipt must make the check fail.

### 8.9B · Establish the load curve

- [ ] Replay 1, 5, 10, 25, 50 and 100 simulated Workers under idle polling, steady work and synchronized completions. Add a busy reviewer, a long reader and a slow file publication as separate cases. Report any host limit or aborted run.
- [ ] Repeat each measured case from the same starting snapshot after warm-up. Preserve per-run results. Compare constant work spread over more sessions with increasing total demand. Keep the [16-target Desktop dispatcher limit](../../src/desktop-delivery.ts) explicit. Synthetic load does not demonstrate live Desktop capacity.

### 8.9C · Reduce contention in the current design

- [ ] Measure each change independently. Start with [runner renewal](../../src/acp.ts) and [idle delivery checks](../../src/desktop-delivery.ts). Verify an idle interval produces fewer unnecessary write attempts while newly eligible work is still found.
- [ ] Recheck stale reservations, replacement Workers, revocation and competing claims. Preserve the [review and recovery rules](../architectur.md#recovery-and-competing-updates) and the ability to undo failed file publication. Drop an optimization if its safety or benefit cannot be demonstrated.

### 8.9D · Prototype a shared writer

- [ ] Run a single temporary writer with a bounded queue, explicit overload response and per-request receipts. Compare it with A and B including client transport costs. Validate scope at execution time and acknowledge authoritative changes only after commit.
- [ ] Test fair access for cancellation and revocation during a progress burst. Compare immediate recording with optional batching of independent telemetry at 50 ms or 100 samples, whichever comes first. Keep telemetry loss separate from board correctness.

### 8.9E · Verify failures and recovery

- [ ] Interrupt before commit, after commit before reply, and after simulated delivery before confirmation. Restart, reconcile receipts and prove uncertain sends require inspection before retry. Race cancellation against completion and check both valid commit orders.
- [ ] Exercise saturation, expired ownership, interrupted publication and a stale verification digest. A rejected operation must have no effect. After each run, check database integrity, foreign keys, reviewer visibility, final file hashes and absence of leftover processes and workspaces. Record failed variants even if discarded.

### 8.9F · Recommend the service boundary

- [ ] Publish the A/B/C comparison, failures, interventions and highest passing load per workload. Independently repeat the deciding case from a clean checkout. Run `pnpm check` for any code changes.
- [ ] Recommend retaining direct writes, adopting a shared writer or investigating a specific remaining constraint. Explain the cost of another process and whether lifecycle management alone warrants a persistent service.
- [ ] Hand off the [Stage 9 design questions](../future-work/persistent-coordinator-service.md#possible-stage-9--persistent-coordinator-service) with evidence. Cover local supervision, transport, MCP compatibility, Worker ownership, multiple instances, upgrades and eventual remote hosting. Keep implementation and rollout as separate decisions.

## Evidence

### 2026-12-21 · Planning baseline

Published implementation `241fff3` and research checkpoint `6f93210`. The [Stage 8 report](../reports/stage-8-system-review.md#repeatability-results) records development build `af73b82cd2e1`, schema 15, and 196 passing tests. The selected release remains `357ee01efbb1`, schema 13. The [polling estimates](../future-work/persistent-coordinator-service.md#where-to-measure-first) come from code inspection. No 8.9 benchmark has run.

For each experiment record the setup, hypotheses, expected and observed outcomes, interventions, repeat results, limitations and cleanup. Attach the workload definition and comparison budgets before recording B or C results.

## Outcome and lessons

Pending the measurement and recovery trials. No change to database ownership has been selected.
