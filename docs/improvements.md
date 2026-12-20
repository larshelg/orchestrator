# Coordinator improvements

**Goal** — Give the Coordinator one objective and receive a verified result without carrying messages between chats.

**Stage 5 is in progress.** [5C.1](reports/stage-5c-1.md) verified scoped edits and full checks in two prepared cloud checkouts. Next, test [5D local and mixed teams](#cloud-execution-option). Keep overlapping edits in isolated workspaces and resolve conflicts during review.

Use the [architecture](architectur.md) for how Coordinator works today and the [Director skill](../.agents/skills/coordinator-director/SKILL.md) for developing and verifying a stage. The [testing handoff](director-handoff.md) records the last verified installation and [repeatable checks](stage-4-fixtures.md).

## Open stages

### 5. Isolate parallel edits

- [ ] Assign explicit file ownership. Use separate worktrees when available or isolated directories for projects without Git. Keep the workers connected to the intended board even if their checkout paths differ.
- [x] Define how the Orchestrator [inspects changes and verifies integration](architectur.md#isolate-edits-and-integrate-the-result) before submitting the result to the Coordinator.
- [ ] Exercise disjoint edits, a deliberate conflict and an interrupted worker with partial changes. Preserve unrelated user edits.

**Pass when** independent edits integrate cleanly, competing edits surface for review and restarting a worker cannot overwrite another worker's output.

#### Cloud execution option

[Experiments A–C5](reports/cloud-workers.md) informed the [Cloud Worker design](architectur.md#cloud-workers). Keep the integration checks common to local and cloud edits.

- [x] **5A · Single Worker.** Verify assignment-scoped native writes, blocker resolution and local acceptance on a disposable board. [Trial 1 evidence](reports/stage-5a.md).
- [x] **5B · Parallel cloud orchestration.** One Orchestrator supervised two cloud Workers, resolved a blocker and integrated both reports. Local process tests covered isolation, a recovery race, restart and lost responses. [Trial 2 evidence and limits](reports/stage-5b.md).
- [x] **5C · Cloud repository edits.** Verified the exact base, returned two edits, resolved a deliberate conflict and resumed a verified partial checkpoint. Full suites ran locally. [Trial 3 evidence and limits](reports/stage-5c.md).
- [x] **5C.1 · Reproducible cloud execution.** Both original Workers used prepared dependencies and ran the full suite after assignment. One needed the repository mount path clarified. [Evidence and limits](reports/stage-5c-1.md).
- [ ] **5D · Local and mixed teams.** Repeat the integration checks across local worktrees and mixed local and cloud attempts.

Keep live boards disconnected until account authentication, credential handling and recovery under concurrent writes have been verified.

### 6. Make reminder delivery reliable across restarts

- [ ] Define opt-in startup, status and shutdown for dispatchers serving authorized Coordinator and Orchestrator inboxes. Keep manual operation available.
- [ ] Test restart during a delivery lease, duplicate reminders, an unavailable Desktop app, exhausted retries and recovery on reopening the coordinator chat.
- [ ] Repeat the [Stage 2 trial](reports/stage-2.md) after a restart. Verify that a second chat viewing the board leaves [reminder routing](findings.md#accessing-an-existing-board-from-another-chat) unchanged.

**Pass when** every report remains recoverable, duplicate reminders yield one review decision, and exhausted delivery is visible and retryable. Document which restart cases still require the user to reopen Desktop.

## Completed stages

| Stage                 | Verified outcome                                                                                                                                                            | Evidence                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1 · Direct roles      | The [Coordinator](../.agents/skills/coordinator-supervise/SKILL.md) and [Worker](../.agents/skills/coordinator-worker/SKILL.md) skills passed validation.                   | Nine store and stdio tests passed on build `205230c93b5c`. |
| 2 · Direct delegation | One reminder woke the Coordinator for both reports. It verified the greeting and acknowledged the missing approval without a developer relay.                               | [Desktop trial](reports/stage-2.md)                        |
| 3A · Delegated review | The [Orchestrator](../.agents/skills/coordinator-orchestrate/SKILL.md) reviewed its Workers and escalated the missing approval. The Coordinator confirmed the native panel. | [Scoped orchestration trial](reports/stage-3a.md)          |
| 3B · Dependencies     | Only accepted prerequisites unlocked integration. Competing assignment requests produced a single attempt.                                                                  | [Readiness and concurrency checks](reports/stage-3b.md)    |
| 4 · Recovery          | Recovery retained evidence, rejected late writes and held uncertain effects for a Coordinator decision.                                                                     | [Recovery checks and migration](reports/stage-4.md)        |

The Stage 2 and 3A workflows passed with release approval deliberately withheld. The Stage 2 board check verified data only. Stage 3A confirmed panel placement on its own board.

## Keeping the roadmap current

Keep open work and its pass criteria here. When a stage passes, summarize its outcome above, link the evidence in `reports/` and update the architecture for any changed behavior. Record the first intervention if a trial stalls and repeat that step after the fix.

For historical context, the [original plan](archive/plan.md) led to the [manual pilot](reports/pilot.md). The [parallel worker proposal](archive/parallel-workers.md) informed the [current scheduling rules](architectur.md#task-readiness).
