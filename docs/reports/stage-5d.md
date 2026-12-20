# Stage 5D · Local and mixed teams

**All three supervised trials passed on 20 December 2026.** One local Orchestrator managed six child tasks under one objective. Five local CLI Worker chats, including one replacement, and two Codex Cloud Workers used the same disposable SQLite board. The Director operated the disposable Coordinator, relayed authorized prompts, transferred files and resolved the conflict. The Orchestrator owned assignments, recovery and child review.

## Results

Every Worker began work at [commit 4380a20](https://github.com/larshelg/orchestrator/commit/4380a20228ba37f36e9c5e8db7054081f38c01b0) and tree `f4ce6aa656d25d98c436741b723ca07f8789f407`. The clean baseline passed 48 tests. Each of the six completed assignments passed 49 tests independently, with only the assigned file in Git status. The Director checked the file bytes and SHA-256 values against the receipts. Each integration run included the earlier changes and an unrelated README edit with a recorded hash.

| Trial | Assigned work | Evidence of overlap in UTC | Combined `pnpm check` |
| --- | --- | --- | --- |
| 5D.1 · Local | A checked [assignment exclusivity](../../test/assignment-race.test.mjs). B checked [reviewer isolation](../../test/reviewer-isolation.test.mjs). | Both claimed by 02:09:38. Both finished at 02:10:33. | 50 passed |
| 5D.2 · Mixed | Local C checked [cancelled prerequisites](../../test/dependency-cancel.test.mjs). Cloud E checked [review replay](../../test/review-replay.test.mjs). | Both claimed by 02:14:29. C finished at 02:15:22 and E at 02:15:34. | 52 passed |
| 5D.3 · Conflict and interruption | Local D, replacement R and cloud F worked on separate versions of [attempt history](../../test/attempt-history.test.mjs). | D and F claimed by 02:16:53 and both reported progress before recovery. | 54 passed |

The Orchestrator independently reran all six new tests, verified the merge and accepted each report. The Director accepted the integrated receipt after checking the final working copy. With the additional [launch regression](../../test/cloud-worker.test.mjs), `pnpm check` and `npm test` each passed 55 tests. Type checking passed.

## The saved checkout lagged behind GitHub

Both prepared cloud machines opened at the prior snapshot `0d79f23`. Worker E stopped before registration because the required commit was absent, even though the dependency check passed. The Director authorized fetching the exact public revision, verifying the fetched commit and tree and switching the clean checkout to detached HEAD. Worker E then passed preflight in the same chat.

The [launch helper](../../scripts/cloud-worker.mjs) now supports an optional `--refresh-from` argument for this public repository. Worker F received that scoped permission in its first prompt and completed the refresh without another instruction. Both Workers ran on Linux with Node 24.22.3 and pnpm 11.25.0 using the saved dependencies. Neither ran an install. The local worktrees used Node 26.7.0 and the same pnpm version with frozen offline installs.

## Interruption and conflict

1. D recorded a partial test at 02:17:17 with SHA-256 `3463e6303916a0cc97510eacd70fdcfce5da925f11cd0158f16cb3e5417b09e4`. After writes stopped, the Director interrupted the active CLI with Ctrl-C during a foreground wait. The CLI exited with status 1. Process and open-file checks found no remaining writer. The partial file still matched.
2. The Orchestrator inspected revision 34, recorded the reconciled effects, recovered attempt 6 at 02:18:06 and assigned task 6 to R under attempt 8. R verified the copied checkpoint in a separate worktree before completing it. On a read-only reconnect D saw `current: false` and `outcome: abandoned`. Its file remained unchanged. The regression test also rejects late progress from a superseded attempt.
3. F corrected a failed comparison between a SQLite row with a null prototype and a plain object. The final assertions compare the receipt fields and values. The full rerun passed. F finished at 02:18:26 and R at 02:19:27.
4. Both versions added the same previously absent file. `git merge-file -p` against an empty base exited 1 with one conflict. The Director retained the shared imports once and both test bodies byte for byte. The Orchestrator reproduced the conflict and verified the resolution. The merged SHA-256 was `2cc879dd4f4d201436c21964c82bcdf2887c6cf4e5de8da339e65000d9107a55`.

## Boundaries and cleanup

Coordinator 1.4.0 used one disposable schema 5 database with the pilot grant table. The local Workers called the original checkout’s pinned client with the explicit database path. Cloud Workers used the six-action adapter with separate reviewer approvals. All seven tasks finished, all seven deliveries were acknowledged and no attempts remained open. SQLite integrity and foreign key checks passed. A fresh in-memory verification confirmed the unchanged Desktop pin `bf537b2cf946`, 23 tools and both offline views.

The README fixture matched after every integration run. The Director retained the reviewed tests in the project and removed the six trial worktrees. The private app returned to its single marker tool, a native marker read passed, both temporary clients stopped and Studio remained running. No live board, release activation, push or PR was involved.

This was a controlled interruption after a checkpoint. Loss of a sandbox mid-write, automated file transfer and unattended recovery remain untested. Two non-Git source copies retained different edits to the same path in a separate file isolation check. No Worker chats ran in those copies. See the [mixed team procedure](../../README.md#repeat-the-manual-5d-procedure) and [Stage 6](stage-6.md).

## Stage 5 isolation and trial checklist

- [x] Assign explicit file ownership. Use separate worktrees when available or isolated directories for projects without Git. Keep the workers connected to the intended board even if their checkout paths differ.
- [x] Define how the Orchestrator [inspects changes and verifies integration](../architectur.md#isolate-edits-and-integrate-the-result) before submitting the result to the Coordinator.
- [x] Exercise disjoint edits, a deliberate conflict and an interrupted worker with partial changes. Preserve unrelated user edits.

**Verified in supervised trials.** Independent changes integrated cleanly. Reviewers resolved conflicting edits. The replacement worked in a separate checkout, and the interrupted Worker stopped after checking its superseded attempt.

### Cloud execution option

[Experiments A–C5](cloud-workers.md) informed the [Cloud Worker design](../architectur.md#cloud-workers). Keep the integration checks common to local and cloud edits.

- [x] **5A · Single Worker.** Verify assignment-scoped native writes, blocker resolution and local acceptance on a disposable board. [Trial 1 evidence](stage-5a.md).
- [x] **5B · Parallel cloud orchestration.** One Orchestrator supervised two cloud Workers, resolved a blocker and integrated both reports. Local process tests covered isolation, a recovery race, restart and lost responses. [Trial 2 evidence and limits](stage-5b.md).
- [x] **5C · Cloud repository edits.** Verified the exact base, returned two edits, resolved a deliberate conflict and resumed a verified partial checkpoint. Full suites ran locally. [Trial 3 evidence and limits](stage-5c.md).
- [x] **5C.1 · Reproducible cloud execution.** Both original Workers used prepared dependencies and ran the full suite after assignment. One needed the repository mount path clarified. [Evidence and limits](stage-5c-1.md).
- [x] **5D · Local and mixed teams.** Two local Workers and two mixed pairs completed six tests. A deliberate conflict and an interrupted Worker required supervised integration and recovery. [Three trials and limits](#results).

Keep live boards disconnected until account authentication, credential handling and recovery under concurrent writes have been verified.
