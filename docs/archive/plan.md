# Original Coordinator implementation plan

> **Archived design.** This document preserves the earlier proposal. Use the [current architecture](../architectur.md) for implemented behavior and the [roadmap](../improvements.md) for planned work.

**Decision** — Use ordinary Codex Desktop sessions for the coordinator and workers. Keep task state and messages in one local SQLite database. Give every session access through the existing Skybridge MCP server and show the same state on an inline supervision board.

**First milestone** — A coordinator assigns a coding task, ends its turn, and later receives the worker’s result without the user relaying a message. The board shows when the worker finished and when the coordinator reviewed the result.

The [app specification](../../SPEC.md) proves local stdio and inline rendering. We have also tested creating a separate desktop session and waiting for its reply. The [local pilot](../reports/pilot.md) verified delivery to both idle and busy chats.

## Architecture

```text
                   User
                     |
          Coordinator desktop session
             |                  |
      Desktop tools       Skybridge board
             |                  |
       Worker sessions          |
             |                  |
             +--- MCP tools ----+
                     |
              Shared SQLite
                     |
             Pending deliveries
                     |
             Local dispatcher
                     |
               codex queue
                     |
          Coordinator desktop session
```

- **Coordinator** uses the desktop’s `create_thread`, `list_threads`, `read_thread` and `send_message_to_thread` within the user’s authorization. It can use `wait_threads` during a live turn. It reviews results, resolves blockers and decides what happens next.
- **Workers** are independent, inspectable chats. Each claims an assignment, reports progress and submits a result with evidence such as changed files, test results and unresolved issues.
- **MCP server** owns validation, task transitions and inbox operations. Codex can start multiple stdio processes. They all resolve the same absolute database path outside the checkout, independent of their working directory.
- **Board** is a Skybridge React view served with bundled JavaScript and CSS. It reads snapshots through MCP and supports manual refresh. Closing it has no effect on delivery.
- **Dispatcher** is a small local process that reads pending deliveries and runs the Codex CLI. It can continue while chats are idle and the board is closed. Start it manually for the pilot. Decide on automatic startup after testing recovery.

The first version requires no separate Codex App Server integration, terminal multiplexer, cloud service or public tunnel.

## Desktop releases

