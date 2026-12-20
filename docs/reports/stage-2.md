# Stage 2 · Desktop delegation trial

**19 December 2026 · Coordinator 1.1.0 · Build `205230c93b5c`**

The [trial coordinator](codex://threads/01a29048-618d-7352-8ced-6b1d6b091fab) completed the [delegation and review workflow](../roadmap.md#completed-stages). **Release remained blocked** because explicit approval for the trial board was deliberately withheld.

## Results

| Task                          | Attempt | Worker report                                                                                    | Coordinator decision            | Delivery                             |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------------ | ------------------------------- | ------------------------------------ |
| #3 Test the built greeting    | #3      | [Greeting](codex://threads/01a2904a-4d0d-7823-8692-ba9c05611e89) reported one passing test       | Accepted, `done`                | Message #4 acknowledged on first try |
| #4 Check trial board approval | #4      | [Approval](codex://threads/01a2904a-5239-7ef0-9ab4-a642f5d3adf7) identified the missing decision | Blocker acknowledged, `blocked` | Message #3 acknowledged on first try |

The greeting worker and coordinator each ran `node --test test/greeting.test.mjs` against the built project. Both runs exited 0 with one pass, zero failures and zero skips. The [test](https://github.com/larshelg/orchestrator/blob/2291d940d81fc29f73b0690ea6568eb6ebff6e32/test/greeting.test.mjs) checks the exact “Hello world” response and the bundled offline view over stdio. The approval attempt remains open. The coordinator reported zero unread messages.

## What happened

The fresh coordinator verified its thread identity, an empty board and inbox, both role skills and matching loaded, on-disk and configured builds. The user authorized two local worker chats, their read-only assignment prompts and one dispatcher reminder in the coordinator chat. The coordinator created both tasks, launched both workers and sent each its own assignment.

| Time (UTC) | Observation                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 21:52:03   | Both assignments were recorded.                                                                                                            |
| 21:52:18   | The coordinator finished its turn with the board closed.                                                                                   |
| 21:52:36   | Each worker claimed its assigned attempt.                                                                                                  |
| 21:52:40   | The approval worker reported the blocker.                                                                                                  |
| 21:52:45   | The greeting worker submitted evidence for review.                                                                                         |
| 21:53:03   | With both deliveries pending and the coordinator idle, the observer ran the dispatcher once. It queued one reminder covering two messages. |
| 21:53:05   | A new coordinator turn began. It read the inbox and independently reran the test.                                                          |
| 21:53:18   | The coordinator accepted the greeting and acknowledged the blocker.                                                                        |
| 21:53:51   | The coordinator finished its release-readiness report.                                                                                     |

The observer compared the final SQLite tasks, attempts and delivery records with the coordinator's report. The original pilot's workers, tasks, attempts, deliveries and events matched the pre-trial snapshot.

## What this trial establishes

- The two skills supported the handoff. No developer relayed assignments or worker reports, or made a review decision. The coordinator needed the user's direct permission in its own chat before delegation.
- The observer started one dispatcher pass. Startup after a restart and unattended recovery remain Stage 6 work.
- The coordinator called `show_board` twice. Both calls succeeded, but the Desktop inspection tool listed no expanded MCP App tab. Visual placement was unverified in this trial. The [Stage 3A trial](stage-3a.md) later confirmed the native panel on a different board.
