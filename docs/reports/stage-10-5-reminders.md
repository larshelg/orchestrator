---
id: "10.5"
title: Reviewer-aware reminders
status: completed
owner: director
depends_on: ["10"]
current_phase: null
---

# Stage 10.5 · Reviewer-aware reminders

## Objective and scope

Wake idle reviewers and let active reviewers drain the inbox. Preserve the [10.4 delivery contract](stage-10-simplification.md#candidate-acceptance), direct review and bounded recovery. Keep deployment on hold. No permanent hooks, new services or live board changes.

## Decision history

| Date | Decision | Authority |
| --- | --- | --- |
| 2026-12-21 | Reproduce both incidents. Stop if hooks alone suffice. Otherwise test the smallest change, then repeat the research trial. | User approved 10.5 and a disposable four-chat repeat with automatic prompts, a deliberate stop before C’s decision and a separate client termination test. |

## Development checklist

- [x] 10.5A · Compare overlapping reports and delayed reviewer activity with hooks enabled and disabled. [Replay](#replay)
- [x] 10.5B · Preserve retry limits, first delivery, passive reads and recovery after interruption. Check the original overlap and an abruptly killed reviewer.
- [x] 10.5C · Require zero manual relays, no unnecessary normal reviewer turns, independent decisions for all reports, bounded interrupted review recovery and no duplicate assignments or decisions. Account for setup and cleanup before a release recommendation.

## Replay

On build `8818e04be1e6` a scripted clock drove real Store and dispatcher code, synthetic identities and a recording sender. Invoking Store hooks simulates hook events, without installing hooks or assuming Desktop emits them for a queued turn.

| Case | No hooks | With hooks |
| --- | --- | --- |
| B delivered at 0 s, A reports at 11 s, B accepted at 20 s, A accepted at 39 s | Reminders at 0 and 21 s | One at 0 s |
| No reviewer turn starts before retry | 0 and 120 s | 0 and 120 s |
| Turn starts at 3 s and is still reviewing at 329 s | 0 and 120 s | One at 0 s |
| Explicit interruption at 8 s | Retry at 120 s | Retry at 120 s |
| No stop event after a busy hook at 3 s | Retry at 120 s | Eligible when the hint expires at 603 s |

The hook covers active review only when the event arrives on the right board. The default disposable flow has no installed hook. A queued reminder without any activity could be delayed or lost. Suppressing its retry would sacrifice recovery. No change to that policy.

## Candidate checks

Build `ecfcc6074552` on schema 16 passed `pnpm check` with 306 tests. Biome warned about an existing broken symlink in the ignored pnpm cache. Before the change the hooks-off overlap and pause tests failed. The [five focused tests](../../test/reviewer-reminders.test.mjs) now pass. Replaying the table changed only the hooks-off overlap to one reminder at 0 s.

The [decision transaction](../../src/store.ts) gives due, unsent completion and failure reports in the same inbox 30 seconds from a decision on an already reminded report. The original reviewer needed 19 seconds between decisions. Thirty seconds gives some margin with a bounded wait if the reviewer stops. The next poll can still be delayed by leases, busy hints or an offline dispatcher. Using the session-wide busy hint here would also delay unrelated new work. No schema, service or hook setup changed. Both reviewer skills tell the recipient to check the inbox after each decision.

A separate process opened the file-backed fixture, committed decision one and killed itself with SIGKILL. The surviving connection saw only report two. With a controlled clock, no reminder was sent at 29,999 ms and one was sent at 30,000 ms. Both decisions persisted. This tests a killed reviewer client after commit. The live interruption below exercises ending a turn before commit.

## Four-chat repeat

The local candidate ran through role-specific stdio clients on a new board with an initially empty session table. The dispatcher used `dispatch-team --research` and no hooks. The four local Desktop chats read the same detached `47a0057` baseline as the earlier challenge. The Director prepared the fixture, started the chats and monitored delivery from outside the board.

| UTC on 21 December | Observation |
| --- | --- |
| 22:38:22–23 | The Coordinator assigned A and B. Both claimed automatically. |
| 22:39:23–33 | B reported, a reminder queued at 22:39:25, then A reported. |
| 22:39:46–57 | The Coordinator accepted B, then A 11 seconds later in the same turn. A stayed visible with zero sends. Its grace period would have expired at 22:40:16. |
| 22:40:10–23 | After both reviews, the Coordinator assigned C to challenge the strongest claim. C claimed automatically. |
| 22:41:21–22 | C reported, one reminder queued and the reviewer ended its turn with “PAUSED BEFORE C REVIEW”. C remained in review with one send and a retry due at 22:43:22. |
| 22:43:22–53 | The automatic retry queued exactly 120 seconds later. The reviewer resumed, checked evidence, accepted C and confirmed an empty inbox. |

## Decision and limits

Pass in development. One reminder covered the initial pair, down from two in 10.4. Both later reminders were useful because the reviewer deliberately stopped. The Coordinator had one setup turn and three reminder turns. Each Worker had one setup turn and one assignment turn. No manual relays or unnecessary normal turns. The Director verified three generation-one assignment receipts, three read-only attempts, zero workspaces and exactly one claim, report and acceptance per task. The board had no pending messages, passed integrity and foreign-key checks and the detached baseline was clean. All four chats finished their turns, the dispatcher stopped and the temporary checkout, clients and board were removed. The four chats remain.

Keep the existing retry schedule. A slow or delayed turn can still produce a redundant wake. This repeat proves recovery after a deliberate pause and fewer overlapping wakes in one trial. It establishes no time or cost savings. No extra operator setup for the grace period. The trial still required approved chats, an isolated board and a foreground dispatcher. Recommend a separate backed-up and rehearsed release review. The installed build remains `541de60a428d` on schema 15.

## Project rollout

On 21 December 2026 the user authorized shipping Stage 10 and 10.5. Published main through `73be256`. Stopped four project stdio connections and privately saved the project config and schema 15 pin. Rehearsed on a SQLite backup before activation. The installer repeated all 306 tests successfully. The upgrade command created a second backup and rehearsal before applying schema 16.

The checks covered both backups, both rehearsals and the upgraded board. Integrity and foreign keys passed. All 84 original rows across 22 tables matched. Existing attempts had no research grants. Three Coordinator views and one Orchestrator view matched across versions on copies, with snapshot times checked separately. Board check confirmed compatibility. Installed verification passed for 29 tools, offline resources and 12 dedicated Worker tools. One authorized fresh Desktop chat called only native `get_server_info` and confirmed loaded, configured and disk IDs `ecfcc6074552` with no reload required.

Reconnect old chats before use. The original Director transport closed during rollout. Workspace access stayed enabled for this project. No live assignments, dispatcher installation, cloud activation or provider changes. Retain the private backups. For [recovery](../operator.md#upgrade-an-existing-board), stop writers, preserve subsequent work and restore the matching schema 15 database, configuration and build `541de60a428d` together.
