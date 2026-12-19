# Stage 4 · Supervised worker recovery

**Coordinator 1.4.0 · Build `bf537b2cf946` · Schema 5**

An interruption is a reason to inspect the assignment. Only the designated reviewer can retire a worker's current attempt. The Orchestrator handles its Workers, and the Coordinator handles direct Workers and resolves holds for the entire board.

See the [recovery decision flow](../architectur.md#recovery-and-competing-updates) for the steps from inspection through reassignment.

## What each signal means

| Board label            | What the reviewer knows                           | Next step                                                          |
| ---------------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| Stale                  | No assignment or progress update in 15 minutes    | Check the thread and any active writers                            |
| Stopped or Interrupted | A hook observed a turn ending without a report    | Inspect partial work and check whether the worker resumed          |
| Blocked                | The worker reported a missing input               | Handle the blocker and resume the same attempt                     |
| Failed                 | An unsuccessful result was submitted or escalated | Inspect the decision history and review any pending report         |
| On hold                | An abandoned attempt needs a Coordinator decision | Reconcile the effect before authorizing another attempt, or cancel |

The first two abandonments per task can return directly to the queue if effects are known. Every later abandonment needs a Coordinator decision. An uncertain effect always triggers a hold, even on the first attempt. Resolving a hold does not reset the counter. This limit covers abandoned work. Review of submitted reports and dispatcher delivery retries have separate rules.

## What survives recovery

The same task retains its owner, reviewer, objective and dependency links. The old attempt keeps its worker, last progress, inspection revision, findings, partial-work evidence and side-effect assessment. The recovery transaction retires pending turn notices for that attempt only and invalidates any unused pairing code for the stopped worker. The next assignment receives a new attempt ID. The original attempt cannot claim, update, block or complete it.

Recovery requires an explicit reviewer confirmation. A Desktop process or external service can keep running after a turn ends. No automatic reassignment, OS process termination, worktree isolation or filesystem rollback is included. Follow the [operating procedure](../../README.md#recover-interrupted-work) before assigning another worker.

## Verification

The [Director testing handoff](../director-handoff.md) records the backup comparison, the installed release test and the in-app browser walkthrough.

- All 33 tests passed. [Recovery tests](../../test/recovery.test.mjs) cover stale snapshots, worker resumption, evidence retention, scoped permissions, escalation, duplicate calls, late writes and transaction rollback.
- [Independent MCP connections](../../test/stdio.test.mjs) exercised lost replies, competing recovery and completion, and two competing replacement assignments. Only one operation won each race.
- [Migration tests](../../test/migration.test.mjs) covered schema versions 2, 3 and 4, including an interrupted assignment and dependent task across reconnects. Both the rehearsal and live upgrade preserved 77 records and passed integrity and foreign key checks.
- The Skybridge preview used seven synthetic tasks. The Inspect filter separated stale, interrupted and held work from explicit blockers and failures. Refresh retained the recovery history and evidence.
- The installed release exposed 23 tools and both offline views. A disposable board received a synthetic Interrupt hook, escalated an uncertain effect, recorded reconciliation and assigned a replacement. The old worker's late result was rejected. The replacement result was accepted and all three deliveries were acknowledged. No live worker was interrupted.
