# Coordinator improvements

**Goal** — Give the Coordinator one objective and receive a verified result without carrying messages between chats.

**[Stage 6B is installed](reports/stage-6b.md#installation-and-live-board-verification).** Schema 8 preserved all 77 original records. Cloud effort remains unverified. [Stage 7A](#7a--test-recommendations-before-enabling-installation) is next.

Use the [architecture](architectur.md) for how Coordinator works today and the [Director skill](../.agents/skills/coordinator-director/SKILL.md) for developing and verifying a stage. The [testing handoff](director-handoff.md) records the last verified installation and [repeatable checks](stage-4-fixtures.md).

## Open stages

### 7. Skill discovery, governance and learning

Start with recommendations only. Keep the [existing roles](architectur.md#who-makes-each-decision) in charge. Use general reasoning when a specialist skill adds no clear value. A skill cannot change a role, expand permissions or extend file ownership.

#### 7A · Test recommendations before enabling installation

- [ ] **During planning**, the Orchestrator checks approved project skills against each assignment. For a specific gap, use `find-skills` to suggest a candidate. The Coordinator does this for direct assignments.
- [ ] **During execution**, a Worker can investigate a gap and recommend a skill to its assigned reviewer. Continue independent work and report a blocker only if the missing capability prevents progress.
- [ ] Record the gap, expected benefit, source, revision, risks and reviewer decision with the attempt. Inspect external instructions and scripts as untrusted material. Keep private project details out of searches. Skip installation and execution of new candidates throughout this trial.

**Pass when** a disposable trial covers both discovery paths. Compare recommendations with reviewer expectations for an approved match, a genuine gap, an irrelevant but popular skill, conflicting instructions and a task needing no extra skill. Record missed matches and unnecessary suggestions. Require a reviewed decision on each case and zero unauthorized changes before proceeding.

#### 7B · Govern skill use in managed workspaces

- [ ] Allow automatic use of an approved project skill within its recorded scope. The assigned reviewer decides whether a recommendation fits the task. Only the Coordinator may approve a new external installation within the user's authorization.
- [ ] Review the exact contents and dependencies, pin the revision and digest, and limit installation to the [assigned workspace](architectur.md#isolate-edits-and-integrate-the-result). Workers cannot install globally. A changed revision requires fresh review.

**Pass when** local and cloud Workers verify the same approved content, reject unapproved or changed versions and preserve role, file and permission boundaries. Verify a denied request can fall back to ordinary work or surface a specific blocker.

#### 7C · Learn from reviewed outcomes

- [ ] Link actual skill use and version to the assignment, checks, rework and reviewer assessment. Record when a skill helped, caused problems or proved unnecessary. Keep unused recommendations separate.
- [ ] Use this evidence to suggest reuse, revision or retirement. Keep approval decisions with the Coordinator.

**Pass when** a later planning trial cites prior evidence to reuse a helpful skill and avoid a poor fit. A successful task alone never grants approval or proves a skill helped.

## Completed stages

| Stage                 | Verified outcome                                                                                                                                                            | Evidence                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1 · Direct roles      | The [Coordinator](../.agents/skills/coordinator-supervise/SKILL.md) and [Worker](../.agents/skills/coordinator-worker/SKILL.md) skills passed validation.                   | Nine store and stdio tests passed on build `205230c93b5c`. |
| 2 · Direct delegation | One reminder woke the Coordinator for both reports. It verified the greeting and acknowledged the missing approval without a developer relay.                               | [Desktop trial](reports/stage-2.md)                        |
| 3A · Delegated review | The [Orchestrator](../.agents/skills/coordinator-orchestrate/SKILL.md) reviewed its Workers and escalated the missing approval. The Coordinator confirmed the native panel. | [Scoped orchestration trial](reports/stage-3a.md)          |
| 3B · Dependencies     | Only accepted prerequisites unlocked integration. Competing assignment requests produced a single attempt.                                                                  | [Readiness and concurrency checks](reports/stage-3b.md)    |
| 4 · Recovery          | Recovery retained evidence, rejected late writes and held uncertain effects for a Coordinator decision.                                                                     | [Recovery checks and migration](reports/stage-4.md)        |
| 5A–5D · Supervised trials | Two local Workers and two mixed pairs integrated six regression tests with the Director managing files. | [Stage 5D](reports/stage-5d.md) |
| 5E · Managed workspaces | Native collection, conflict review, verified integration, checkpoint restoration and cleanup. | [Stage 5E](reports/stage-5e.md) |
| 6 · Reminder delivery | Supervised dispatcher restart, scoped routing, bounded retries and review recovery. | [Stage 6](reports/stage-6.md) |
| 6B · Worker reasoning | Reviewed Medium to High retry confirmed locally. Cloud settings remain unverified. | [Stage 6B](reports/stage-6b.md) |

The Stage 2 and 3A workflows passed with release approval deliberately withheld. The Stage 2 board check verified data only. Stage 3A confirmed panel placement on its own board.

### 5. Isolate parallel edits

- [x] Assign explicit file ownership. Use separate worktrees when available or isolated directories for projects without Git. Keep the workers connected to the intended board even if their checkout paths differ.
- [x] Define how the Orchestrator [inspects changes and verifies integration](architectur.md#isolate-edits-and-integrate-the-result) before submitting the result to the Coordinator.
- [x] Exercise disjoint edits, a deliberate conflict and an interrupted worker with partial changes. Preserve unrelated user edits.

**Verified in supervised trials.** Independent changes integrated cleanly. Reviewers resolved conflicting edits. The replacement worked in a separate checkout, and the interrupted Worker stopped after checking its superseded attempt.

#### Cloud execution option

[Experiments A–C5](reports/cloud-workers.md) informed the [Cloud Worker design](architectur.md#cloud-workers). Keep the integration checks common to local and cloud edits.

- [x] **5A · Single Worker.** Verify assignment-scoped native writes, blocker resolution and local acceptance on a disposable board. [Trial 1 evidence](reports/stage-5a.md).
- [x] **5B · Parallel cloud orchestration.** One Orchestrator supervised two cloud Workers, resolved a blocker and integrated both reports. Local process tests covered isolation, a recovery race, restart and lost responses. [Trial 2 evidence and limits](reports/stage-5b.md).
- [x] **5C · Cloud repository edits.** Verified the exact base, returned two edits, resolved a deliberate conflict and resumed a verified partial checkpoint. Full suites ran locally. [Trial 3 evidence and limits](reports/stage-5c.md).
- [x] **5C.1 · Reproducible cloud execution.** Both original Workers used prepared dependencies and ran the full suite after assignment. One needed the repository mount path clarified. [Evidence and limits](reports/stage-5c-1.md).
- [x] **5D · Local and mixed teams.** Two local Workers and two mixed pairs completed six tests. A deliberate conflict and an interrupted Worker required supervised integration and recovery. [Three trials and limits](reports/stage-5d.md).

Keep live boards disconnected until account authentication, credential handling and recovery under concurrent writes have been verified.

### 5E. Workspace management and integration

- [x] **5E.1** Bind an attempt to its workspace kind, reviewer, base, owned paths and lifecycle in SQLite.
- [x] **5E.2** Provision detached Git worktrees and independent directory copies. Return the same assignment contract for a cloud sandbox.
- [x] **5E.3** Capture local edits and receive cloud changes through the approved attempt. Reject out-of-scope changes and preserve checksummed checkpoints.
- [x] **5E.4** Combine reviewed changes in isolation, surface conflicts, record verification and apply only an approved result to an unchanged target.
- [x] **5E.5** Recover into a fresh workspace, retire stopped workspaces safely and replay [5D](reports/stage-5d.md).

**Verified on a disposable board.** The Orchestrator managed workspaces and verified three candidates. The Coordinator applied the final digest. The Director relayed prompts and checked the evidence. [Live trial and limits](reports/stage-5e.md).

### 6. Make reminder delivery reliable across restarts

- [x] Define opt-in startup, status and shutdown for dispatchers serving authorized Coordinator and Orchestrator inboxes. Keep manual operation available.
- [x] Test restart during a delivery lease, duplicate reminders, an unavailable Desktop app, exhausted retries and recovery on reopening the coordinator chat.
- [x] Repeat the [Stage 2 trial](reports/stage-2.md) after a restart. Verify that a second chat viewing the board leaves [reminder routing](findings.md#accessing-an-existing-board-from-another-chat) unchanged.

**Verified on a disposable board.** The restarted dispatcher woke the original Coordinator with one reminder for two reports. Reopening a reviewer connection recovered exhausted mail. A duplicate review committed once. See [the trial, simulations and restart limits](reports/stage-6.md).

### 6B. Choose Worker reasoning levels and retry after review

Keep the Director on Astra High. Let the Coordinator choose reasoning effort for each Worker assignment. For delegated work, the Coordinator sets the permitted range and the Orchestrator selects a level within it as the assigned reviewer. Leave the current default in place when no level is specified.

- [x] **At assignment**, pass the selected effort to the Worker launch or resume command. Record the model, requested level and level confirmed by the harness on each attempt. Check local and cloud support separately. Surface unsupported or unverified settings to the reviewer.
- [x] **At review**, compare the result with the acceptance criteria. If deeper reasoning could resolve a specific gap, explain the gap and select a higher supported level. For example, a Worker at Medium might verify normal delivery but miss a race between lease expiry and acknowledgment. The reviewer could request a High retry targeting that race. Missing permissions or inputs still require a blocker.
- [x] **On retry**, use `review_result` with `requeue`, then `assign_task` for a fresh attempt on the same task. Preserve the original evidence, reviewer, scope and criteria. Reuse the Worker chat when it supports the change, or use an authorized replacement. Require a new review before any further increase. At the highest permitted level, report the unresolved gap.

**Local trial passed.** Desktop confirmed Medium followed by High on the same Worker. The retry supplied the missing race analysis. Both cloud turns completed but their effort remained unverified. [Stage 6B evidence and limits](reports/stage-6b.md).

## Keeping the roadmap current

Keep open work and its pass criteria here. When a stage passes, summarize its outcome above, link the evidence in `reports/` and update the architecture for any changed behavior. Record the first intervention if a trial stalls and repeat that step after the fix.

For historical context, the [original plan](archive/plan.md) led to the [manual pilot](reports/pilot.md). The [parallel worker proposal](archive/parallel-workers.md) informed the [current scheduling rules](architectur.md#task-readiness).