Desktop owns the stdio process. The [release workflow](../../README.md#install-and-reload) selects a tested server, CLI, view bundles and tool list through the trusted project’s `.codex/config.toml`. The database key stays tied to the checkout across releases. Configuration changes and live tool discovery are separate steps. Verify the target chat with `get_server_info` after activation or rollback. Keep App Server access optional and outside the worker delivery path.

## Shared state

Scope records to a project and coordinator. Use stable IDs throughout. Enable foreign keys, WAL mode and a busy timeout on each SQLite connection. Keep write transactions short.

| Table        | Purpose and key fields                                                                   |
| ------------ | ---------------------------------------------------------------------------------------- |
| `sessions`   | Project, host ID, desktop thread UUID, role, coordinator ID, last observed activity      |
| `tasks`      | Task ID, objective, acceptance criteria, coordinator, current attempt, state             |
| `attempts`   | Attempt ID, task, assigned worker, start and end times, outcome, evidence                |
| `messages`   | Message ID, sender, recipient, attempt, kind, payload, creation and acknowledgment times |
| `deliveries` | Message ID, state, lease expiry, next attempt, retry count, last error                   |
| `events`     | Append-only history of assignments, transitions, notifications and review decisions      |

Keep task state separate from session activity and delivery state. An idle worker can still have unfinished work. A successful worker report can still await review.

```text
Task        queued → assigned → running → review → done
                                  ↕          |
                               blocked       └→ queued (new attempt)

Delivery    pending → leased → awaiting_ack → acknowledged
                         |           |
                         └── retry ──┴→ needs_attention (after retry limit)
```

Also support failed and cancelled attempts. Preserve earlier attempts when reassigning a task. Reject late updates against a superseded attempt.

## MCP tools

| Caller              | Proposed tools                                    | Responsibility                                                                     |
| ------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Coordinator         | `register_session`, `create_task`, `assign_task`  | Record the coordinator and bind work to the worker thread returned by Desktop      |
| Worker              | `claim_task`, `update_progress`, `report_blocker` | Claim the current attempt atomically and report progress or requests for help      |
| Worker              | `complete_task`, `fail_task`                      | Submit the outcome, summary and evidence for one attempt                           |
| Both                | `send_message`, `get_inbox`, `ack_message`        | Exchange durable messages and explicitly acknowledge receipt                       |
| Coordinator         | `review_result`                                   | Accept, request changes or escalate a result and acknowledge it in one transaction |
| User or coordinator | `show_board`                                      | Inspect tasks, workers, blockers, evidence and delivery status                     |

Resolve caller identity from trusted session context where available. Verify how Codex exposes thread identity to stdio tools in the pilot. If identity is unavailable, use an explicit pairing step. A worker must never choose its own coordinator destination or claim another worker’s attempt.

## Completion delivery

**SQLite records the result before any notification is sent.** The wake-up is a reminder to read the inbox. It can be lost, delayed or repeated without losing the result.

1. **Commit the report.** In one transaction, validate the worker and current attempt, store its outcome, move successful work to review, append an event, create the coordinator’s inbox message and insert a pending delivery. Return the message ID. Enforce one terminal report per attempt. An identical retry returns the original ID and a conflicting retry is rejected.
2. **Claim the delivery.** The dispatcher leases pending rows in a short transaction. Group simultaneous reports by coordinator and send one wake-up for the batch. Release the database lock before invoking the CLI.
3. **Wake the coordinator.** Use the enrolled coordinator’s UUID and fixed text. Queue only for workflows the user has authorized. Pass arguments directly to the CLI. Worker output stays in SQLite because queued text appears as user input.

   ```sh
   codex queue --thread "$COORDINATOR_THREAD_ID" --message "Check your Coordinator inbox."
   ```

4. **Wait for acknowledgment.** Record the CLI outcome and move successfully queued deliveries to `awaiting_ack`. A zero exit code proves neither that a turn started nor that the coordinator read the report. A fast acknowledgment must take precedence over a late dispatcher update.
5. **Review and acknowledge.** On wake or session startup, the coordinator calls `get_inbox`. Reading leaves messages pending. For a result, `review_result` records the decision and acknowledges the message atomically. For other messages, use `ack_message`. Replaying a message ID must return the existing decision without scheduling duplicate work.
6. **Recover.** Reclaim expired leases after a crash. Retry failed sends and overdue acknowledgments with bounded backoff. Coalesce outstanding reminders, defer retries while the coordinator is known to be busy, and surface exhausted deliveries as `needs_attention`. Keep them readable until acknowledged.

### Failure handling

| Situation                                    | Expected behavior                                                                                                                                     |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Worker stops without reporting               | A scoped Codex `Stop` hook records the turn ending. Flag the attempt for inspection if no report arrives. A turn ending alone never completes a task. |
| Worker crashes or disappears                 | Show stale progress. The coordinator checks the thread before reassigning.                                                                            |
| Coordinator is busy                          | Keep the result pending. On its next turn, drain all unacknowledged messages.                                                                         |
| Coordinator is unloaded or Desktop is closed | Retain the inbox. Test `--resume` separately where a daemon is available. Recover on the next coordinator startup.                                    |
| Dispatcher crashes after queueing            | The lease expires. A duplicate reminder is harmless because review is keyed by message ID.                                                            |
| Coordinator stops during review              | The report stays pending until the decision commits. Reconcile any external side effects before retrying them.                                        |
| A hook fires for the coordinator itself      | Ignore it. Only enrolled worker attempts produce completion reminders.                                                                                |

## Delivery milestones

1. **Prove the wake-up path.** Use two authorized test threads. End the coordinator turn, then queue a fixed notice from outside the chat. Verify that the target starts a new turn without human input. Repeat while busy and after a restart. Record thread IDs, timing and actual responses. If waking fails, keep manual inbox recovery and `wait_threads` available.
2. **Build the shared inbox.** Implement migrations, session pairing, assignment, claiming and completion transactions. Test with two stdio processes sharing one database, including concurrent claims and duplicate reports.
3. **Close the loop.** Add the dispatcher, acknowledgment, retries and scoped hook fallback. Simulate a crash between each delivery step. Verify that no result disappears and no task is reviewed twice.
4. **Build the board.** Show task, worker, last update, blocker, result and review status. Make failed delivery visible and allow an authorized retry. Verify the view in Codex with local network access blocked.
5. **Run a coding trial.** Assign two independent tasks, including one that becomes blocked. Close the board and let the coordinator go idle. Confirm it receives both reports, handles the blocker and records the review decisions. Reopen the board and verify the full history.

## Design references

- [Skald’s desktop tests](https://skald.so/dev/agent-delivery) motivate testing `codex queue` with loaded idle and busy sessions. [Codex CLI documentation](https://learn.chatgpt.com/docs/developer-commands#codex-queue) describes the limits of `--resume`.
- [OpenClaw completion delivery](https://docs.openclaw.ai/tools/subagents/announce) informs the separation between a finished run and a consumed report.
- [Gas Town mail and nudges](https://github.com/gastownhall/gastown/blob/main/docs/design/mail-protocol.md#communication-hygiene-mail-vs-nudge) informs the distinction between durable messages and temporary reminders.
- [Codex hooks](https://learn.chatgpt.com/docs/hooks#stop) describe the turn-level signals available for recovery.
