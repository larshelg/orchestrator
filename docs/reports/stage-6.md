# Stage 6 · Reminder delivery across restarts

**20 December 2026 · Coordinator 1.4.0 · Pinned build `ebde56282630` · SQLite schema 7**

The [Stage 2 replay](stage-2.md) passed after a dispatcher restart. One queued reminder woke the original Coordinator for two reports. The greeting passed independent review. Release approval was deliberately withheld and the approval task remained blocked. The trial ended with zero unread messages.

## Live Desktop replay

Four local Desktop chats used the same explicit temporary `COORDINATOR_DB`. The Director created the chats and relayed assignments with the user's permission. The Coordinator created and assigned both tasks. The Workers claimed and reported through the pinned stdio client. The Director never relayed report contents or decided a review.

1. The Director started the session job (retired in [Stage 16.7](stage-16-event-driven-coordinator.md#167-packaged-comparison)) with an empty inbox and sent SIGTERM to that job. macOS relaunched the dispatcher with a different PID. The Director then unloaded it to accumulate both reports.
2. The two Workers reported while the dispatcher was offline. A separate viewer chat paired through a fresh stdio connection, ran `show_board` and read both messages. The one-time code was consumed. Tasks, attempts, events and deliveries matched the snapshot before viewing. The recipient remained the original Coordinator.
3. After confirming the Coordinator was idle and both deliveries were pending, the Director started the job again. The pinned CLI queued one fixed reminder. Both deliveries entered `awaiting_ack` with one try each. The Director unloaded the job after the queue receipt.
4. The original Coordinator began a new turn, checked its inbox, reran [the greeting test](https://github.com/larshelg/orchestrator/blob/2291d940d81fc29f73b0690ea6568eb6ebff6e32/test/greeting.test.mjs), accepted the successful report and acknowledged the blocker. Both deliveries closed. The second attempt stayed open. SQLite integrity and foreign key checks passed.

| UTC | Observation |
| --- | --- |
| 10:34:39 | Both tasks assigned |
| 10:36:19 | Approval blocker received |
| 10:36:26 | Greeting evidence received |
| 10:36:40–10:36:54 | Viewer checked the original board while both reports were pending |
| 10:37:01 | Dispatcher recorded one queued reminder covering both messages |
| 10:37:08 | Original Coordinator began the reminder turn |
| 10:37:25–10:37:26 | One acceptance and one blocker acknowledgment committed |

The first shutdown check caught a timing issue. macOS returned from `bootout` while the job still appeared as terminating. The controller now waits up to five seconds for removal and reports a timeout if the job remains. The second shutdown and a separate status check both confirmed `loaded: false`.

## Automated failure cases

The [dispatcher tests](../../test/reminders.test.mjs) use disposable databases, a simulated macOS job manager and independent processes. The [stdio tests](../../test/stdio.test.mjs) reopen the reviewer through a new MCP connection.

| Case | Verified behavior |
| --- | --- |
| Process exits during a lease | A child process recorded a simulated send and exited before committing its result. A replacement sent nothing at 29,999 ms and retried at 30,000 ms on the test clock. |
| Duplicate reminder or response | Two identical decisions returned the same receipt and produced one acceptance. A conflicting decision failed. |
| Queue command unavailable | Three fresh CLI processes with an inaccessible Codex executable exhausted delivery. Status showed the failed message and error. Only the recipient could reset the retry budget. |
| Queue succeeds but Desktop never responds | Simulated queue successes without a consumer triggered bounded retries. The report remained readable in `needs_attention`. A fresh reviewer could accept directly without another send. |
| Competing views | A paired viewer preserved every delivery during retries. Two stdio connections raced the same acceptance and recorded one decision. |
| Job scope | Different reviewers and databases had distinct targets. Repeated startup was idempotent. Startup refused Workers, unknown IDs, missing boards, schema mismatches and modified release files. Shutdown still worked with the database removed. |

## Verification and limits

`pnpm check` passed lint, formatting, TypeScript, the build and 73 tests. Both reviewer skills passed validation. The controller runs outside the pinned MCP bundle. A fresh `pnpm run verify` checked 30 tools and both offline views. Native `get_server_info` in the Director chat confirmed all three build IDs matched `ebde56282630` with no reload required.

The final status check showed the trial job unloaded and no outstanding deliveries. The Director removed the temporary database and viewer helper. The four trial chats remain in Desktop. No live board migration, release activation, login item or production reminder was needed.

The live restart involved the dispatcher. Desktop stayed open. The unavailable consumer, duplicate delivery, lease interruption and reviewer reconnection were tested separately. No full Desktop shutdown, Mac logout or reboot was performed. The viewer exercised the stdio board tool without testing panel placement. The Director relayed initial assignments to respect Desktop chat permissions. The reminder and review ran without further relay.

After signing out or rebooting, start a new session job if authorized. If Desktop was closed or the chat unloaded, reopen the original reviewer and check its inbox. A queued reminder cannot guarantee a turn. See [delivery and recovery](../../README.md#delivery).

## Completed checklist

- [x] Define opt-in startup, status and shutdown for dispatchers serving authorized Coordinator and Orchestrator inboxes. Keep manual operation available.
- [x] Test restart during a delivery lease, duplicate reminders, an unavailable Desktop app, exhausted retries and recovery on reopening the coordinator chat.
- [x] Repeat the [Stage 2 trial](stage-2.md) after a restart. Verify that a second chat viewing the board leaves [reminder routing](../findings.md#accessing-an-existing-board-from-another-chat) unchanged.
