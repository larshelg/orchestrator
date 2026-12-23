---
id: "16.8"
title: Simplify delivery after dispatcher removal
status: completed
owner: director
depends_on: ["16"]
current_phase: null
---

# Stage 16.8 · Simplify delivery after dispatcher removal

**Deployed · 23 December 2026 UTC.** [Final verification](#final-verification) passed for Desktop delivery and hosted review on disposable boards. Build `6fc0d5301ef3` uses one grant path and records each reminder batch in one update. A fresh Desktop chat confirmed the [project rollout](#project-rollout).

## Objective and scope

Make delivery easier to maintain by removing obsolete test paths, duplicated setup and experiments whose useful checks now exist elsewhere. Keep the [operator workflow](../operator.md#delivery), [delivery contract](../../SPEC.md#stage-167--delivery-without-a-standalone-dispatcher), board schema, MCP catalogs and permissions unchanged. Leave the ACP runner, board refresh, provider integrations and Stage 17 outside this work.

## Acceptance criteria

- Identify the maintenance work removed. Show where each distinct failure case is still exercised. Retain code when its removal would weaken a guarantee or push work onto operators.
- Preserve one authorized reminder route per reviewer, durable receipts, bounded retries, manual recovery and zero periodic delivery reads. A queue receipt cannot decide a report. An uncertain Worker send stays on hold.
- Compare the same scenarios before and after, using a temporary installation, disposable boards, a recording Desktop queue and a signed loopback receiver. Run the complete project checks on the final candidate. Leave the project pin and live board untouched.

The initial estimate of **500–1,000 fewer lines** is a hypothesis. Report net changes separately for runtime, scripts and tests. Count replacement helpers and moved code. A smaller change that removes a maintenance burden can pass.

## Findings and proposed design

| Area | Observed on `1e897aa` | Proposed action |
| --- | --- | --- |
| Test-only delivery | [The server](../../src/server.ts) accepts `--desktop-trial` in an isolated test mode. Only [one test file](../../test/desktop-commit.test.mjs) passes it. [Real grants](../../src/desktop-grant.ts) still call `desktopTrial`. | Migrate the caller to the packaged grant path before deleting the flag. Keep ordinary connections passive. |
| Experiments | The [delivery](../../scripts/dot-delivery-probe.mjs), [deadline](../../scripts/dot-deadline-probe.mjs) and [team](../../scripts/dot-deadline-team.mjs) probes total 1,235 lines. Four test files import their helpers. | Separate reusable fixtures from standalone scenarios. Check the roughly 580 lines of standalone sections for unique controls before retiring any. |
| Old benchmark | The [100-Worker test](../../test/concurrency.test.mjs) models eight polling dispatchers. Its [scheduler](../../scripts/concurrency/curve.mjs) also serves other workloads. | Preserve the [8.9 comparison](../reports/stage-8-9-concurrency.md#phase-c-evidence) and its audit. Evaluate current idle behavior against [16.7](../reports/stage-16-event-driven-coordinator.md#167-packaged-comparison). |
| Shared delivery | [Desktop](../../src/desktop-trial.ts) and [hosted review](../../scripts/dot-recovery.mjs) still use [inbox leases and deadlines](../../src/dispatcher.ts). The functions named `pollInbox` and `pollDesktop` perform one check per call. | Simplify duplicated logic and misleading names where useful. Keep the read-only eligibility check and the authoritative recheck under the write lock. |

## Decision history

| Date | Decision | Effect | Source |
| --- | --- | --- | --- |
| 23 December 2026 | Formalize 16.8 as a follow-up to the deployed release. | Keep the completed Stage 16 report intact. Start with review and measure any savings. | User requested planning after the Director's dependency review. |
| 23 December 2026 | Advance only the test launcher proposal to 16.8.2. | Migrate flag-dependent tests first. Review equivalent coverage before removing the flag. Leave runtime simplification and the four reliability findings separate. | Coordinator review, [Director check](#director-check) and user assignment to the Coordinator. |
| 23 December 2026 | Resume only 16.8.2 after the overnight interruption. | Recheck the unchanged candidate, integrate into local `main` and close the disposable assignment. Leave later phases and the installed release alone. | User requested integration and authorized the original Coordinator to record its review. |
| 23 December 2026 | Share probe setup and retain all standalone scenarios. | Remove duplicate timers, pairing and recording logic. Preserve the published replay and historical polling comparison. | Coordinator's scenario review, [Director replay](#fixture-consolidation) and user approval to integrate 16.8.3. |
| 23 December 2026 | Simplify repeated work inside a single grant, receipt or reminder lease. | Keep independent permission checks, read-only eligibility checks and locked reservations. Leave module names and scheduling unchanged. | User requested 16.8.4 after integration of 16.8.3. See the [delivery comparison](#delivery-comparison). |
| 23 December 2026 | Close 16.8 after comparing the installed package and candidate. | Recommend including the changes in the next planned release. The installed build stays selected. | User requested 16.8.5. [Verification and limits](#final-verification) informed the Director's recommendation. |
| 23 December 2026 | Deploy 16.8 to the project. | Select the verified build, retain the previous package and leave delivery off. | User requested commit, push and deployment and approved one fresh Desktop verification chat. See [project rollout](#project-rollout). |

## Development checklist

For each change, link the result here. A decision to retain a path needs a concrete counterexample. If a change breaks a protected case, restore the working path and keep the failing example.

### 16.8.1 · Read-only review

- [x] Trace one managed assignment, one research assignment and one hosted blocker through authorization, receipt and decision. For each proposed removal record the caller, current cost, counterexample, surviving check and recommendation to keep, merge or remove. Rank the smallest reversible change first. [Delivery traces and recommendations](#delivery-review)
- [x] Independently check the highest-ranked recommendation against the [Stage 11 simplification criteria](../reports/stage-11-simplification.md#acceptance-criteria). Return the removal list and retained safeguards before editing. If the review finds no defensible saving, record that conclusion and stop. [Director check](#director-check)

**Optional team review.** With separate authorization, use one local Coordinator and three local read-only Workers on a disposable board. Divide the review into runtime and grants, tests and fixtures, and experiments and benchmarks. Use [research delivery](../operator.md#automatic-research-delivery) with no Worker workspaces. The Coordinator challenges overlaps and the Director checks the recommendation against source. Direct inspection can answer the same questions without starting chats.

### 16.8.2 · Use one grant path

- [x] Reproduce the affected stdio cases using a temporary pin and the [installed test setup](../../test/dot-installed.test.mjs). Prove a committed assignment queues once, a rollback queues nothing and the send occurs outside the write transaction. An independent Worker connection must still wake its reviewer. [Migration checkpoint](#grant-migration-and-verification)
- [x] Remove the test-only launcher path once those cases pass. Verify no send on missing, expired or revoked permission, wrong board, changed pin or replacement attempt. Keep the 15-minute bound, inbox-only mode and the separate research opt-in. Keep the [retired command checks](../../test/reminders.test.mjs). [Integration result](#grant-migration-and-verification)

### 16.8.3 · Consolidate fixtures and experiments

- [x] Map each probe scenario to a retained test or a documented reason to keep it. Share only repeated setup. Preserve the [blocker races](../../test/dot-blockers.test.mjs), [writer exit and WAL recovery](../../test/board-changes.test.mjs), and independent stdio and packaged tests. Run the affected tests separately so shared state cannot hide failures. [Scenario map and isolation checks](#fixture-consolidation)
- [x] Retire redundant polling scenarios only where the historical measurements remain reproducible. Record the revision and command for retired experiments, repair links and run [`node scripts/concurrency/audit.mjs`](../../scripts/concurrency/audit.mjs) against its original data. Keep contention, rollback and interrupted publication checks. [Decision to retain the benchmark](#fixture-consolidation)

### 16.8.4 · Simplify the remaining delivery code

- [x] Review the local grant, [Worker reservation](../../src/desktop-delivery.ts) and shared reminder paths. Remove redundant branches only where every caller supplies equivalent scope. Check imports, packaging and [source references](../../scripts/dot-project.mjs) before renaming anything. [Changes and retained paths](#delivery-comparison)
- [x] Replay competing senders, a lost queue response, a blocked Worker and an interrupted reviewer. Require one receipt per authorized send, one answer per current question and one durable decision. Verify the [review grace period](../../test/reviewer-reminders.test.mjs), retry limit and rejection of conflicting decisions. [Replay and integration](#delivery-comparison)

### 16.8.5 · Verify the result

- [x] Use the [delivery findings](../findings.md#assignment-delivery-and-review-reminders) and [replay findings](../findings.md#mcp-events-replay) to compare both routes on disposable data. Check commit, rollback, lost hints, reconnect and duplicate signals. Assert zero recurring delivery reads between known deadlines on a quiet board. Test that the hosted reviewer receives no Desktop reminder. [Packaged comparison](#final-verification)
- [x] Run `pnpm check`, verify both packaged paths in isolation and check changed links. Report the removed paths, retained risks, net lines, test changes, any intervention and cleanup. Reconcile differences from the 423-test baseline by behavior. State whether the result merits a separate release. [Test reconciliation](#final-verification) and [release recommendation](#outcome-and-lessons)

## Evidence

**23 December 2026 · Planning baseline.** The [deployed code](../reports/stage-16-event-driven-coordinator.md#project-rollout) is `03b5802`, build `7937c70b4f49`, schema 16. Source inspection on `1e897aa` found references to `dispatcher.js` in three source files, four scripts and fifteen test files. This establishes dependencies only.

### Delivery review

**16.8.1 · 23 December 2026 UTC · `1e897aa`.** The existing Coordinator used two earlier architecture and test coverage reports, then traced the source and tests independently. This was a read-only review. It required no new Workers, board operations or test runs. The traces describe the baseline behavior the next change must preserve.

| Route | Authority, receipt and decision | Regression to preserve |
| --- | --- | --- |
| Managed Desktop | The [original reviewer](../../src/server.ts) loads a [grant](../../src/desktop-grant.ts) for a specific build, board and named Workers. The first attempt after the grant cursor consumes the slot. [Delivery](../../src/desktop-delivery.ts) checks the workspace and reserves the send before queueing outside the transaction. Claim settles the receipt. A report prompts the reviewer to decide explicitly. | [Commit, rollback, blocker reply and completion](../../test/desktop-commit.test.mjs) with an independent Worker. An uncertain send stays on hold. |
| Read-only research | Only the Coordinator can grant research delivery. The [assignment](../../src/store.ts) must explicitly select research, with default effort and no workspace. Claim and review use the same receipts and decisions. An ordinary text task or replacement cannot inherit the grant. | [Packaged grant and revocation](../../test/dot-installed.test.mjs) and [mode boundaries](../../test/desktop-delivery.test.mjs). The [older pilot](../../scripts/research-fixture.mjs) implements its own eligibility checks and cannot prove schema 16 behavior. |
| Hosted blocker | The [paired reviewer](../../src/dot-requests.ts) sees the current authorized question through one hosted reminder lease. Answer and acknowledgment commit together. A [separate permission](../../scripts/dot-recovery.mjs) can wake one Worker for the exact unread reply. The Worker acknowledges it. The eventual report still needs a decision. | [Concurrent answers, rollback and replay](../../test/dot-blockers.test.mjs). Count stored replies and prompts separately. A hosted reviewer must receive no Desktop reminder. |

**Ranked recommendations**

1. **Migrate the sole caller of `--desktop-trial`, then remove the launcher if coverage holds.** See the [Director check](#director-check).
2. **Reuse packaged setup** for installation, registration and cleanup. Keep the stronger SQLite recorder and deterministic engine tests.
3. **Share only repeated probe setup.** A simulated clock and SQL counts cannot measure real time from writer exit to delivery. Keep independent clocks, boards and senders.
4. **Retain standalone scenarios until mapped.** Four test files import the probes. Preserve unmanaged siblings, concurrent versus serial hints, failed observation and [a late commit with every signal suppressed](../../scripts/dot-deadline-team.mjs). A successful [WAL observation test](../../test/board-changes.test.mjs) cannot expose a report that stays unseen until reconnect.
5. **Retain the [historical workload](../../test/concurrency.test.mjs) and [audit](../../scripts/concurrency/audit.mjs).** They catch mixed reviewers and oversized groups in the old benchmark. Measure today's idle behavior against the [packaged comparison](../reports/stage-16-event-driven-coordinator.md#167-packaged-comparison).
6. **Keep one-shot checks and shared leases.** Removing the eligibility checks would add empty write transactions. Removing the locked recheck could let competing senders spend the same reminder twice. Preserve [retry and acknowledgment races](../../test/reminders.test.mjs) and [review deadlines](../../test/reviewer-reminders.test.mjs).
7. **Defer scheduling changes and renames.** No demonstrated saving justifies changing the [pinned source references](../../scripts/dot-project.mjs) and their callers.

### Director check

**16.8.1 · Baseline at `1e897aa`.** Searching `src/`, `scripts/` and `test/` for `--desktop-trial` found one caller, [desktop-commit.test.mjs](../../test/desktop-commit.test.mjs). Its helper injected the same scope into both reviewer and Worker processes. The Worker could therefore send the reviewer's reminder itself. The test could pass even if the reviewer missed the commit. In the installed path only the original reviewer loads the grant and must [observe the other process's commit](../../src/board-changes.ts).

The removable responsibility was the [server's test-only setup and registration branch](../../src/server.ts). Keep [`desktopTrial()`](../../src/desktop-trial.ts), which real grants call. The [installed tests](../../test/dot-installed.test.mjs) already exercised independent writers, but their shell recorder only logged arguments. Retain the recorder that acquires `BEGIN IMMEDIATE` on a second connection and sees the committed reservation or lease before the queue call returns. Check the exact prompt arguments too.

**Removal condition.** Run the migrated stdio cases with the launcher still present. Give only the reviewer a real temporary grant. Require one independent Worker report, one reviewer reminder lease and one explicit decision, with no Worker-side delivery authority or periodic reads. Retain rollback, writer death, reviewer restart and permission failures. Then remove the flag and repeat. Keep direct tests with injected senders and controlled clocks. Compare setup cost, runtime and net changes including helpers. Reconsider removal if it requires substantial duplication or weaker checks. No operator step or new infrastructure is justified.

### Separate reliability findings

These are source-review findings outside 16.8.2. No impact measurement or fix is claimed here.

| Finding | Follow-up check |
| --- | --- |
| An invalid workspace can interrupt [Worker reconciliation](../../src/desktop-trial.ts) before inbox processing and scheduling. | Invalidate one workspace while another Worker reports. Check the unrelated reminder and next deadline. |
| [Recovery](../../src/store.ts) can post a hold to the same reviewer, but `recover_attempt` is absent from the [post-commit notices](../../src/desktop-trial.ts). | Trigger a self-addressed hold without another connection writing. Check the reminder independently of the stored message. |
| [Reservation](../../src/desktop-delivery.ts) runs [Git validation](../../src/workspace-files.ts) while holding the SQLite writer lock. | Measure a competing writer's wait before changing validation order. |
| The [hosted reply](../../scripts/dot-recovery.mjs) checks active permission before reservation but omits the expiry used for the locked recheck. | Hold the writer lock across expiry and check whether a reply prompt can still queue. |

### Grant migration and verification

**16.8.2 · 23 December 2026 UTC.** One local Coordinator and one local Worker used a disposable board and a managed worktree at `1e897aa`. The Coordinator reviewed the test migration before authorizing the server edit. The [shared fixture](../../scripts/desktop-test-fixture.mjs) installs a temporary pin and issues real grants. Its recorder checks the original reviewer's identity, captures exact arguments and opens a second SQLite write transaction to confirm the reservation is visible. Tests wait for the corresponding receipt before claiming work or reviewing reports.

| Six delivery suites | Build | Passed | Elapsed |
| --- | --- | ---: | ---: |
| Original tests | `7937c70b4f49` | 42/42 | 7.3 s |
| Migrated tests, same server | `7937c70b4f49` | 50/50 | 10.0 s |
| Retired launcher, Director rerun | `9cfeb42c1370` | 51/51 | 10.3 s |

The [retirement test](../../test/desktop-commit.test.mjs) failed on the original server as expected. The candidate rejects the obsolete argument before opening a board. The grant loader remains the only stdio source of delivery authority. Coverage includes an ordinary Worker waking its reviewer, rollback, restart, the 15-minute window, wrong board, changed pin, revocation, replacement attempts, inbox-only delivery and research opt-in. Direct engine tests still use controlled clocks. The [retired CLI checks](../../test/reminders.test.mjs) remain in place.

Three supplementary runs spanned Mac sleep and produced timeouts or refusals. The Director compared all four files to the verified integration, reproduced build `9cfeb42c1370` and reran the same six suites awake with unchanged deadlines. To repeat after a build, run the following command with local loopback and filesystem notifications available.

```sh
node --test test/desktop-commit.test.mjs test/dot-installed.test.mjs test/reminders.test.mjs test/research-delivery.test.mjs test/desktop-delivery.test.mjs test/reviewer-reminders.test.mjs
```

**Independent comparison.** The Director also ran the original packaged tests against the candidate. In separate 66.5-second quiet windows on each build, temporary instrumentation counted zero SQLite calls from the Desktop reviewer. The hosted reviewer made 36 calls at each of two known deadlines near 30 and 60 seconds and none between. These short reviewer measurements complement the [earlier full-window test](../reports/stage-16-event-driven-coordinator.md#167-packaged-comparison).

**Cost.** Runtime code shrank by 18 lines. The shared test fixture added 181 lines in `scripts/` and the two test files grew by 13 lines combined. The four-file total increased by 176 lines. The benefit is one fewer way to grant delivery authority, with nine additional regression cases and no new operator step.

**Integration.** The Coordinator verified integration 1 with cleanup confirmed and accepted receipt 1 on the disposable board. Task 1, attempt 1 reached `done`. No Worker remained active. The Director applied the matching patch to local `main` over `1e897aa`. Both the isolated candidate and the working tree passed `pnpm check` with 432 tests and no skips. Source prefix `5ad79fbb5909`, build `9cfeb42c1370`, schema 16. The project configuration stayed byte-identical and still selects `7937c70b4f49`. The disposable integration remains unapplied there. No release was activated.

### Fixture consolidation

**16.8.3 · 23 December 2026 UTC.** The Coordinator prepared the patch without additional Workers. The Director replayed it against the integrated 16.8.2 source `5ad79fbb5909` and applied the same eight files to local `main`. The [shared fixture](../../scripts/dot-delivery-fixture.mjs) creates a fresh WAL board, clock, event list and recording senders for each case. Reopening a board pairs again and rejects the old proof. Three consecutive isolation checks passed. Keep cases in one process serial because the fixture temporarily changes `TMPDIR`.

**Scenario map.** Run each linked script with `node` after building. All 42 board cases and the separate `--watch-only` startup check remain executable. Some tests call these same functions. Removing the standalone calls would save only a few lines and break the [published comparison](../reports/stage-16-event-driven-coordinator.md#167-offline-delivery-probes).

| Probe | Cases | Reason to keep |
| --- | --- | --- |
| [Delivery](../../scripts/dot-delivery-probe.mjs) · 10 | `alone`, both report and blocker orders, interrupted blocker-first | A blocker must wake its reviewer independently. Reversing order or delaying review tests which messages the lease covers. |
| Delivery | `silent`, `rollback`, `watch` × 3, `expiry` | Measure elapsed time from actual writer exit while forwarding only WAL hints. Distinguish a missed commit signal from rollback and suspension at expiry. |
| [Deadline](../../scripts/dot-deadline-probe.mjs) · 16 | `lost`, `missing`, `throw`, `emit`, `early`, `rollback`, `replace`, `replace-lost` | Exercise missing and failed observers, writes before commit and WAL recreation. Run the same script with `--watch-only` to observe host startup separately. |
| Deadline | `duplicates`, `serial`, `near`, `progress`, `unrelated`, `held`, `late`, `straddle` | Eight concurrent hints took two passes and eight serial hints took eight. Both produced one event. Keep SQL counts and the cases that cross or could move the deadline. |
| [Team](../../scripts/dot-deadline-team.mjs) · 16 | Managed and unmanaged `accepted`, `pending`, `blocked`, both `staggered` cases | Check sibling discovery, independent deadlines and exclusion of unmanaged questions. The blocker suite covers only the managed variants and staggered pair. |
| Team | `unobserved`, `exit`, `rollback`, `straddle`, `live`, `lost-response`, `restart`, `expired` | A silent commit at 300 s stayed unseen through simulated time 899.999 s. An exit signal recovered committed work once. A crash before commit produced no mail. Reopening and expiry test authority separately. |

**Verification.** The Director's before and after runs agreed on every outcome. One real WAL wake varied from 12 to 13 ms. The four test files changed imports only. Separate processes passed [board changes](../../test/board-changes.test.mjs) 6/6, [stdio](../../test/desktop-commit.test.mjs) 22/22, [blockers](../../test/dot-blockers.test.mjs) 20/20, [installed delivery](../../test/dot-installed.test.mjs) 7/7 and [concurrency](../../test/concurrency.test.mjs) 7/7. These 62 cases overlap with the full suite.

**Historical comparison.** The [8.9 benchmark](../reports/stage-8-9-concurrency.md#phase-c-evidence) needs the original eight polling groups to reproduce its 100-Worker workload. No experiment or command was retired. All eight saved inputs matched their hashes. `node scripts/concurrency/audit.mjs` reproduced the archived verdicts, including the historical failures. This replay makes no new capacity claim.

**Cost.** The three scripts and their new shared fixture total 1,211 lines, down from 1,235. Test imports added four lines. Runtime code was unchanged in 16.8.3. The eight-file patch added 425 lines and removed 445, a net reduction of 20.

**Integration.** The isolated candidate and local `main` both passed `pnpm check` with 432 tests and no skips. The integrated source prefix is `86c2d6c9ae70`. Build `9cfeb42c1370` matches 16.8.2. All eight changed files passed lint and formatting. Existing warnings in the reminder tests and local pnpm store remain. The project configuration stayed byte-identical and the installed release verified at `7937c70b4f49`.

### Delivery comparison

**16.8.4 · 23 December 2026 UTC.** The Director compared two disposable copies of local `main` at source `86c2d6c9ae70`. SQLite and the packaged servers ran locally with synthetic data, recording queues and a loopback receiver. No live chats, providers or board were used.

| Path | Removed work | Safeguard retained |
| --- | --- | --- |
| [Grant issuance](../../src/desktop-grant.ts) | The strict permission schema already parses the entire scope. Return that validated scope without first parsing it separately. | Revalidate the grant on load and check the private file, board, pin and expiry during use. |
| [Worker reservation](../../src/desktop-delivery.ts) | A manual retry reread the same receipt to check its age. The locked lookup already returns `updated_at`. | Match the original purpose and generation. Reject a send still in progress at 59,999 ms. At 60,000 ms only the explicit retry can reserve the next generation. |
| [Reminder result](../../src/dispatcher.ts) | Replace a receipt query and one update per message with one update of the rows still leased to this send. | Acknowledgments and replacement leases win. The batch shares one result timestamp. Each message keeps its own retry delay and exhaustion state. |

**Measurement.** On an in-memory Store with a fixed clock, the Director counted prepared statements against `deliveries` after the recording sender returned. Batches of 1, 3 and 100 messages took 2, 4 and 101 statements respectively before the change, then one each. The event insert is separate in both versions. Receipt reads dropped from two to one on both rejected and eligible manual retries. Elapsed time and system capacity were outside this comparison.

**Checks.** The eight delivery suites passed 81/81 before and 82/82 after. The [new mixed-retry test](../../test/store.test.mjs) and [sharper one-minute boundary](../../test/desktop-delivery.test.mjs) also passed on the original build. A separate in-memory comparison matched rows and reminder events in all 216 combinations of three scopes, success or failure, four in-flight outcomes, three retry orders and three initial delivery states. The in-flight cases covered no change, acknowledgment, lease replacement and new mail.

The [independent senders](../../test/desktop-commit.test.mjs) shared one receipt and held a lost queue response across reconnect. [Concurrent blocker answers](../../test/dot-blockers.test.mjs) wrote one reply and queued one authorized prompt. The [interrupted reviewer](../../test/reviewer-reminders.test.mjs) retained its decision and left the second report eligible after 30 seconds. [Sender loss and retry limits](../../test/reminders.test.mjs) preserved recovery, and a conflicting decision remained rejected. The [packaged tests](../../test/dot-installed.test.mjs) kept hosted reminders separate from Desktop.

To repeat the focused checks after a build, run the following command with local loopback and file notifications available.

```sh
node --test test/desktop-commit.test.mjs test/desktop-delivery.test.mjs test/dot-blockers.test.mjs test/dot-installed.test.mjs test/reminders.test.mjs test/research-delivery.test.mjs test/reviewer-reminders.test.mjs test/store.test.mjs
```

**Retained paths.** The [historical comparison](../../scripts/concurrency/actor.mjs) still exercises direct and conditional reservations. An empty check must avoid a write lock, while a competing sender can win after a positive check. Both paths remain. The [bundle](../../scripts/bundle-views.mjs), [pinned source list](../../scripts/dot-project.mjs) and current imports still use the same files. No rename, catalog, schema or scheduling change was needed.

**Integration.** Local `main` passed `pnpm check` with 433/433 tests and no skips, source `3e667b081268`, build `6fc0d5301ef3`, schema 16. All ten packaged files matched the disposable candidate. The archived concurrency audit matched 16.8.3. All five changed files passed lint and formatting. The existing reminder test and local store warnings remain. The project configuration and installed pin `7937c70b4f49` stayed unchanged. This phase removed 12 runtime lines net and added 23 test lines net. Scripts were unchanged.

### Final verification

**16.8.5 · 23 December 2026 UTC.** The Director ran `pnpm check` on a clean local clone of `1e897aa` and on the integrated working tree using Node 26.7.0 and pnpm 11.25.0. The clone reproduced all ten files of the installed release byte for byte. Only `desktop.mjs`, `cli.mjs` and `review.mjs` differed in the candidate. Both builds use schema 16 and identical tool catalogs.

| Build | Source prefix | Full checks | Common delivery checks |
| --- | --- | ---: | ---: |
| Installed baseline `7937c70b4f49` | `9aeae0782c6c` | 423/423 | 59/59 |
| Local candidate `6fc0d5301ef3` | `3e667b081268` | 433/433 | 59/59 |

**Test reconciliation.** Neither full run skipped a test. The same 422 test names passed in both. One former test combined passive stdio with test launcher isolation. The [new stdio tests](../../test/desktop-commit.test.mjs) replace it with ten cases covering flag rejection, five permission failures, a consumed assignment slot, both directions of managed and research separation, and inbox-only review. The [mixed-retry batch](../../test/store.test.mjs) adds one more. Existing Biome warnings in the reminder tests and the local pnpm store remain.

**Packaged comparison.** The same five suites ran against each build in isolation. Only the new flag rejection case was excluded from this comparison because the baseline accepted the flag. It passed in the full candidate suite. Use the following command with the current tests and each build's own compiled modules and release files in a disposable checkout.

```sh
node --test --test-skip-pattern='^the retired --desktop-trial flag' test/desktop-commit.test.mjs test/dot-installed.test.mjs test/board-changes.test.mjs test/dot-blockers.test.mjs test/reviewer-reminders.test.mjs
```

The [Desktop test](../../test/desktop-commit.test.mjs) and [hosted test](../../test/dot-installed.test.mjs) ran real packaged processes. A recording executable stood in for the Desktop queue. An independent [signed loopback receiver](../../scripts/dot-test-host.mjs) verified the event handshake and payloads. No live chat, external provider, tunnel or production board participated.

| Check | Desktop reviewer | Hosted reviewer |
| --- | --- | --- |
| Managed assignment through decision | One assignment, one blocker reminder, one authorized reply and one completion reminder. Both Worker receipts settled. One explicit acceptance. | One assignment and one reply to the Worker. Two distinct signed events on one subscription. One acceptance and zero Desktop reminders to the reviewer. |
| Rollback and missed signal | Killing the writer inside the transaction left the task running. A report committed while the reviewer was offline spent zero tries until registration recovered one reminder. | Rollback stayed silent even after an explicit signal. A report committed while the listener was offline waited for fresh pairing and subscription. The new listener sent one event. The prior proof failed. |
| Repetition | Registering again spent no extra try. Repeating the acceptance left one decision. A conflicting decision failed. | Two further signals produced no duplicate event. A repeated answer produced no extra mail or prompt. A second decision was rejected. |

**Quiet interval.** A temporary Node preload counted SQLite calls in each reviewer and its independent Worker, including statement preparation, execution and reads. After confirming both counters saw startup, the harness waited 75.1 seconds following a claim on each build. Both Workers stayed silent. The queue and event counts stayed fixed. Scheduled activity was within 14 ms of deadlines calculated from the board. The following counts were identical on the two builds.

| Route | At 30 seconds | At 60 seconds | SQLite calls outside deadlines |
| --- | ---: | ---: | ---: |
| Desktop | 0 | 20 | 0 |
| Hosted | 36 | 36 | 0 |

The 30-second inspection belongs to the hosted listener. The 60-second check belongs to the claimed attempt. These are SQLite method calls during two short real-time comparisons. The [earlier 15-minute measurement](stage-16-event-driven-coordinator.md#167-packaged-comparison) used a different workload. The [42 standalone cases](#fixture-consolidation) and watcher startup check also produced matching outputs, including the expected missed late commit when all signals were suppressed. Recovery still depends on a later observation or reconnect after the last deadline.

**Intervention and cleanup.** The Director stopped and restarted the temporary reviewers and writers deliberately, then let each delivery path recover without a manual resend. The candidate copy initially lacked the eight saved audit inputs. Copying the unchanged files and rerunning the audit reproduced the baseline and working tree output exactly. Temporary clients, recorders, listeners, boards and build copies were removed. The project configuration remained byte-identical. No installed release, live data or provider settings changed.

## Outcome and lessons

The 500–1,000 line reduction did not materialize. Against `1e897aa`, including the two new fixtures and excluding documentation and generated files, the working tree changed as follows.

| Area | Added | Removed | Net |
| --- | ---: | ---: | ---: |
| Runtime | 40 | 70 | −30 |
| Scripts | 595 | 438 | +157 |
| Tests | 309 | 269 | +40 |
| Total | 944 | 777 | +167 |

The server lost the test-only launcher. Tests now exercise the installed grant path and check who actually sent the reminder. The probes share setup and retain their failure controls. A 100-message batch took one update to record the send result, down from 101 SQL statements against deliveries. No timing or capacity improvement was measured. The shared lease and deadline code still protects both routes.

**Recommendation before rollout.** The Director recommended including the change in the next planned release for its regression coverage and reduced work per batch. The operator workflow is unchanged. Before expanding hosted delivery, prioritize the [open expiry check](#separate-reliability-findings) for a reply delayed by the writer lock. The other three findings concern invalid workspaces, self-addressed recovery holds and Git validation under lock. All four remain separate from this simplification.

## Project rollout

**23 December 2026 UTC.** The clean code commit `a302aad` passed `pnpm check` with all 433 tests and no skips. GitHub `main` received that commit. The project switched from [Stage 16](stage-16-event-driven-coordinator.md#project-rollout) `7937c70b4f49` to `6fc0d5301ef3` with its workspace root preserved. No reminder job, sender or delivery grant was active. Automatic delivery and cloud access remain off.

**Board safety.** Both packages use schema 16. No migration ran. A private SQLite online backup, previous project configuration and release ID are beside the board. Before and after activation, all 89 records across 22 tables matched the backup. Integrity and foreign key checks passed. On disposable copies, both CLIs returned matching summaries and full views for all five reviewers, excluding export time and runtime metadata.

**Desktop.** `pnpm run verify` checked the selected package in memory, including 30 tools, both offline views, 12 dedicated Worker tools and both local seven-tool cloud catalogs. No remote catalog was tested. A fresh Desktop chat called only native `get_server_info`. Its loaded, disk and configured builds matched `6fc0d5301ef3` with `reloadRequired: false`. The existing Director connection still reported `7937c70b4f49`. Reconnect older chats and repeat the native check before use.

**Rollback.** The previous package passed verification. If a rollback is authorized, follow the [sender shutdown procedure](../operator.md#background-reminders-on-macos) and confirm schema compatibility. Select `pnpm run activate 7937c70b4f49`, run `pnpm run verify`, reconnect and check the loaded build. Preserve subsequent board changes.
