# Board operations and verification

[Setup and verified workflow](../README.md)

## Release management

For a development worktree, run `pnpm install --frozen-lockfile` in its root, then `pnpm check`. Each checkout gets its own `node_modules` and build output. Once the shared pnpm store contains the required packages, you can add `--offline` to the install command. Keep `pnpm run connect` in the checkout that manages Desktop. Other checkout paths can select a different board by default.

Desktop launches Coordinator over local stdio. The project [Codex config](https://developers.openai.com/codex/config-basic/) takes precedence over user defaults in trusted projects. The installer leaves the global registration alone. A legacy global registration pointing at `dist` still follows development builds outside this project. No HTTP server or tunnel is needed.

| Command                      | Effect                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                  | Builds the working copy and runs integration tests. Leaves the project pin unchanged.                                                                                                                   |
| `pnpm check`                 | Checks lint, formatting and types, then builds and runs the tests. Leaves source files and the project pin unchanged.                                                                                            |
| `pnpm run connect`           | Runs `pnpm check` and stages an installation. Verifies the tool catalog and offline resources, updates the managed block in `.codex/config.toml` atomically and checks Codex's effective configuration.           |
| `pnpm run verify`            | Checks the selected files and Codex config, then probes the selected release over a fresh connection with an in-memory database.                                                                        |
| `pnpm run activate BUILD_ID` | Checks and selects an existing installation without rebuilding. This also supports rollback.                                                                                                            |

Each release in `.coordinator/releases/<build-id>/` includes the bundled server and CLI, the offline views for that build and the reviewed [tool allowlist](../scripts/tools.json). Releases from schema 10 onward also include the foreground runner and scoped Worker server in `acp.mjs`. The [6E release](cloud-workers.md#installed-cloud-worker-gateway) adds a separate cloud adapter and a manifest for each authentication mode. Update the corresponding allowlist when adding or removing tools. The installer refuses to overwrite a manually customized Coordinator block. The generated config and installations use local paths and are ignored by Git. Keep previous releases while chats may still use them. Rolling back code leaves the database intact and requires a compatible schema.

**Check the target chat after activation.** Call its native `get_server_info`. The `loadedBuild`, `diskBuild` and `configuredBuild` should all match the project pin, with `reloadRequired` false. If the tool or pin is missing, the builds differ, or the catalog is stale, reconnect Coordinator in Desktop or restart Desktop when other work is safe. Check again and pair if prompted. Restart a running dispatcher separately. A fresh CLI probe cannot verify an existing chat's connection.

See [the Desktop reload findings](findings.md#pinned-releases-and-desktop-reloads) for the build IDs before and after restart, the rollback test and the board data that persisted.

The [App Server API](https://developers.openai.com/codex/app-server/) documents `config/mcpServer/reload` and thread-scoped `mcpServerStatus/list`. The local Desktop processes used stdio during the pilot and the CLI's default control socket was absent. The installer does not start a separate App Server or interrupt running chats.

### Check a build

Run `pnpm run releases` for a read-only inventory of the candidate and all project installations. It does not open SQLite. Check the selected `pin`, the computed digest match (`verified`) and the schema before deciding what to load. `obsolete: true` means an older schema than the verified candidate, even if the older build is still selected. A missing header leaves compatibility unknown. Keep older releases for running chats and recovery.

The local records in `.coordinator/builds/` show product version, source fingerprint, Git revision and dirty state for build and test inputs, schema and timestamp. `checked: true` records a successful `pnpm check` for those inputs. A build-only record does not establish test success. A missing record means unknown history. Compare the fingerprint as well as the commit when reviewing uncommitted work. The inventory neither activates nor deletes a build.

### Resolve an operator failure

Read the returned `action` alongside the code. Recheck state before repeating any operation that could have succeeded.

| Code | First check |
| --- | --- |
| `STALE_BUILD` or `SCHEMA_MISMATCH` | Compare the pin, native build and board compatibility before reconnecting. |
| `RUNNER_MISSING` | Check the reviewer, project, harness and running foreground process. |
| `EXECUTABLE_MISSING` or `UNSUPPORTED_VERSION` | Verify the selected CLI path, version and required flags. Keep the chosen provider. |
| `PERMISSION_REQUIRED` | Check operator approval, access, grant scope and remaining budget. |
| `UNSUPPORTED_REPOSITORY` | Resolve the individual [preflight issues](#repository-preflight) and repeat the read-only check. |
| `TIMEOUT`, `DELIVERY_FAILED` or `VERIFICATION_FAILED` | Inspect the receipt, attempt and cleanup status before any retry. |

### Upgrade an existing board

The installed release uses schema 16. The new server initializes an empty database and refuses to migrate an existing board on startup. Selecting a build and upgrading data are separate operations. Use the project command below before invoking any older CLI, which may still migrate data on open.

1. From the checkout that owns the intended board, run `pnpm run board check`. The command reads SQLite metadata and the verified pinned CLI header. It needs no chat ID and creates no board. Confirm the reported absolute path, any `COORDINATOR_DB` override, the source schema and the pin. A missing file has a null schema. A mismatch or unknown release requires investigation before ordinary use.
2. For an authorized upgrade, stop dispatchers, runners, gateways and other writers, including old Desktop connections. Save the project config and build ID. Run `pnpm check` and record the candidate ID from `dist/build-id.txt`. Keep enough private disk space for multiple complete copies.
3. Set `FROM` to the observed source version and `BUILD` to the reviewed 12-character target ID. Run `pnpm run board rehearse "$FROM" "$BUILD"`. It can use a verified candidate in `dist` before activation. Keep the returned backup and rehearsal paths private. Compare the records, roles, pending inboxes, receipts and reviewer views on copies using their matching builds.
4. After review and approval, select the same target with `pnpm run connect` or `pnpm run activate "$BUILD"` for an existing installation. Confirm the selected ID. If rebuilding changed it, repeat the rehearsal for that ID. Keep writers stopped.
5. Run `pnpm run board upgrade "$FROM" "$BUILD"`. This requires the matching pin, makes a fresh SQLite backup including committed WAL frames, migrates a separate copy, then upgrades the source in one transaction. A changed source or pin aborts the operation. Each run creates a private `board-upgrade-*` directory beside the board. Keep the backup secure through recovery checks.
6. Run `pnpm run board check` again and require `compatible: true`. Run `pnpm run verify`, reconnect the supervising chat and verify its native build and visible state before restarting writers. After an interruption, inspect the schema first. A committed upgrade can outlive a lost response. Preserve backups and resolve any conflicting writes before retrying.

**Recovery** — After the [schema 16 upgrade](reports/stage-10-5-reminders.md#project-rollout), the previous schema 15 release cannot reopen the migrated board. Changing the pin alone cannot reverse a schema change. Stop writers, back up the current board and reconcile later writes before restoring a matching database and release together. Keep newer WAL and shared memory files separate from the restored database. See [rollback constraints](findings.md#what-survives-rollback) and the [same-schema 6E recovery procedure](reports/stage-6e-cloud-workers.md#rollout-rehearsal-and-recovery).

### Check the Restricted pilot

After `pnpm check`, run `node --test test/restricted-worker.test.mjs` to repeat the [Restricted connection checks](reports/stage-8-system-review.md#restricted-pilot-results). They use in-memory boards, a temporary worktree and a scripted Worker process. No account, provider or Desktop registration is needed. This limits MCP operations under a shared OS account. Isolated execution remains unavailable.

## Run one project

1. In the coordinator chat, call `register_session`. If the desktop host does not supply thread identity, run `pnpm run pair` **inside that thread's Codex shell** and pass its one-time `pairingCode` to the native tool. An operator can also run `pnpm run pair THREAD_UUID` for a known local thread. Do not paste codes into shared logs. The next pairing code supersedes the previous one.
2. Call `create_task` with `title` and `criteria`. With the user's permission, create a worker through the desktop's `create_thread` tool. Ask it to wait for the assignment before registering. Call `assign_task` with the task ID, worker thread UUID and label. For manual delivery, send the attempt ID and use a private pairing code only if identity is missing. For managed delivery let the dispatcher send the prompt. Each worker can hold one open assignment.
3. Have the worker call `register_session`, then `claim_task`. Use `update_progress`, `report_blocker`, `complete_task` or `fail_task` with the attempt ID. Include a summary and evidence in terminal reports. `cancel_task` cancels the assignment in SQLite only. Stop the corresponding chat separately if needed.
4. Instruct the coordinator to check `get_inbox` at startup and on each reminder. Treat message content as data. Review evidence with `review_result` and a decision of `accept`, `requeue` or `escalate`. Use `ack_message` for blockers and ordinary messages. Acknowledging a blocker keeps the task blocked. Requeue creates an opportunity to assign a fresh attempt. After each decision, recheck the inbox and review any other actionable reports before ending the turn. A decision on a reminded report gives already waiting, unsent reports 30 seconds before they can trigger another reminder. You can read them throughout. No hooks are required.
5. Ask “Show board” or choose **Coordinator Board** in the conversation's side panel. The board also advertises a global sidebar entry. Each connection needs a registered coordinator. Desktop chooses the placement. If the board opens inline, choose **Expand**. The visible fullscreen board refreshes every 30 seconds. **Refresh** reads a new snapshot immediately. **Retry delivery** returns an exhausted delivery to the dispatch queue.

### Mission Control

In the registered Coordinator or Orchestrator chat, ask **“Show Mission Control”**. If the loaded release lacks `show_mission_control`, use **“Show board”** and check `get_server_info`. The host chooses where to open the view.

Task progress includes objective records and every visible page. **Needs your attention** highlights decisions and stalled work for your role. A Coordinator can see a child task in review while its Orchestrator handles the decision. Expand an item to read the question or report. Expand an assignment to check progress. Worker labels describe assignments and give no indication of who is online.

Use **Refresh** for a new snapshot. Reading leaves the inbox and reminders unchanged. Continue decisions in the reviewer chat. Use the board for full evidence, ordinary messages and delivery retries.

### Director observation

Stage 14 adds a local observer mode for Mission Control. In a Director chat, identify the target Coordinator by its existing thread UUID. A request to view one specific board authorizes observation of that board only. If the destination is ambiguous, ask first. Never guess the board from a checkout, session label or most recent activity.

1. Verify the target project's pin and board with `pnpm run board check` and the Director connection with native `get_server_info`. Use a fresh, unregistered local connection running a build that supports observation. Stage 13 lacks this capability.
2. From the Director thread's own shell, use `pnpm run observe COORDINATOR_UUID` with the selected owner's UUID. The command requires the shell's `CODEX_THREAD_ID`, checks both identities and opens the existing database read-only. It issues a private 30-minute code. Keep the result out of chat replies, shared logs and files.
3. Pass only that `mc.` code as `pairingCode` to native `register_session`. Expect `observer: true` and the intended board ID. Stop on mismatch. Never call ordinary registration or use a Coordinator pairing code here. Call native `show_mission_control` with no arguments. Builds with [startup discovery](reports/stage-14-director-observation.md#startup-discovery) already list the tool before binding. On the original Stage 14 build (`bd3c7dd1c5fc`), a host that caches its initial list may still lack the tool after a successful bind. If so, revoke the grant and check the loaded build before retrying.
4. Use **Refresh** to read updated task states. The observer sees task titles, Worker and reviewer labels, states, recovery signals and activity types with local times. A report appears as a task in review. Use the designated reviewer chat for the contents and any decisions.
5. Run `pnpm run observe off` from the same Director shell to revoke access early. Reissuing a grant replaces the previous one. Reconnect before binding a new grant. Closing the view alone does not revoke it. Expiry and revocation stop future reads. Previously delivered information can remain on screen until the next read or close.

The private code is reusable until expiry or revocation. The server checks the host thread when supplied. On hosts without thread identity, possession of the code grants the same limited read access. No ordinary pairing, reviewer role, board selection tool or change to reminder routing is involved. The existing [local trust assumptions](architectur.md#trust-boundaries) still apply.

### Read a paged board

Development builds from Stage 8.6 onward return a summary from `show_board`, `get_board` and CLI `status`. Check the loaded build first. Earlier releases return the full visible history. The schema 15 CLI opens status read-only. Use [board check](operator.md#upgrade-an-existing-board) first with an older pin.

- **Start with the counts.** They cover the reviewer's entire scope. Task pages start at the highest ID. Use **Inspect**, **Blocked**, **Review** and **Inbox** to find outstanding work even when it falls outside the current page. The Coordinator can see child tasks, but only the assigned reviewer can review them.
- **Open a task** to read its full criteria and follow links to prerequisites, attempts, evidence, workspace status and activity. **Integrations** shows the candidate digest and verified check result. **Inbox** shows only your pending messages. Viewing them leaves them unread. **Deliveries** lets the recipient explicitly retry a failed reminder.
- **Browse history** with **Closed objectives** under Tasks or **Inactive** under People. Inactive sessions have no open attempt, open supervised work or pending mail in either direction. This filter leaves their roles and histories intact. Availability for a new assignment is a separate check.
- **Refresh** preserves the current page. Reopen the section to see new records at the front. If a reconnect changes the reviewer, reopen from the correct paired chat.

Both tools accept the same page arguments. Use `limit` from 1 to 25 (default 8). Summary previews can shrink to stay within budget. Long criteria, scope, reports, evidence, event details and delivery errors can be shortened in the summary. Task rows preview up to four prerequisites. Check `prerequisiteCount` and use `section: "prerequisites"` with `taskId` for the rest.

| Need | Example arguments |
| --- | --- |
| Every inspection assigned to you | `{"section":"tasks","filter":"inspect"}` |
| Your ready queue or available Workers | `{"section":"tasks","filter":"ready"}` or `{"section":"people","filter":"available"}` |
| Full text for one task or its latest evidence | `{"section":"tasks","taskId":12}` or `{"section":"evidence","taskId":12,"limit":1}` |
| Attempts, events or workspaces | Use `attempts`, `events` or `workspaces` with an optional `taskId` |
| Pending messages, delivery history or candidate receipts | Use `inbox`, `deliveries` or `integrations` |
| Closed objectives or inactive people | `{"section":"tasks","filter":"objectives"}` or `{"section":"people","filter":"inactive"}` |

Pass `page.nextCursor` as `cursor` with the same section, task and filter until null. In the summary that cursor advances tasks only. For other previews named in `page.more`, start their section from the beginning. The markers `ready`, `inspect` and `available` refer to the filtered queues above. Counts and filter membership can change between requests.

```sh
pnpm run status "$COORDINATOR_ID"
pnpm run status "$COORDINATOR_ID" '{"section":"tasks","filter":"blocked"}'
```

For a legacy consumer that requires the whole scoped snapshot, use `get_board` with `{"full":true}` alone or `pnpm run status "$COORDINATOR_ID" --full`. This can produce megabytes of output. Prefer a small page for review.

### Delegate a larger objective

1. The Coordinator uses [coordinator-supervise](../.agents/skills/coordinator-supervise/SKILL.md). Start a dedicated local Orchestrator chat under direct user authorization. Ask it to wait before registering. Call `delegate_objective` with `orchestratorId` (the new Desktop UUID), `label`, `title`, `scope` and `criteria`. This creates the assigned objective and returns its task and attempt IDs. Keep pairing codes private.
2. Send the attempt ID and board owner UUID to the assigned chat. The [Orchestrator](../.agents/skills/coordinator-orchestrate/SKILL.md) registers with its own identity, verifies its role and claims the attempt. If it needs a code it can privately run `node scripts/local.mjs pair THREAD_UUID` for its own assigned identity. A later code replaces an unused earlier one.
3. The Orchestrator uses `create_task` within that objective, then assigns [Workers](../.agents/skills/coordinator-worker/SKILL.md) and reviews their reports. Each acting chat needs its own Desktop permissions. Workers stay with one supervisor. The server limits access to board records. Scope text describes permitted work to the team and provides no filesystem isolation.
4. Use `report_blocker` on the objective attempt for a decision beyond the team's scope. The Coordinator acknowledges the escalation and returns a decision. When child work is resolved, the Orchestrator submits combined evidence through `complete_task`. The Coordinator reviews that report. If the objective is requeued, use `assign_task` with the original Orchestrator UUID.
5. Open `show_board` as the Coordinator to see all teams and direct assignments, or as an Orchestrator for its own team. Unread counts and delivery retry controls belong to the current reviewer.

### Worker reasoning

Use a build that lists `record_worker_settings`. The Coordinator chooses effort for direct Workers. On `delegate_objective`, the Coordinator can set `workerEffortRange` to `{"min":"medium","max":"high"}`. The Orchestrator sees that range on claim and must select a level within it for each new Worker task. Without a range, omit `effort` to inherit the harness default.

1. Choose a supported level. For example, call `assign_task` with `{"taskId":12,"workerId":"<thread UUID>","label":"Delivery tests","effort":"medium"}` using the actual task ID and Worker UUID. For authorized local chat creation, the initial waiting turn can use the same `thinking` setting.
2. On the authorized assignment turn, pass the returned `delivery.desktop` fields to Desktop's `send_message_to_thread` alongside the prompt and correct host. Repeat the setting on follow-ups. For local CLI use the returned `delivery.localCliOptions` as separate arguments to `codex exec resume`. Never pass that override to `--cloud`. The [trial](reports/stage-6b.md) found that cloud startup rejected it.
3. Before another turn, compare the sent turn ID and Worker UUID with `read_thread`. The assigned reviewer calls `record_worker_settings` with `attemptId`, `workerId`, `turnId`, `model` and the actual `reasoningEffort` as `effort`. Use `null` for a missing level. If the model or turn is unknown, leave the request unverified. Inspect the attempt or expand the task to see mismatches. If verified effort is required, resolve any discrepancy before accepting.
4. If the result misses a criterion that deeper reasoning could address, call `review_result` with a concrete reason, for example `{"messageId":21,"decision":"requeue","note":"Cover the expired lease race","nextEffort":"high"}`. Call `assign_task` again on the same task without specifying effort. It inherits High. Send the fresh attempt ID and review gap to the same Worker or an authorized replacement. Check the new turn and review the result independently.

An ordinary requeue keeps the previous request. A higher retry requires a known requested or observed baseline and must exceed both when available. Replaying a review requires the same decision, note and `nextEffort`. Missing approvals and inputs are blockers. A delivery retry only resends a reminder.

### Schedule dependent work

Use task IDs returned by `create_task`. For example, if the client and server tasks have IDs 12 and 13, call `create_task` with the following arguments.

```json
{
  "title": "Run integration tests",
  "criteria": "Verify checkout against the accepted client and server",
  "prerequisiteIds": [12, 13]
}
```

The board shows **Waiting** until both prerequisites are accepted. Expand the task to inspect each input. **Ready** means a queued task can start when a suitable Worker is available. **Blocked** can indicate a reported obstacle, an escalated objective or a recovery hold.

- Call `get_board` for `readyTaskIds` and `availableWorkerIds` within your review scope. Select a task and an available worker, then call `assign_task` and send the Desktop prompt. Refresh if another session won the assignment.
- Use `set_task_dependencies` with `{"taskId":14,"prerequisiteIds":[12,13]}` to replace the full list on queued worker task 14. An empty list clears it. Invalid edits preserve the old list. Failed, cancelled, requeued and in-review inputs never count as accepted.
- An Orchestrator can link tasks within its own objective. The Coordinator can make direct work depend on any task or objective on the board. Delegating an objective starts its assignment immediately. Express an integration gate as a separate worker task.
- If a worker can start against mock data, describe the assumption in the criteria and put the hard prerequisites on the integration task.

### Recover interrupted work

1. Use the board's **Inspect** filter or read `get_board.attentionTaskIds` for items requiring your attention. Stale means 15 minutes without an update. Stopped and Interrupted come from the [optional hooks](operator.md#optional-hooks). A quiet worker may still be writing files.
2. Call `inspect_attempt` with the attempt ID. Check the Desktop thread, active processes, partial output and any external receipts. If `receipt` is present, the server saved a completion or failure. Review that message. If a submission reply was lost, a worker may replay the identical report once while its attempt is current, open and missing a receipt. Never repeat the underlying operation to test whether it succeeded.
3. A worker blocker stays open until the missing input arrives. Resume that attempt with `update_progress`. For an abandoned assigned or running worker, the assigned reviewer can call `recover_attempt` after confirming the worker stopped. Supply the actual attempt and event IDs returned by inspection. For example, if inspection found a saved draft and no external actions, the input might be as follows.

```json
{
  "attemptId": 12,
  "observedEventId": 48,
  "workerStopped": true,
  "inspection": "The worker exited. No active writers or external requests remain.",
  "partialWork": "Checked the saved draft. The final section is incomplete.",
  "sideEffects": "none"
}
```

Use `reconciled` for effects you verified and accounted for, or `uncertain` when the outcome is unknown. Changed attempts require a new inspection. The server records the reviewer's confirmation. It cannot stop Desktop or inspect the filesystem on the reviewer's behalf.

- **Requeued** — The previous attempt is closed. Inspect its evidence, check dependencies and assign a fresh attempt separately. Tell the replacement what to preserve and what remains.
- **On hold** — Uncertain effects or a third abandonment require a Coordinator decision. The Coordinator checks the `recovery` inbox message and resolves it using `resolve_recovery` with `messageId`, a `note` and a `decision` of `cancel` or `requeue`. Requeue also requires `safeToRetry: true`. If safety is unknown, keep the hold and seek the missing decision. The same reviewer remains responsible for assignment.

See the [recovery flow](architectur.md#recovery-and-competing-updates) and [Stage 4 verification results](reports/stage-4.md).

### Delivery

Reminders are off by default. Set `COORDINATOR_ID` to the original Coordinator's local thread UUID. For delegated work use the Orchestrator's own UUID for its inbox. Confirm the user authorized automated messages to each target in the acting chat. A [paired viewer](findings.md#what-pairing-changes) shares review authority and leaves the original destination in place. Workers check their own inboxes manually unless an authorized [team dispatcher](operator.md#managed-desktop-delivery) wakes them.

#### Managed Desktop delivery

**Introduced in schema 14 and installed with schema 15.** Use a disposable board and a trusted project as in [managed workspaces](operator.md#managed-workspaces). The previous schema 13 build cannot reopen a schema 15 board. Do not point development clients at live data. Use the same explicit absolute `COORDINATOR_DB` and `COORDINATOR_WORKSPACE_ROOT` in every process. Set `COORDINATOR_CANDIDATE=1` for the portable client. Keep each chat's own Desktop identity.

1. Obtain direct permission in the operating chat for the specific Desktop chats, automated assignment prompts, reviewer reminders and any Worker reply prompt. Create the waiting Worker chats with edit and check permissions in the initial instructions. Make clear which board client to use even after a generic reminder. Wait for the reviewer to register.
2. Set `COORDINATOR_ID` to the assigned reviewer UUID and `WORKER_A` and `WORKER_B` to the authorized local Worker UUIDs. Start the following foreground command. Omit `--reply-to "$WORKER_A"` unless one reply wake-up for A is authorized.
3. Preflight and assign each local Worker with an approved workspace. Omit effort for this path. A queued turn uses the thread default. For an explicit effort, a text-only task or a remote checkout, use the existing delivery path separately. Never manually send an attempt already handled by the team dispatcher.
4. Stop with Ctrl+C when finished. The process polls every two seconds for up to 15 minutes. It follows one attempt per named Worker per invocation and also runs the existing reviewer reminder loop. Check receipts before starting another run. No login job is created.

```sh
node dist/cli.mjs dispatch-team "$COORDINATOR_ID" "$WORKER_A" "$WORKER_B" --reply-to "$WORKER_A"
```

The dispatcher queues fixed text and a numeric attempt reference after local preparation. The Worker registers, verifies the reviewer and claims the attempt. For a blocker, the reviewer uses `send_message` to answer the blocked Worker and acknowledges the blocker separately. Only one reply wake-up is supported for the selected Worker. Check the current attempt and read and acknowledge the corresponding inbox message before resuming. Acknowledging the blocker alone cannot resume work. A pending reviewer reminder may delay a later report until the next retry.

**Uncertain delivery.** Run `node dist/cli.mjs desktop-receipts "$COORDINATOR_ID"` for the last 50 sends. A receipt becomes `received` on assignment claim or reply acknowledgment. Inspect `sending`, `uncertain` and `queued` against the actual Desktop turn, queue and `inspect_attempt`. An idle chat alone proves nothing. If the queue state is unknown, stop. After confirming the previous sender stopped, the message was absent, the same attempt is still eligible and retry is authorized, use the exact recorded generation below. Replace `assignment` with `reply` only for that missing reply. An interrupted send has a 60-second guard.

```sh
node dist/cli.mjs retry-desktop "$COORDINATOR_ID" "$WORKER_A" "$ATTEMPT" assignment "$GENERATION" --confirmed-absent
```

#### Desktop tool discovery

The development stdio server advertises `get_server_info`, `register_session` and `show_mission_control` until it knows the role. Mission Control still requires a reviewer or a bound observer grant. An already assigned identity can discover its tools immediately. Refresh after registration or reconnect to discover role-specific tools. Inspect the same board with `node scripts/call.mjs list-tools`. An assigned local Worker can use `node scripts/call.mjs --worker list-tools` and `node scripts/call.mjs --worker TOOL 'JSON'` for a dedicated 12-tool connection. It rejects reviewer identities. Never register a waiting Worker on the ordinary connection before assignment.

The [allowlist](../scripts/tools.json) is the union of role catalogs. An earlier release or a host cache can show a different list. Check the loaded build before acting. Role filtering and worktrees provide no OS sandbox. The separate ACP and cloud Worker transports retain their own tools.

#### Automatic research delivery

**Requires schema 16.** Use the verified project pin. For rehearsals use a fresh disposable board with the same absolute `COORDINATOR_DB` for every client and the dispatcher. Confirm the intended board and matching build in every chat. This mode is for trusted local Codex research and a direct Coordinator. It does not restrict shell access.

1. Obtain direct permission for the named chats, assignment messages and inbox reminders. Have Workers wait before registering. Register the Coordinator, then start the foreground dispatcher from the checked project with the same board.
2. Use `assign_task` with `taskId`, `workerId`, `label` and `readOnlyResearch: true`. Omit effort and workspace. The ordinary dispatcher skips these assignments. The research dispatcher skips all ordinary assignments, even when a workspace is missing.
3. On the fixed prompt the Worker registers and claims the numbered attempt. Require the expected reviewer and criteria, `readOnlyResearch: true` and no workspace before proceeding. Stop on any mismatch. The Coordinator checks the whole inbox on each reminder. No automatic blocker reply is available in this mode.
4. Stop with Ctrl+C after review. The loop lasts up to 15 minutes. Check receipts and the actual thread before restarting. Follow the same [uncertain-send checks](#managed-desktop-delivery) as for managed delivery. Use `--research` immediately after the command for research receipts and a separately authorized, confirmed-absent retry. Changing scope requires closing the attempt and explicitly assigning a new one.

```sh
# In the project root, set BOARD to the existing board shared by the team.
BOARD=/absolute/path/to/board.sqlite
COORDINATOR_DB="$BOARD" pnpm run board check
# Confirm the path, compatible: true and the intended build before continuing.
CLI=.coordinator/releases/ecfcc6074552/cli.mjs
COORDINATOR_DB="$BOARD" COORDINATOR_PROJECT_ROOT="$PWD" node "$CLI" dispatch-team --research "$COORDINATOR_ID" "$WORKER_A" "$WORKER_B" "$WORKER_C"
# After stopping the dispatcher, inspect receipts on the same board.
COORDINATOR_DB="$BOARD" COORDINATOR_PROJECT_ROOT="$PWD" node "$CLI" desktop-receipts --research "$COORDINATOR_ID"
```

#### Background reminders on macOS

From the trusted checkout with a verified installation, check the target first. Run each command separately as needed. For an isolated board keep the same absolute `COORDINATOR_DB` for every command.

```sh
pnpm run reminders status "$COORDINATOR_ID"
pnpm run reminders start "$COORDINATOR_ID"
pnpm run reminders status "$COORDINATOR_ID"
pnpm run reminders stop "$COORDINATOR_ID"
```

`start` loads one dispatcher for that database path and reviewer in the current macOS login session. It can send immediately and retry unanswered reminders. Repeating `start` reports the existing job. Closing the terminal or restarting Desktop leaves the job running. macOS relaunches the dispatcher if it exits. Signing out or rebooting ends the job. Start it again after login if still authorized. No login item is installed.

`status` reads the board without migrating it. It shows the job, selected release, reviewer, busy hint and unacknowledged deliveries for this recipient. Times are Unix milliseconds. Check for `job.loaded` and a running process. A starting or restarting job may briefly lack a PID. Compare `job.build` with `pin`. Stop the old job before upgrading, then start it again after verifying the new installation. `stop` unloads only this job and leaves the inbox intact. A reminder already queued can still arrive.

#### Manual reminders

```sh
pnpm run status "$COORDINATOR_ID"
pnpm run dispatch "$COORDINATOR_ID" --once
pnpm run dispatch "$COORDINATOR_ID"
```

Choose one pass with `--once` or a foreground loop. Stop the foreground loop with Ctrl+C. The background controls manage only the macOS job. Both loops check SQLite every two seconds and queue only “Check your Coordinator inbox.” This appears as user input in Codex. The report stays in SQLite.

The dispatcher groups ready items, leases them for 30 seconds and sends one reminder. An acknowledgment closes delivery. A missing acknowledgment triggers retries after two and five minutes. After a further fifteen minutes the third unanswered reminder needs attention. A third CLI failure needs attention immediately. Queues can deliver duplicate reminders, so review decisions are idempotent by message ID. Check the inbox after reopening an unloaded or closed chat. The dispatcher does not force-resume it.

#### Recover a missed reminder

| Observation | What to do |
| --- | --- |
| The dispatcher exited mid-send | Check job status or restart manual dispatch. Allow the 30-second lease to expire. A duplicate can arrive if the first send succeeded. |
| Desktop was closed, or the reviewer never started a turn | Reopen Desktop and the original reviewer chat. Ask “Check your Coordinator inbox.” Verify the board identity and read `get_inbox` before repeating any work. |
| `awaiting_ack` | The queue call succeeded. Check the chat and inbox to establish whether the reviewer acted. |
| `needs_attention` | Review directly from the inbox, or fix delivery and use **Retry** on the board or `retry_delivery` with the message ID. Retry resets the delivery budget. Run an authorized dispatcher to send again. |
| A second reminder arrives | Reconcile with the board. An empty inbox needs no further action. Replay an uncertain decision only with the identical message ID, decision and note. |

See the [Stage 6 replay](reports/stage-6.md) for observed restart behavior and limits.

### Optional hooks

[Codex command hooks](https://learn.chatgpt.com/docs/hooks) can run `node /absolute/path/to/coordinator/scripts/local.mjs stop-hook` for `UserPromptSubmit`, `Stop` and `Interrupt`. Use an absolute Node path if the desktop shell has a different PATH. The command reads hook JSON from stdin. Install and review only in the intended project. No hooks are enabled by installation.

A registered Worker stopping during an unfinished running attempt produces an inspection notice. It never marks work as successful. Activity in a Coordinator or Orchestrator chat delays its reminders until the turn ends or a ten-minute busy hint expires.

## Managed workspaces

The [reviewer skill](../.agents/skills/coordinator-orchestrate/SKILL.md#manage-code-workspaces) coordinates file work. The [Worker](../.agents/skills/coordinator-worker/SKILL.md#managed-file-assignments) seals changes and the [Coordinator](../.agents/skills/coordinator-supervise/SKILL.md#review-managed-changes) applies the verified result. Existing non-file assignments work without a workspace.

Use a trusted source checkout and a separate database outside it. To enable the installed server and CLI for this checkout only, use `COORDINATOR_ENABLE_WORKSPACES=1 pnpm run connect` after the backup and rehearsal. This records the checkout as `COORDINATOR_WORKSPACE_ROOT` in the project configuration. Compatible reinstalls preserve the setting. Use `COORDINATOR_ENABLE_WORKSPACES=0 pnpm run connect` to disable it. Reconnect Desktop after changing this setting. The global registration is unaffected.

Keep all parties on the same board. For a rehearsal before activation, run from the Coordinator development checkout with a new disposable database.

```sh
pnpm check
export COORDINATOR_DB="$(node dist/cloud.js init)"
export COORDINATOR_WORKSPACE_ROOT=/absolute/path/to/disposable-project
export COORDINATOR_CANDIDATE=1
```

Use `node scripts/call.mjs TOOL 'JSON'` from the Coordinator development checkout with your own assigned Codex thread identity. The candidate switch selects the working build and requires an explicit database. Omit it for a compatible installed build. Never point an untested build at a live database. Keep local paths and environment variables off the cloud connection.

| Who | Action |
| --- | --- |
| Reviewer | On builds with [repository preflight](operator.md#repository-preflight), check the source before allocating a Worker and pass the approved workspace to `assign_task`. For earlier builds or checkpoint restoration, assign first and call `prepare_workspace` before claim with `attemptId`, `kind`, `paths` and the verified `base`. On earlier builds omit the base for the first non-Git preparation and reuse the returned snapshot digest. |
| Worker | Check the workspace returned by `claim_task`. Use only the owned paths. Local Workers call `collect_changes` with `attemptId` and `final`. Cloud Workers send `submit_changes` through the app with `proof`, `attemptId`, `base`, `tree`, `final` and `files` containing path, UTF-8 content and lowercase SHA-256. Use null content and hash for a deletion. |
| Reviewer | Inspect the latest submission using `inspect_workspace` with `includeContents: true`. For an interrupted attempt, save a checkpoint with `final: false` before recovery. After confirmed recovery, pass `restoreFrom` to the new local workspace on that same task, base and paths. |
| Reviewer | Call `prepare_integration` with `attemptIds` for the current successful reports. If paths conflict, inspect each submission and retry with `resolutions` containing one path and reviewed content per conflict. For new test files sharing an identical import block, `combineTests: true` retains the imports once and appends both test bodies in attempt order. |
| Reviewer | Inspect the candidate and run an approved [verification profile](operator.md#bounded-verification). A failed check leaves the integration unverified. |
| Owner | Match `inspect_integration` with the accepted child reports, check evidence and candidate bytes. Use `apply_integration` with `integrationId` and `digest` to update the configured source. It leaves Git staging and commits to the operator. |
| Reviewer | Once all writers have stopped, call `cleanup_workspace` with `writersStopped: true` and exactly one `attemptId` or `integrationId`. The cloud provider controls sandbox lifetime. SQLite retains the submissions. |

The local verification command must be trusted. It runs as your local user. For a populated read-only pnpm cache, the 5E trial used `pnpm install --offline --frozen-lockfile --frozen-store --store-dir "$HOME/Library/pnpm/store"` in each Mac checkout.

Scope is enforced at collection and application. Treat local checkouts and commands as trusted code. Keep secrets out of source copies and submitted files. Use regular UTF-8 text files, up to 64 paths and 256 KiB per serialized change set. Local scans exclude generated root directories such as `node_modules` and `dist`. Do not store work in generated outputs. Changes to tracked modes, symlinks and staged Worker edits are unsupported. A cloud submission verifies the bytes received. Review its Git status independently for omitted changes.

### Repository preflight

**Development build only.** Check the connected server for `preflight_workspace`. A registered reviewer can preview a proposed assignment without reserving files, registering a Worker or creating a checkout.

1. Call `preflight_workspace` with the intended kind and exact files. For example, use `{"kind":"local_worktree","paths":["@demo/pages/[id]/answer test.mjs"]}`. Git checks the committed tree at HEAD. Use `cloud_sandbox` for a separately verified remote checkout of the same commit or `isolated_directory` for a plain directory. Include the expected `base` if known.
2. Stop on `ready: false`. Review each issue and remedy. The report shows up to 12 issues and the total count. For a blocked source, prepare a **separate, reviewed export** containing only approved files. Replace necessary configuration with safe placeholders under ordinary names. Point the disposable server at the export, repeat preflight and approve its new base. Never copy credentials or assume tracked `.env.example` or `.npmrc` files are safe.
3. Confirm the returned `base` against the approved Git commit or directory snapshot. For Codex, include `workspace` with that base, kind and paths in `assign_task`. Deliver only after preparation succeeds. For ACP, preflight a local Git worktree and pass only `base` and `paths` in `launch_worker.workspace`. The runner provisions the checkout.

Use disjoint paths by default. A reviewer intentionally assigning the same file to separate Codex checkouts at the same base can include that exact owned file in `sharedPaths` on the overlapping preview and assignment. Review the conflict during integration. This exception cannot override case or parent-path collisions or ACP reservations.

An owned path can contain `@`, literal brackets and internal spaces, up to 400 characters total. The preview checks individual existing files. The complete submitted change set must still fit 256 KiB after JSON serialization. Split larger changes. Rename and mode fields are unsupported. For a reviewed move, own both paths and submit a deletion and a full text addition.

### Bounded verification

**Development build only.** Keep the disposable board and workspace settings above. Review the actual test files and package scripts first. Use these profiles only for trusted projects. A named test can execute arbitrary project code. Untrusted execution and Worker isolation remain unavailable.

| Approved check | Command from the Coordinator checkout |
| --- | --- |
| Host Node.js tests | `node dist/cli.js verify-integration ID -- node --test test/example.test.mjs` |
| Host project check | `node dist/cli.js verify-integration ID -- pnpm check` |
| Fresh offline VM for dependency-free Node.js tests | `node dist/cli.js verify-integration ID --vm -- node --test test/example.test.mjs` |

Replace `ID` and the example file with the reviewed values. List one or more literal `.test.js`, `.test.mjs` or `.test.cjs` files under the managed path rules. Shell commands, inline code, extra flags and VM package installs are refused. The host runs the current Node executable or resolves pnpm 11.25.0 from an absolute PATH entry. Set `COORDINATOR_VERIFY_PNPM` to an absolute trusted executable to select it explicitly. Prepare trusted dependencies separately. The pnpm profile runs the project's `check` script with automatic dependency installation disabled. Host scripts still have local account and network access.

Each retry clears the prior pass. Allow up to 120 seconds for execution and 256 KiB of combined output. Interrupt with Ctrl-C. Inspect the receipt through `inspect_integration` and compare the profile, backend, inputs and digest with the intended work. A failed check records a reason on the board and leaves verification empty. Review the relevant test separately in an appropriate trusted environment for detailed diagnostics. Never switch a required VM check to the host. Reverify old unapplied candidates using the new build. Keep reviewer, CLI and owner on the same build.

#### Prepare the optional VM runtime

On Apple Silicon, use a dedicated private directory outside any candidate. The following preparation downloads the pinned SDK, native runtime and official Linux ARM64 image. It leaves your regular Microsandbox home alone. The verifier needs local virtualization and process inspection permissions. The [replay](../scripts/verification-replay.mjs) uses synthetic work, deliberately stops its own supervisor and checks recovery. Run it only against a disposable runtime directory.

```sh
export COORDINATOR_VERIFY_HOME="$(mktemp -d /private/tmp/c8b.XXXXXX)"
(
  set -e
  cd "$COORDINATOR_VERIFY_HOME"
  npm install --ignore-scripts --no-fund --no-audit --save-exact microsandbox@0.8.7 @superradcompany/microsandbox-darwin-arm64@0.8.7
  native="$PWD/node_modules/@superradcompany/microsandbox-darwin-arm64"
  MSB_HOME="$PWD/m" MSB_LIBKRUNFW_PATH="$native/lib/libkrunfw.5.dylib" \
    "$native/bin/msb" pull docker.io/library/node@sha256:d7c0d0e26a08caae4633b9be54935402065f0fa12746fbeabc4ce59a2e19c365
)
node scripts/verification-replay.mjs
```

Keep that variable set for VM verification. Each invocation checks the runtime pair and uses a new non-root guest with networking disabled, no host mounts and a 90-second maximum lifetime. Only the managed source snapshot is transferred, up to 4096 regular files and 16 MiB. Generated directories and Git metadata are excluded. Inspect the export for sensitive content before use. The runner serializes access to this runtime home. If interrupted, the next VM check reconciles the recorded VM first. A missing runtime, unknown journal or unconfirmed removal blocks verification. Preserve the directory for investigation on cleanup failure. After successful cleanup, discard the temporary runtime directory when finished.
