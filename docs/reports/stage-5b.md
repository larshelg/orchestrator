# Stage 5B · Parallel cloud orchestration

**Trial 2 passed on a disposable board on 20 December 2026.** A local Orchestrator supervised two independent Codex Cloud Workers through one stdio adapter. Both tasks were running at the same time. The Orchestrator resolved one planned blocker, accepted both child reports and submitted the combined result. The Coordinator independently verified and accepted it.

## Assignment and results

The objective was to compare native tool durations with cross-turn gaps from [experiments C3 and C4](cloud-workers.md). The Orchestrator created two tasks without dependencies. Neither Worker needed files, web access or a repository.

| Task | Input | Verified result |
| --- | --- | --- |
| 2 · Worker A | C3 native durations of 2,636 and 2,449 ms in chat A, 2,624 and 2,610 ms in chat B | Means of 2,542.5 and 2,617 ms. Overall mean of 10,319 / 4 = 2,579.75 ms. |
| 3 · Worker B | C4 UTC start times of 00:41:43.940 and 00:41:47.311. The Orchestrator withheld end times of 00:42:23.523 and 00:42:18.704 until the blocker arrived. | Gaps of 39.583 and 31.393 seconds. Both include time between turns. |

The integrated report distinguished elapsed time between turns from the duration of an individual call. Four calls and two gaps are too few to infer typical performance. The Director independently recomputed all five results from the original timing records.

## What ran live

The Director operated a disposable Coordinator identity, created one local Orchestrator chat and launched two repository-free cloud chats via the Codex CLI. The local chats used the pinned Desktop tools through `scripts/call.mjs` on the explicit pilot database. The Orchestrator created and assigned both children, approved their separate challenges, resolved the blocker and made the review decisions. The Director relayed Desktop prompts and challenges from the authorized chat. This trial did not test an autonomous dispatcher or independent chat creation by the Orchestrator.

The Workers made nine completed native MCP calls in total. Each registered once, claimed its own attempt, posted progress and completed. Worker B also reported a blocker. The adapter recorded distinct session and proof hashes. No new attempt was required to resume B.

| UTC | SQLite evidence |
| --- | --- |
| 01:13:03.443 and 01:13:07.469 | A and B claimed attempts 2 and 3. Both were running before A posted progress. |
| 01:13:12.763 and 01:13:20.197 | B raised blocker 1. A submitted report 2. Both deliveries went to the Orchestrator. The Coordinator inbox stayed empty. |
| 01:13:45 | The Orchestrator accepted A and acknowledged the blocker. B remained blocked until the missing timestamps reached its chat. |
| 01:14:16.536 and 01:14:24.023 | B resumed attempt 3 and submitted report 3. |
| 01:14:51–01:15:18 | The Orchestrator accepted B and submitted objective report 4. The Coordinator verified and accepted that report. |

All three tasks reached `done`. All four deliveries were acknowledged. No open attempts, unread messages or foreign key violations remained. SQLite integrity passed.

## Local failure checks

The [cloud tests](../../test/cloud.test.mjs) ran separate adapter and reviewer processes against disposable SQLite files. They covered these cases apart from the live trial.

- A second challenge for an already active chat could otherwise be approved against another Worker. Approval now rejects this conflict in the same transaction and preserves both original grants. The tests also rejected swapped sessions, wrong attempts, the wrong reviewer and early integration.
- Restarting the adapter invalidated the old proof. Fresh approval allowed work to resume on the same attempt. After the test discarded a completion response and closed the adapter, another connection recovered the single receipt and reviewed it without repeating the work.
- When a cloud completion raced a local recovery, exactly one operation committed. The test checked that a repeated report either returned the existing receipt or was rejected after recovery.

Automatic approval review blocked a proposed live tunnel restart while B was blocked because it would interrupt an outstanding assignment. The live connection stayed up until final acceptance. A mid-assignment restart through the hosted app remains unverified.

The first full suite exposed a separate SQLite startup race. Two processes opening a new database could contend while enabling WAL. The [database initializer](../../src/database.ts) now retries only that operation on SQLite busy errors, with bounded backoff. After the fix, 12 fresh boards each handled eight concurrent opens and registrations. All 96 registrations and 12 integrity checks passed.

## Build and cleanup

`pnpm check` passed 41 tests. `pnpm run verify` confirmed the unchanged Desktop pin `bf537b2cf946` with 23 tools and two offline views. The trial used the working copy's [pilot adapter](../../src/cloud.ts) and a schema 5 board with its pilot-only grant table. The startup fix has not been activated for Desktop.

The Director stopped the pilot client after all chats were idle. The first marker catalog refresh failed. After a tunnel health check and a settings reload, ChatGPT confirmed the refresh. The marker client and listener then stopped, and Studio remained running. The three trial chats remain in history. No live board or cloud repository was connected.

See [how to repeat this trial](../../README.md#repeat-the-two-worker-trial) and the [remaining Stage 5 checks](../improvements.md#cloud-execution-option).
