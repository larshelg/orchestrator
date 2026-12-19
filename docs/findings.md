# Desktop connections and pairing

Use this guide when a chat sees an older build, loses its connection or needs access to an existing board. For the design behind reviewer identity, see [ownership and review](architectur.md#ownership-and-review).

## Pinned releases and Desktop reloads

**Activating a release selects the build for new connections. An open chat can keep running the previous build.** Follow the [upgrade and rollback procedure](../README.md#install-and-reload), then call `get_server_info` in the chat that will supervise workers.

Desktop manages the local stdio process. The project's `.codex/config.toml` selects a tested installation and lists the allowed tools. Each directory under `.coordinator/releases/<build-id>/` contains the server and CLI with their runtime dependencies bundled, both offline views and the tool allowlist. Rebuilding the working copy leaves the pinned files alone.

### What we observed

In the original reload test, all 14 tests passed for build `731525543574`. A fresh connection verified all 18 MCP tools and both offline views. The supervising chat still reported the previous build until we restarted Desktop.

| Check                   | Before restart | After restart  |
| ----------------------- | -------------- | -------------- |
| Project pin             | `731525543574` | `731525543574` |
| Chat's `loadedBuild`    | `f5486ef02d6b` | `731525543574` |
| Chat's `reloadRequired` | `true`         | `false`        |

After the restart, `loadedBuild`, `diskBuild` and `configuredBuild` matched. The [pairing check](#accessing-an-existing-board-from-another-chat) then confirmed that the original workers, tasks and acknowledgments were still available.

### What survives rollback

SQLite lives outside the release directories. Its default path uses the project root, so switching releases keeps the same board. The [installation test](../test/installation.test.mjs) verified task persistence across an upgrade and checked that switching back marked the newer connection as stale. We tested rollback in an isolated project. Rolling back code leaves the SQLite schema in place, so the selected build must support that schema.

## Accessing an existing board from another chat

**A second chat can pair with an existing coordinator and supervise its board. Completion reminders still go to the original Desktop thread.**

After restarting Desktop, the supervising chat's first `get_board` call returned `Call register_session first.`

We paired that connection with the coordinator from the [desktop pilot](reports/pilot.md). The native `show_board` tool returned both original workers and tasks. Both deliveries were acknowledged, and the inbox had no unread messages.

| Worker   | Task                  | State after pairing |
| -------- | --------------------- | ------------------- |
| Greeting | Check the greeting    | Done                |
| Approval | Verify board approval | Blocked             |

### How to repeat the check

1. Check the target build and schema compatibility before using the CLI. From the project root, verify the intended Coordinator UUID and board. The example targets the original pilot. Substitute the requested board's UUID for any other board. Omitting the UUID defaults to the current shell's `CODEX_THREAD_ID`.

   ```sh
   COORDINATOR_ID=01a29008-4cd6-7763-bad0-e910e7ce8808
   node scripts/local.mjs status "$COORDINATOR_ID"
   ```

2. Issue a one-time code for that coordinator. Keep the returned `pairingCode` out of chat transcripts and shared logs.

   ```sh
   node scripts/local.mjs pair "$COORDINATOR_ID"
   ```

3. In the second chat, pass the code directly to the native MCP tool `register_session({ pairingCode })`. Verify that `session.id` matches the original UUID and `session.role` is `coordinator`.
4. Call `show_board({})` on the same connection. Compare the workers and tasks with the saved board. Use `get_inbox({})` to check pending reports. Reading either leaves acknowledgments unchanged.

### What pairing changes

The [store](../src/store.ts) saves a hash of the code in SQLite. Issuing another code invalidates the previous unused code. Successful registration consumes the code. The [MCP server](../src/server.ts) keeps the paired identity in memory for that connection, so reconnecting may require a fresh code.

This worked because the connection had no conflicting thread identity. If the host supplies a different thread UUID or the connection is already paired with another identity, registration rejects the code. Pairing grants coordinator permissions, including review and acknowledgment. It does not revoke access from existing connections.

### What a full handover would require

The [dispatcher](../src/dispatcher.ts) uses the same UUID to select the coordinator's inbox and to address `codex queue --thread`. Pairing another chat leaves that destination unchanged. Starting the dispatcher with the second chat's UUID would select a different inbox.

A future handover could keep the board owner stable and store a separate Desktop thread UUID for reminders. To verify it, submit a worker report after the handover, confirm that only the newly designated chat wakes up, and check that its acknowledgment closes the original delivery. The pairing test did not exercise that routing change.
