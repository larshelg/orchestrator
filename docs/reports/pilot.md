# Original Desktop pilot

This trial used a manual relay. The [Stage 2 trial](stage-2.md) subsequently tested direct delegation by the Coordinator.

Three isolated Codex Desktop threads in this project tested the delivery path. The coordinator created and assigned the tasks. The supervising chat used the desktop tools to open the workers and relay the assignments.

| Task                  | Worker report                 | Coordinator decision     | Final state |
| --------------------- | ----------------------------- | ------------------------ | ----------- |
| Check the greeting    | One passing test              | Accepted                 | Done        |
| Verify board approval | Required approval was missing | Acknowledged the blocker | Blocked     |

Both reports were pending while the coordinator was idle. One dispatcher pass ran `codex queue` once with the fixed reminder. A new turn handled both inbox items. Each delivery had one attempt and an acknowledgment. The board retained the blocked task with no unread mail.

The first desktop connection exposed only the previous greeting tool. During that stage the test chats used the local stdio MCP client in `scripts/call.mjs`. Once the desktop exposed the new tools, the coordinator paired using a single-use code and called `show_board` natively. It returned two workers and two tasks.

The browser check used the actual saved results and bundled board in an offline frame. It exercised refresh, the blocked filter and task details at 320 pixels wide. Separately, automated tests cover failures, recovery, busy hints, concurrency and replay. The live pilot used a manually started dispatcher pass. It did not test an OS restart, unattended background startup or automatic recovery of a closed desktop app.

## Busy session and reload checks

A separate reminder queued during a 12-second worker simulation started a new coordinator turn after the busy turn ended. The inbox still contained zero unread reports.

After adding `get_server_info`, a fresh stdio connection reported matching loaded and on-disk builds. The already open pilot chat still lacked the new tool after `npm run connect`. Reconnect the server in the desktop app after backend changes and verify from the target chat. A process with the earlier tool list can still serve a newer board file.
