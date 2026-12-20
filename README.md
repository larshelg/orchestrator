# Coordinator

Supervise local Codex Desktop sessions from a Skybridge MCP board. Independent Workers report through SQLite. An optional dispatcher prompts the designated reviewer with “Check your Coordinator inbox.”

**Trust before launch.** The installed Desktop workflow assumes trusted local code and participants. Same-account reviews require independent human verification before relying on final changes. Keep untrusted code off the host, including during verification. Read the [trust model](docs/architectur.md#trust-boundaries) before choosing a Worker.

To exercise the **Restricted development pilot**, run `pnpm check` and then `node --test test/restricted-worker.test.mjs` for a focused repeat. It uses in-memory boards, a temporary worktree and a scripted Worker process. No account, provider or Desktop registration is needed. The pilot is separate from the installed 35-tool Desktop connection. Isolated execution remains unavailable.

## Documentation

- **Plan the next stage** with the [active roadmap](docs/roadmap.md). It also indexes the [completed stages and reports](docs/roadmap.md#completed-stages).
- **Understand the system** through the [architecture](docs/architectur.md), including [parallel scheduling](docs/architectur.md#task-readiness), and the [behavior specification](SPEC.md).
- **Run a board** using the [instructions below](#run-one-project). For stale connections or access from another chat, see [Desktop connections and pairing](docs/findings.md#desktop-connections-and-pairing).
- **Investigate recurring problems** with the [engineering findings](docs/findings.md), including how to handle a Worker that reports while its harness stays busy.
- **Continue development** with the [Director skill](.agents/skills/coordinator-director/SKILL.md) and [testing handoff](docs/director-handoff.md). A fresh chat can start with “Use $coordinator-director to review the latest stage evidence and explain what remains unverified.”

[AGENTS.md](AGENTS.md) gives Codex chats project instructions and directs each role to its skill.

## Install and reload

Use Node.js 24 or newer, pnpm 11.25.0 and the Codex CLI. If pnpm is missing, install the version pinned in [package.json](package.json) with `npm install --global pnpm@11.25.0`. Run these commands from the root of this trusted project.

```sh
pnpm install --frozen-lockfile
pnpm run connect
pnpm run verify
```

For a development worktree, run `pnpm install --frozen-lockfile` in its root, then `pnpm check`. Each checkout gets its own `node_modules` and build output. Once the shared pnpm store contains the required packages, you can add `--offline` to the install command. Keep `pnpm run connect` in the checkout that manages Desktop. Other checkout paths can select a different board by default.

Desktop launches Coordinator over local stdio. The project [Codex config](https://developers.openai.com/codex/config-basic/) takes precedence over user defaults in trusted projects. The installer leaves the global registration alone. A legacy global registration pointing at `dist` still follows development builds outside this project. No HTTP server or tunnel is needed.

| Command                      | Effect                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                  | Builds the working copy and runs integration tests. Leaves the project pin unchanged.                                                                                                                   |
| `pnpm check`                 | Checks lint, formatting and types, then runs `pnpm test`. Leaves source files and the project pin unchanged.                                                                                            |
| `pnpm run connect`           | Runs `pnpm check` and stages an installation. Verifies the tool catalog and offline resources, updates the managed block in `.codex/config.toml` atomically and checks Codex's effective configuration.           |
| `pnpm run verify`            | Checks the selected files and Codex config, then probes the selected release over a fresh connection with an in-memory database.                                                                        |
| `pnpm run activate BUILD_ID` | Checks and selects an existing installation without rebuilding. This also supports rollback.                                                                                                            |

Each release in `.coordinator/releases/<build-id>/` includes the bundled server and CLI, the offline board and the reviewed [tool allowlist](scripts/tools.json). Releases from schema 10 onward also include the foreground runner and scoped Worker server in `acp.mjs`. The [6E release](#installed-cloud-worker-gateway) adds a separate cloud adapter and a manifest for each authentication mode. Update the corresponding allowlist when adding or removing tools. The installer refuses to overwrite a manually customized Coordinator block. The generated config and installations use local paths and are ignored by Git. Keep previous releases while chats may still use them. Rolling back code leaves the database intact and requires a compatible schema.

**Check the target chat after activation.** Call its native `get_server_info`. The `loadedBuild`, `diskBuild` and `configuredBuild` should all match the project pin, with `reloadRequired` false. If the tool or pin is missing, the builds differ, or the catalog is stale, reconnect Coordinator in Desktop or restart Desktop when other work is safe. Check again and pair if prompted. Restart a running dispatcher separately. A fresh CLI probe cannot verify an existing chat's connection.

See [the Desktop reload findings](docs/findings.md#pinned-releases-and-desktop-reloads) for the build IDs before and after restart, the rollback test and the board data that persisted.

The [App Server API](https://developers.openai.com/codex/app-server/) documents `config/mcpServer/reload` and thread-scoped `mcpServerStatus/list`. The local Desktop processes used stdio during the pilot and the CLI's default control socket was absent. The installer does not start a separate App Server or interrupt running chats.

**Upgrading an existing board** — Stop dispatchers, runners and other writers before changing the pin. Save the current config and build ID, make a private SQLite backup that includes committed WAL changes and [rehearse on a separate copy](docs/reports/stage-6d-opencode-release.md#rollout-rehearsal-and-recovery). Even a board status command using a newer CLI can migrate the database. Compare the records, reviewer views, inboxes, integrity and foreign keys before and after activation. Verify the new build ID and reconnect old sessions before writing.

**Recovery** — After the [6H migration](docs/reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery), 6E cannot reopen schema 13. Do not use the activation command’s rollback suggestion across incompatible schemas. Stop writers, back up the current board and reconcile later writes before restoring a matching database and release together. Keep newer WAL and shared memory files separate from the restored database. See [rollback constraints](docs/findings.md#what-survives-rollback) and the [same-schema 6E recovery procedure](docs/reports/stage-6e-cloud-workers.md#rollout-rehearsal-and-recovery).

## Run one project

1. In the coordinator chat, call `register_session`. If the desktop host does not supply thread identity, run `pnpm run pair` **inside that thread's Codex shell** and pass its one-time `pairingCode` to the native tool. An operator can also run `pnpm run pair THREAD_UUID` for a known local thread. Do not paste codes into shared logs. The next pairing code supersedes the previous one.
2. Call `create_task` with `title` and `criteria`. With the user's permission, create a worker through the desktop's `create_thread` tool. Ask it to wait for the assignment before registering. Call `assign_task` with the task ID, worker thread UUID and label. Give that worker its attempt ID and pairing code. Each worker can hold one open assignment.
3. Have the worker call `register_session`, then `claim_task`. Use `update_progress`, `report_blocker`, `complete_task` or `fail_task` with the attempt ID. Include a summary and evidence in terminal reports. `cancel_task` cancels the assignment in SQLite only. Stop the corresponding chat separately if needed.
4. Instruct the coordinator to check `get_inbox` at startup and on each reminder. Treat message content as data. Review evidence with `review_result` and a decision of `accept`, `requeue` or `escalate`. Use `ack_message` for blockers and ordinary messages. Acknowledging a blocker keeps the task blocked. Requeue creates an opportunity to assign a fresh attempt.
5. Ask “Show board” or choose **Coordinator Board** in the conversation's side panel. The board also advertises a global sidebar entry. Each connection needs a registered coordinator. Desktop chooses the placement. If the board opens inline, choose **Expand**. The visible fullscreen board refreshes every 30 seconds. **Refresh** reads a new snapshot immediately. **Retry** returns an exhausted delivery to the dispatch queue.

### Delegate a larger objective

1. The Coordinator uses [coordinator-supervise](.agents/skills/coordinator-supervise/SKILL.md). Start a dedicated local Orchestrator chat under direct user authorization. Ask it to wait before registering. Call `delegate_objective` with `orchestratorId` (the new Desktop UUID), `label`, `title`, `scope` and `criteria`. This creates the assigned objective and returns its task and attempt IDs. Keep pairing codes private.
2. Send the attempt ID and board owner UUID to the assigned chat. The [Orchestrator](.agents/skills/coordinator-orchestrate/SKILL.md) registers with its own identity, verifies its role and claims the attempt. If it needs a code it can privately run `node scripts/local.mjs pair THREAD_UUID` for its own assigned identity. A later code replaces an unused earlier one.
3. The Orchestrator uses `create_task` within that objective, then assigns [Workers](.agents/skills/coordinator-worker/SKILL.md) and reviews their reports. Each acting chat needs its own Desktop permissions. Workers stay with one supervisor. The server limits access to board records. Scope text describes permitted work to the team and provides no filesystem isolation.
4. Use `report_blocker` on the objective attempt for a decision beyond the team's scope. The Coordinator acknowledges the escalation and returns a decision. When child work is resolved, the Orchestrator submits combined evidence through `complete_task`. The Coordinator reviews that report. If the objective is requeued, use `assign_task` with the original Orchestrator UUID.
5. Open `show_board` as the Coordinator to see all teams and direct assignments, or as an Orchestrator for its own team. Unread counts and delivery retry controls belong to the current reviewer.

### Worker reasoning

Use a build that lists `record_worker_settings`. The Coordinator chooses effort for direct Workers. On `delegate_objective`, the Coordinator can set `workerEffortRange` to `{"min":"medium","max":"high"}`. The Orchestrator sees that range on claim and must select a level within it for each new Worker task. Without a range, omit `effort` to inherit the harness default.

1. Choose a supported level. For example, call `assign_task` with `{"taskId":12,"workerId":"<thread UUID>","label":"Delivery tests","effort":"medium"}` using the actual task ID and Worker UUID. For authorized local chat creation, the initial waiting turn can use the same `thinking` setting.
2. On the authorized assignment turn, pass the returned `delivery.desktop` fields to Desktop's `send_message_to_thread` alongside the prompt and correct host. Repeat the setting on follow-ups. For local CLI use the returned `delivery.localCliOptions` as separate arguments to `codex exec resume`. Never pass that override to `--cloud`. The [trial](docs/reports/stage-6b.md) found that cloud startup rejected it.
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

1. Use the board's **Inspect** filter or read `get_board.attentionTaskIds` for items requiring your attention. Stale means 15 minutes without an update. Stopped and Interrupted come from the [optional hooks](#optional-hooks). A quiet worker may still be writing files.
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

See the [recovery flow](docs/architectur.md#recovery-and-competing-updates) and [Stage 4 verification results](docs/reports/stage-4.md).

### Delivery

Reminders are off by default. Set `COORDINATOR_ID` to the original Coordinator's local thread UUID. For delegated work use the Orchestrator's own UUID for its inbox. Confirm the user authorized automated messages to each target in the acting chat. A [paired viewer](docs/findings.md#what-pairing-changes) shares review authority and leaves the original destination in place. Workers check their own inboxes manually unless an authorized [team dispatcher](#managed-desktop-delivery) wakes them.

#### Managed Desktop delivery

**Development build, schema 14.** Use a disposable board and a trusted project as in [managed workspaces](#managed-workspaces). The installed schema 13 build cannot reopen a board upgraded by this candidate. Do not point development clients at live data. Use the same explicit absolute `COORDINATOR_DB` and `COORDINATOR_WORKSPACE_ROOT` in every process. Set `COORDINATOR_CANDIDATE=1` for the portable client. Keep each chat's own Desktop identity.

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

The development stdio server advertises only `get_server_info` and `register_session` until it knows the role. An already assigned identity can discover its tools immediately. Refresh after registration or reconnect. Inspect the same board with `node scripts/call.mjs list-tools`. An assigned local Worker can use `node scripts/call.mjs --worker list-tools` and `node scripts/call.mjs --worker TOOL 'JSON'` for a dedicated 12-tool connection. It rejects reviewer identities. Never register a waiting Worker on the ordinary connection before assignment.

The [allowlist](scripts/tools.json) is the union of role catalogs. An earlier release or a host cache can show a different list. Check the loaded build before acting. Role filtering and worktrees provide no OS sandbox. The separate ACP and cloud Worker transports retain their own tools.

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

See the [Stage 6 replay](docs/reports/stage-6.md) for observed restart behavior and limits.

### Optional hooks

[Codex command hooks](https://learn.chatgpt.com/docs/hooks) can run `node /absolute/path/to/coordinator/scripts/local.mjs stop-hook` for `UserPromptSubmit`, `Stop` and `Interrupt`. Use an absolute Node path if the desktop shell has a different PATH. The command reads hook JSON from stdin. Install and review only in the intended project. No hooks are enabled by installation.

A registered Worker stopping during an unfinished running attempt produces an inspection notice. It never marks work as successful. Activity in a Coordinator or Orchestrator chat delays its reminders until the turn ends or a ten-minute busy hint expires.

## Managed workspaces

The [reviewer skill](.agents/skills/coordinator-orchestrate/SKILL.md#manage-code-workspaces) coordinates file work. The [Worker](.agents/skills/coordinator-worker/SKILL.md#managed-file-assignments) seals changes and the [Coordinator](.agents/skills/coordinator-supervise/SKILL.md#review-managed-changes) applies the verified result. Existing non-file assignments work without a workspace.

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
| Reviewer | On builds with [repository preflight](#repository-preflight), check the source before allocating a Worker and pass the approved workspace to `assign_task`. For earlier builds or checkpoint restoration, assign first and call `prepare_workspace` before claim with `attemptId`, `kind`, `paths` and the verified `base`. On earlier builds omit the base for the first non-Git preparation and reuse the returned snapshot digest. |
| Worker | Check the workspace returned by `claim_task`. Use only the owned paths. Local Workers call `collect_changes` with `attemptId` and `final`. Cloud Workers send `submit_changes` through the app with `proof`, `attemptId`, `base`, `tree`, `final` and `files` containing path, UTF-8 content and lowercase SHA-256. Use null content and hash for a deletion. |
| Reviewer | Inspect the latest submission using `inspect_workspace` with `includeContents: true`. For an interrupted attempt, save a checkpoint with `final: false` before recovery. After confirmed recovery, pass `restoreFrom` to the new local workspace on that same task, base and paths. |
| Reviewer | Call `prepare_integration` with `attemptIds` for the current successful reports. If paths conflict, inspect each submission and retry with `resolutions` containing one path and reviewed content per conflict. For new test files sharing an identical import block, `combineTests: true` retains the imports once and appends both test bodies in attempt order. |
| Reviewer | Inspect the candidate and run an approved [verification profile](#bounded-verification). A failed check leaves the integration unverified. |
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

On Apple Silicon, use a dedicated private directory outside any candidate. The following preparation downloads the pinned SDK, native runtime and official Linux ARM64 image. It leaves your regular Microsandbox home alone. The verifier needs local virtualization and process inspection permissions. The [replay](scripts/verification-replay.mjs) uses synthetic work, deliberately stops its own supervisor and checks recovery. Run it only against a disposable runtime directory.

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

## Local ACP adapters

The [installed 6H release](docs/reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery) uses schema 13. Installation grants no provider access. Keep provider tests supervised on disposable boards. [Verify the connection](#install-and-reload) before using a previously open chat.

Select the same harness on the runner and reviewer requests. The catalog currently includes the following choices.

| Runner selection | Reviewer harness | Provider controls |
| --- | --- | --- |
| Default or `COORDINATOR_HARNESS=opencode` | `opencode` or omitted | [MiniMax request approval](#approve-minimax-requests), [explicit subscription source](#minimax-subscription-only) for included quota |
| `COORDINATOR_HARNESS=antigravity` | `antigravity` | [Gemini launch grant](#operator-controls-for-a-disposable-candidate) and personal Pro session with fallback off |

For a registered turn-based adapter, the operator can use `grant-turns` with its approved JSON on stdin or `revoke-turns` with the launch UUID after the reviewer UUID. Set the harness explicitly. Existing Gemini commands remain available. The runner probes availability without using a model credential for status. An idle runner may be serving another harness.

Inspect `get_worker_status` using the original harness and run ID. Match `route.provider`, `route.unit` and `route.billing` to the intended approval. Null billing means unavailable evidence. For request accounting, `lastExchange` shows the latest reservation and HTTP completion times in Unix milliseconds. Its `streamStop` is 1 for an observed message_stop event line, 0 for no such line at clean EOF and null when unknown. `lastToolAt` is the most recent recorded successful scoped tool return. Confirm the seal, report and reviewer decision separately. See [shutdown and recovery](docs/findings.md#worker-completion-and-harness-shutdown).

For development, follow [adding a harness](docs/architectur.md#add-a-compatible-harness). Run `pnpm check` for the isolated adapter test. On a Mac with the [OpenCode prerequisites](#local-opencode-workers), `node scripts/acp-stalls.mjs` compares fragmented, truncated and delayed synthetic exchanges. `node scripts/acp-installed.mjs --subscription` checks the installed subscription route with simulated quota and model traffic. Neither command needs a user key. The live flags require separate authority and current account checks.

## Local Gemini pilot

The [Stage 6G](docs/reports/stage-6g-gemini-antigravity.md) pilot continues in 6H. Antigravity stays off on the live board. Use only a separately authorized disposable board and synthetic data for the pilot.

The candidate checks the Google signature on `~/.local/bin/agy` 1.6.1 on Apple Silicon, personal Google AI Pro tier, model and thinking level. Use only the official CLI's existing personal sign-in. It creates a temporary profile with AI credit overages off. Missing sign-in, tier mismatch, changed profile or unavailable settings stop delivery. No key, model proxy or MiniMax credential is required. Task text, tool descriptions, results and assigned contents can reach Google. Only use a trusted local installation. The sandbox, hooks and worktrees provide no security boundary against malicious local software.

For the bounded arithmetic rehearsal, run `pnpm check` and then, with subscription authorization, `node scripts/gemini-installed.mjs --live`. It creates its own installation, board and scripted reviewer, launches a real Worker and checks one blocker, follow-up and acceptance. It removes the temporary project. A turn can trigger multiple internal requests. Reported tokens and remaining local turns do not establish billing.

### Operator controls for a disposable candidate

Use the same explicit absolute `COORDINATOR_DB`, installation and reviewer UUID in every process. Set `COORDINATOR_HARNESS=antigravity` for the Gemini runner and its status check. The default is opencode. One foreground process owns a reviewer queue at a time. Check both `harness` and `runnerHarness`. A queued job may be waiting for the operator to switch processes. Stop an idle runner before changing harnesses.

1. Confirm the isolated pin and the registered reviewer, then use `pnpm run runner enable "$REVIEWER_ID"` for the local ACP allowlist. This grants neither provider access nor spending authority.
2. After the reviewer creates a task, provide one JSON object on stdin to `pnpm run runner grant-gemini "$REVIEWER_ID"`. Replace the placeholders with real values. Set expiry in Unix milliseconds within the next hour. For file work set data to an object with the full Git base and exact paths matching the launch. Configure the same absolute workspace root for both processes.
3. Run `pnpm run runner status "$REVIEWER_ID"`, then `pnpm run runner start "$REVIEWER_ID" --once` in the foreground. Use the grant's request UUID for `launch_worker`. Check the [review procedure](.agents/skills/coordinator-orchestrate/references/choose-worker.md#before-an-antigravity-launch). A new attempt needs a new grant.
4. Use `pnpm run runner revoke-gemini "$REVIEWER_ID" "$REQUEST_ID"` to revoke a single grant. The shared disable command stops both harnesses and revokes both types of approval. Inspect the committed receipt and any sealed files before recovery.

```json
{
  "requestId": "<new UUID>",
  "taskId": 1,
  "tier": "g1-pro-tier",
  "useG1Credits": false,
  "model": "gemini-4-neon",
  "effort": "low",
  "data": "text",
  "turns": 2,
  "expiresAt": 0
}
```

The example deliberately expires until updated. Choose one to four turns and an available level among low, medium, high and xhigh. An identical replay preserves the existing reservation. A separate grant is required for a retry even at the same level.

## Local OpenCode Workers

The [Stage 6D release](docs/reports/stage-6d-opencode-release.md#production-upgrade-and-native-connection) supports opt-in OpenCode Workers on schema 11. Ordinary Codex assignments need no OpenCode setup. The upgrade leaves OpenCode disabled. Before using the [installed runner](#manage-an-installed-runner), verify the chat's build, confirm the board and reviewer, and obtain separate authorization for provider access and spending.

The foreground runner uses the Apple Silicon Homebrew binary at `/opt/homebrew/bin/opencode`, its cached catalog at `~/.cache/opencode/models.json` and private loopback listeners. Tested with OpenCode 1.18.18. Supervise active work and [inspect uncertain outcomes](#recover-interrupted-work) before any retry.

### Disposable local OpenCode pilot

Use a separate board for scripted checks and development trials. The Stage 6C pilot supports text assignments and scoped edits in disposable Git worktrees. Recreate historical fixtures with `node dist/acp.js init`. Keep the pilot database and its reviewer IDs separate from the installed board.

### Replay without a provider account

Run `pnpm check`, then `node scripts/acp-replay.mjs`. The replay creates a temporary `board.sqlite`, enables one reviewer, starts real OpenCode with a scripted model transport, reconnects the reviewer during a turn and repeats a launch and follow-up. It reopens the database to check for one receipt and one decision, tests cancellation and cleans up. The regular suite uses simulated agents and needs no OpenCode installation.

Run `node scripts/acp-worktrees.mjs` to exercise two simultaneous OpenCode processes, denied operations, a stalled final turn and review of both patches. The default uses scripted responses. Only with explicit provider authorization, supply `MINIMAX_API_KEY` privately to `node scripts/acp-worktrees.mjs --live`. This sends two synthetic coding assignments to MiniMax M3 with a limit of six requests each. Both modes create their own temporary repository and board.

Run `node scripts/acp-mixed.mjs` to rehearse a Medium checkpoint, a reviewed High retry and verified integration with a simulated Codex peer. This uses real OpenCode processes and scripted provider responses. It checks both the candidate and the disposable source, then retires the worktrees.

Run `node scripts/acp-installed.mjs` to install the candidate in a temporary project. It compares the pin and all three build IDs, checks the tool catalog and offline views, then starts the packaged runner and exercises the scoped Worker server. A scripted provider holds one turn open during reviewer reconnect and another until cancellation. The test checks the receipt and restart, removes the installation and confirms the original pin is unchanged.

For the [mixed Desktop trial](docs/reports/stage-6c-opencode.md#mixed-local-trial), obtain authorization for the two Desktop chats and two Flash attempts before using `--live`. Supply `MINIMAX_API_KEY` privately only to `node scripts/acp-mixed.mjs --live`. The driver prints a temporary client path. Run `node <client> claim` in the Worker chat and `node <client> assign` in the reviewer chat. The Worker calls `submit` with its quoted JSON. The reviewer calls `wait`, checks the checkpoint and uses `retry` with a quoted reason naming the missing field. After a second `wait`, inspect the two current files and receipts, run `verify` and use `accept` with the verified digest only if satisfied. All actions use the same client. This same-user fixture has fixed tasks, a six-request cap per Flash attempt and a fifteen-minute timeout.

### Choose a MiniMax credential source

The foreground runner reads `MINIMAX_API_KEY` by default. Supply it privately to that process only. To reuse the local OpenCode login for an authorized assignment, select `opencode` when starting the runner. For example, after [setting up the installed runner](#manage-an-installed-runner) and obtaining provider approval, run

```sh
COORDINATOR_MINIMAX_CREDENTIAL_SOURCE=opencode pnpm run runner start "$REVIEWER_ID" --once
```

The same prefix works with `node dist/acp.js run "$CODEX_THREAD_ID" --once` in development. You can save the non-secret selector in a dedicated runner shell with `export COORDINATOR_MINIMAX_CREDENTIAL_SOURCE=opencode`. Use `unset COORDINATOR_MINIMAX_CREDENTIAL_SOURCE` to restore the default.

The `opencode` source reads `~/.local/share/opencode/auth.json` once at startup and uses only `minimax.key` with `type` set to `api`. Keep the file private, owned by your account, and free of write access for other users. The runner rejects symlinks, missing or invalid entries and unknown sources. It never falls back to another source. Restart after rotating the key. Selecting a source grants no permission to send requests. The older OpenCode `--live` trials require their own environment key.

### MiniMax subscription only

When access is limited to included quota, use the candidate's `opencode-subscription` source. It requires exactly one private API entry with the subscription prefix in OpenCode's `minimax` or `minimax-coding-plan` slot. In 6H the metered `env` and `opencode` runner modes reject recognized plan keys. Use them only for separately authorized metered work. The older standalone live trial scripts do not perform the subscription check.

1. Check the [MiniMax console](https://platform.minimax.io/console/usage) for the account behind the saved key. Verify the plan includes the selected model and automatic Credit usage is **off** in Settings. If unavailable or unclear, stop. The [quota API](https://platform.minimax.io/docs/m-plan/usage-rules) exposes usage windows. It cannot verify that switch. [MiniMax's FAQ](https://platform.minimax.io/docs/m-plan/faq) explains overages.
2. Only after that check, include `"subscription":{"automaticCredits":"verified-off"}` in a new, short-lived [MiniMax approval](#approve-minimax-requests). This records the operator's verification and changes no account settings. Keep the original model, data, turn and request limits in force.
3. Use the following command for the approved disposable job. Keep the same explicit board and reviewer as for approval.

```sh
COORDINATOR_MINIMAX_CREDENTIAL_SOURCE=opencode-subscription pnpm run runner start "$REVIEWER_ID" --once
```

An incompatible source cannot take the job. The runner checks the general quota pool at startup and before each outbound model request. A missing, exhausted or unknown window stops delivery. Inspect the receipt and remaining reservations before recovery. No quota percentage guarantees the next call will fit. The provider's disabled Credit setting is essential. For a rehearsal without service calls, use `node scripts/acp-installed.mjs --subscription` after `pnpm check`.

### Manage an installed runner

Use these controls only in a project pinned to a runner-capable release. Set `COORDINATOR_DB` in both operator terminals to the absolute path of the intended existing board matching the installed schema. Use a disposable board for tests. Use the registered reviewer's UUID for `REVIEWER_ID`. Check status before changing access and match the board, project, reviewer and build. Submit assignments through the same project's pinned stdio server. Development assignments from `COORDINATOR_CANDIDATE=1` stay in their own queue.

| Operator command | Effect |
| --- | --- |
| `pnpm run runner status "$REVIEWER_ID"` | Show project, board, build, enablement, queued count, active run and OpenCode availability. |
| `pnpm run runner enable "$REVIEWER_ID"` | Enable this reviewer on the chosen board. Provider use requires separate authorization. |
| `pnpm run runner approve "$REVIEWER_ID" < approval.json` | Issue a [provider approval](#approve-minimax-requests) after creating the tasks. Save the returned approval ID. |
| `pnpm run runner budget "$REVIEWER_ID"` | Check the current approval, remaining limits and unconfirmed requests. Returns `null` when no approval exists. |
| `pnpm run runner revoke "$REVIEWER_ID" "$APPROVAL_ID"` | Stop queued and active work tied to this approval. Inspect receipts before recovery. |
| `pnpm run runner start "$REVIEWER_ID" --once` | Take at most one queued job in the foreground. Choose a [MiniMax credential source](#choose-a-minimax-credential-source). Omit `--once` only for an authorized continuous run. |
| `pnpm run runner stop "$REVIEWER_ID"` | From a second terminal, request shutdown. Check status until stopped. Queued assignments remain available. |
| `pnpm run runner disable "$REVIEWER_ID"` | Revoke the board grant and cancel queued sends as well as active work. |

Only one installed runner can own a reviewer queue at a time. A changed pin causes the old runner to exit. An expired lease leaves uncertain work for inspection. Check the run, attempt and any saved receipt before [recovery](#recover-interrupted-work). Starting a runner again only delivers queued jobs for its own project and build. No login job is installed. Use the scripted rehearsal above for checks without provider access.

### Approve MiniMax requests

Only the local operator can issue an approval. Create the tasks first and inspect their data. Each approval covers one reviewer on one board and runner queue. Installed queues also require the same project and build. Keep keys out of policy files and the repository. The following example generates a ten-minute policy for two existing synthetic tasks. Replace the IDs, limits and model settings with the authorized scope before using it.

```sh
node -e 'console.log(JSON.stringify({
  provider: "minimax", model: "minimax/MiniMax-M3.1-Flash",
  efforts: ["medium", "high"], taskIds: [1, 2],
  data: "text", followUps: false, expiresAt: Date.now() + 600000,
  requests: 6, inputBytes: 1000000, outputTokens: 24576
}))' | pnpm run runner approve "$REVIEWER_ID"
```

- Use `["none"]` with `minimax/MiniMax-M3`. For Flash, select an approved effort explicitly on the initial launch. A reviewed retry inherits its effort and consumes the same allowance. Delegated effort ranges still apply.
- Text includes titles, criteria, attempt instructions, OpenCode context, tool definitions and exchanges. `followUps` permits additional reviewer messages when true. Only include approved text. The relay cannot recognize sensitive material pasted into a task.
- For worktrees, replace `"text"` with an object such as `{"base":"0123456789abcdef0123456789abcdef01234567","paths":["alpha.mjs"]}`. Use the actual Git commit. The approval also captures the configured source root. Each launch can expose the contents of its assigned subset of these paths. Text assignments remain permitted.
- `expiresAt` is Unix time in milliseconds. Revoke the current approval by ID before issuing another, even after expiry or exhaustion. A replacement never reauthorizes an old run. Disabling a reviewer revokes all their approvals on that board.
- Every outbound request, including a tool continuation, reserves one request, the UTF-8 byte length of its JSON body and its requested maximum output capped at 4,096 tokens. The full reservation must fit. Unused output allowance stays spent. The limits survive restart and apply across all listed tasks and attempts. They do not bound the provider invoice or measure input tokens.
- `get_worker_status` returns `provider.remaining`, `provider.state`, `provider.unconfirmed` and `providerDenial`. Unconfirmed means the runner has no record of a clean HTTP response ending. Even a confirmed response leaves billing unknown. Turn `tokens` are optional usage reported by the harness. On denial, check the reason and the original receipt. Ask the operator to review the scope or remaining allowance before a new attempt. Never replay an uncertain send automatically.

Development uses `node dist/acp.js approve`, `budget` and `revoke` with the same arguments and an explicit disposable database. It uses a separate queue from installed launches.

### Retry a local Worker after review

Inspect the report, sealed changes and `get_worker_status` separately. A sealed file alone leaves the assignment open. For a specific gap in a terminal report, use `review_result` with `decision: "requeue"`, the reviewer's `note` and a supported `nextEffort`. Review alone sends nothing.

When authorized, call `launch_worker` again with the same task, a fresh request UUID, a compatible model and the intended workspace scope. Omit `effort` to inherit the reviewed choice. Use optional `instructions` to explain what to correct on this attempt. MiniMax receives these instructions alongside the original title and criteria. The private review note stays on the board. A new worktree starts at the supplied base, so describe the complete desired result. Keep the previous report for comparison and integrate only the current successful attempts.

### Assign scoped worktrees

Initialize a fresh ACP database with this build. Older text-only pilot fixtures lack the workspace fields. Set `COORDINATOR_WORKSPACE_ROOT` to the same absolute, trusted disposable Git repository on the candidate reviewer server and each runner. Keep the reviewer's ID and database consistent. For each launch, include the exact current commit and permitted relative file names in `workspace`. Replace the IDs and base in this example.

```json
{
  "taskId": 1,
  "requestId": "b8c09172-1e7b-43a9-98c4-6fb6669ab2a0",
  "model": "minimax/MiniMax-M3",
  "workspace": {
    "base": "0123456789abcdef0123456789abcdef01234567",
    "paths": ["alpha.mjs"]
  }
}
```

For two concurrent development jobs, start two development runners with `--once` against the same reviewer queue. Each development runner reserves a different attempt and provisions its own detached worktree. An installed runner processes its queue serially. OpenCode runs in a separate empty directory. It can read assigned text and submit a single final patch through MCP. File contents can reach the provider. Keep secrets out of all trial data. The adapter gives no shell or general filesystem tools to the model.

When ready to report, the OpenCode Worker can include `report` with `summary` and `evidence` in `submit_changes`. A returned `messageId` confirms delivery. If submitting only the files, the Worker still needs to report separately. After an uncertain response, inspect both records before retrying.

Use `inspect_workspace` with `includeContents: true` to compare each sealed patch with the assignment and report. Check `get_worker_status` before cleanup. If a terminal report is committed but the turn stalls, `report_grace_elapsed` indicates that the runner ended the trailing exchange after five seconds. The reviewer still decides whether to accept. Retire stopped worktrees with `cleanup_workspace` after inspection.

### Run an authorized synthetic assignment

Use a fresh shell in this project after building. With operator authorization, the following commands create a private pilot database and a synthetic reviewer, approve two requests for ten minutes and queue one job. The candidate flag selects the working build for these calls only.

```sh
export COORDINATOR_DB="$(node dist/acp.js init)"
export CODEX_THREAD_ID="$(node -p 'crypto.randomUUID()')"
export COORDINATOR_CANDIDATE=1
node scripts/call.mjs register_session '{"label":"Pilot reviewer"}'
node dist/acp.js enable "$CODEX_THREAD_ID"
node scripts/call.mjs create_task '{"title":"Addition","criteria":"Sum 4, 6 and 8. Report the total and evidence."}'
node -e 'console.log(JSON.stringify({
  provider:"minimax", model:"minimax/MiniMax-M3", efforts:["none"], taskIds:[1],
  data:"text", followUps:false, expiresAt:Date.now()+600000,
  requests:2, inputBytes:500000, outputTokens:8192
}))' | node dist/acp.js approve "$CODEX_THREAD_ID"
run_id="$(node -p 'crypto.randomUUID()')"
node scripts/call.mjs launch_worker "{\"taskId\":1,\"requestId\":\"$run_id\",\"model\":\"minimax/MiniMax-M3\"}"
node scripts/call.mjs get_worker_status "{\"runId\":\"$run_id\"}"
```

Use task 1 only on that fresh board. Save the returned run ID. To inspect from another shell, use the same project, database, reviewer ID and candidate flag. Choose a [MiniMax credential source](#choose-a-minimax-credential-source) for the foreground runner. With provider authorization, run `node dist/acp.js run "$CODEX_THREAD_ID" --once` in that environment. The title, criteria, OpenCode context, follow-ups and tool exchanges can reach MiniMax and incur charges. Use synthetic data. The runner takes one queued job for this reviewer. Omit `--once` only when authorized to process subsequent jobs serially. Interrupt the foreground process with Ctrl+C.

| Reviewer tool | How to use it |
| --- | --- |
| `launch_worker` | Supply a queued task ID, fresh request UUID and model. This creates the assignment and queues its first turn. For M3 use the default or `none`. For `minimax/MiniMax-M3.1-Flash` choose a supported effort within any delegated range. |
| `get_worker_status` | Pass `runId` to compare session, settings, activity, turns and receipt with task state. The reviewer can recover the run ID from `inspect_attempt`. Retry a lost launch with the original arguments. |
| `send_worker_message` | On an idle session with no pending turn or terminal report, pass `runId`, a new `requestId` UUID and `message`. Reuse that request ID and text on retry. Use normal inbox review for completed or failed work. |
| `stop_worker` | Pass `runId` to revoke further reporting and request cancellation. Wait for shutdown and inspect any committed receipt. A stop leaves the task decision with the reviewer. |

Only a trusted local operator should run `enable`, `disable`, `approve` or `revoke`. These commands require an explicit absolute `COORDINATOR_DB`, an existing database matching the build's schema and a registered reviewer. Each grant persists for that reviewer on that database. Provider use requires separate authorization. No MCP tool can enable a reviewer.

Use `node dist/acp.js disable "$CODEX_THREAD_ID"` to revoke access. It cancels queued sends and requests shutdown of active runs. Inspect status and receipts before recovery. Revocation cannot recall a request already sent. Re-enabling a reviewer leaves stopped attempts stopped.

An interrupted lease cannot establish that a process stopped. Inspect OpenCode, the runner and any external effects before [supervised recovery](#recover-interrupted-work). Use `cancel_task` for an unwanted open task once stopped. Never relaunch an uncertain turn blindly. Remove only your disposable board and temporary profile after checking cleanup. Close pilot shells before returning to regular Desktop work.

## Installed cloud Worker gateway

**Installed, off by default.** [Stage 6E](docs/reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) verified the 6E release with a private cloud Worker on a disposable board. The [6H upgrade](docs/reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery) checked both catalogs locally. Remote discovery on 6H remains unverified. The live board remains local. Choose a dedicated production key and private app and agree on the permitted data before connecting it. Starting Desktop or upgrading the project never starts a tunnel.

### Run the local rehearsal

From the development checkout, run `pnpm check` and then `node scripts/cloud-installed.mjs`. The [rehearsal](scripts/cloud-installed.mjs) creates its own installation, temporary board, test account keys and Git repository. It exercises the packaged Desktop server over stdio, the OAuth endpoint over loopback HTTP, the private endpoint over a Unix socket and a local stand-in for the tunnel client. The test needs local TCP and Unix sockets. It requires no private app, paid chat, actual runtime key or OAuth provider.

### Choose a release and verify the catalog

For an authorized test installation, use its checkout and an explicit absolute `COORDINATOR_DB` pointing to an initialized disposable **ordinary** board. Use a registered local reviewer UUID. The [older pilot](#disposable-cloud-worker-pilot) has its own database and entry point.

- Run `pnpm run cloud catalog private` for private mode or `pnpm run cloud catalog oauth` for OAuth (the default). This reads the selected release without opening a board. Compare its ID and seven definitions with the connection. The [cloud allowlist](scripts/cloud-tools.json) is independent of Desktop.
- On upgrade the installer compares full contracts, including input schemas, descriptions, annotations and OAuth metadata. A new or changed contract requires a refresh. The result describes the local release only. A matching local catalog cannot establish what a remote chat has cached.
- After authorized startup, use [OpenAI's private connection refresh procedure](https://developers.openai.com/plugins/deploy/connect-chatgpt). Check the metadata in ChatGPT and test a new authorized Worker. Expect only `register_session`, `claim_task`, `update_progress`, `report_blocker`, `submit_changes`, `complete_task` and `fail_task`. Stop if an unexpected tool appears. A marker-only connection is still the earlier test app.

### Account and tunnel settings

Keep configuration outside Git in an operator-owned regular file writable only by that account. For either tunnel mode, use a dedicated [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) and an absolute path to an operator-owned runtime key file with mode 0600. The launcher runs `~/.local/bin/tunnel-client` with a minimal environment. Keep the key out of the configuration, board and prompts.

**Private mode for a single trusted operator.** Use a private custom MCP connection with no app-level authentication. Set the tunnel ID and key file path in this example.

```json
{
  "mode": "private",
  "tunnel": {
    "id": "tunnel_REPLACE_ME",
    "keyFile": "/absolute/path/to/private-runtime-key"
  }
}
```

Private mode requires `start`, rejects an `account` setting and serves the Worker endpoint over a private Unix socket. The client adds a per-run secret to forwarded requests. This checks the local transport only. Anyone with access to the connection, session metadata and proof could replay an active grant. Keep the app unshared, verify the challenge in the assigned thread and revoke promptly. Revisit account authentication before sharing or hosting.

**OAuth mode.** Omit `mode` or set it to `oauth`. Use an OAuth connection with the following public verification values. For `rehearse`, omit `tunnel`. For `start`, add the top-level `tunnel` object shown above.

The local rehearsal uses a provisional signed access token profile. Before a real connection, confirm that the provider can issue a scoped access token for the MCP resource reached through the tunnel. Verify discovery, account identity, key rotation, token lifetime and the exact audience using the actual connection. This gateway verifies access tokens. The provider handles sign-in and token issuance.

The example is illustrative and cannot authenticate a user.

```json
{
  "account": {
    "issuer": "https://issuer.example.invalid",
    "resource": "https://resource.example.invalid/mcp",
    "subject": "expected-account-subject",
    "jwks": {
      "keys": [{ "kty": "RSA", "kid": "key-id", "n": "public-modulus", "e": "AQAB" }]
    }
  }
}
```

The verifier requires RS256, a matching public key ID, `at+jwt`, issuer, audience, subject, issue and expiry times, and the `coordinator.worker` scope. Supply only public keys. Rotate pins by restarting with the reviewed configuration. Stop the gateway to invalidate grants immediately. The local verifier has no online revocation check.

### Operate one reviewer gateway

Run from the selected project. Use the same board path and reviewer in both operator terminals. Choose one foreground mode. The status command talks to its local Unix socket.

| Command | Effect |
| --- | --- |
| `pnpm run cloud rehearse "$REVIEWER_ID" "$CONFIG"` | Serve an authenticated loopback endpoint without a tunnel. |
| `pnpm run cloud start "$REVIEWER_ID" "$CONFIG"` | Start the gateway and its dedicated tunnel client. |
| `pnpm run cloud status "$REVIEWER_ID"` | Inspect the build, catalog ID, authentication mode, readiness and OAuth endpoint if applicable. A tunnel must pass both health probes. |
| `pnpm run cloud approve "$REVIEWER_ID" "$WORKER_ID" "$ATTEMPT_ID" "$CHALLENGE"` | Bind a fresh registration to the checked Worker and its current attempt for 15 minutes. |
| `pnpm run cloud revoke "$REVIEWER_ID" "$ATTEMPT_ID"` | Remove the current grant. Inspect the actual Worker before recovery. |
| `pnpm run cloud stop "$REVIEWER_ID"` | Request shutdown. Confirm the foreground process exits. Ctrl+C also requests shutdown. |

1. Confirm the board, build, authentication mode, private connection and approved data scope. Check the account for OAuth. For private mode confirm the app is unshared. Obtain direct authorization for Desktop or cloud chats and messages. Check the new Worker's exposed tool definitions. Use its actual thread UUID for `assign_task`. Keep the Desktop pairing code local. For managed edits prepare `cloud_sandbox` with exact paths and base **before approval**.
2. Have the Worker use the catalog literal from its own `register_session` schema. A stale or missing literal must trigger a refresh and new chat check. Never supply a replacement literal in a prompt. Match the returned public challenge in that exact thread, then approve locally within five minutes. The private proof stays with the Worker.
3. The Worker claims once and uses the same session and proof for protected calls. The reviewer checks submissions and evidence through Desktop. After expiry, interruption or restart inspect the attempt, receipt and side effects before fresh approval. A running attempt resumes without a second claim. Revocation removes board access and leaves the cloud chat running.
4. Revoke finished grants and stop the gateway before changing the pin. Verify exit and reconcile unfinished assignments. A changed pin or failed tunnel closes access. Never treat a disconnected client as proof that the Worker stopped. Keep any recovery of a stale control socket local to the verified board and confirm there is no active gateway first.

## Disposable cloud Worker pilot

[Stage 5A](docs/reports/stage-5a.md) uses the existing local reviewer and a separate [stdio entry point](src/cloud.ts) from the working copy. [Stage 5B](docs/reports/stage-5b.md) extends that setup to two Workers. The adapter supports only a disposable pilot board. The installed Desktop server and HTTP preview remain separate. Use a dedicated private test app with synthetic data. The proof travels in native tool results and arguments and can appear in tool traces. Keep production boards and secrets out of this trial.

1. Run `pnpm check`. In a dedicated shell in the project root, initialize the trial and check that the command printed an absolute path to a fresh `pilot.sqlite`. Keep that shell scoped to this board.

   ```sh
   export COORDINATOR_DB="$(node dist/cloud.js init)"
   test -f "$COORDINATOR_DB" || exit 1
   export CODEX_THREAD_ID="$(node -p 'crypto.randomUUID()')"
   node scripts/call.mjs register_session '{"label":"Trial reviewer"}'
   node scripts/call.mjs create_task '{"title":"Compare two runs","criteria":"Report the differences with supporting evidence."}'
   ```

2. Configure one private [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) stdio child to run `node /absolute/path/to/coordinator/dist/cloud.js serve` with the same absolute `COORDINATOR_DB`. Use absolute executable paths and a minimal child environment. Keep the tunnel runtime key with the tunnel client. Connect the custom MCP app and refresh its tools. Verify the original six [pilot actions](docs/reports/stage-5a.md#tool-coverage) and the new seventh action, `submit_changes`, before assigning managed work.
3. With direct user authorization, launch one Worker from an empty directory in a repository-free environment using `codex exec --cloud --env ENVIRONMENT_ID --skip-git-repo-check --json "Wait for assignment"`. Save the returned thread ID and verify it in Desktop. Use the local reviewer’s `assign_task` on the pilot board with that Worker ID, task ID and label. Keep the returned Desktop pairing code private. The cloud Worker uses a different registration flow.
4. Ask the assigned chat to call the connected app’s `register_session` once, retain the proof privately and return only its challenge. Confirm a successful native call in that exact thread. Within five minutes approve the challenge locally, substituting the recorded IDs and challenge.

   ```sh
   node dist/cloud.js approve "$CODEX_THREAD_ID" WORKER_UUID ATTEMPT_ID CHALLENGE_UUID
   ```

5. Ask the same chat to call `claim_task` with its proof and attempt ID, check the reviewer, and use those arguments on subsequent actions. Read `get_inbox` through the local reviewer, resolve any blocker and verify the evidence before `review_result`. If delivery is uncertain, check `inspect_attempt` for the receipt. A new registration and approval are necessary after a server restart or 15 minutes. Reconcile existing work before resuming.
6. Stop the test client, restore any temporary app configuration and close the dedicated shell. Keep the trial database private. Use a fresh database for each run.

### Repeat the two-Worker trial

Use the same pilot database for the Coordinator, Orchestrator and tunnel child. In step 1 replace the direct task with `delegate_objective` targeting a fresh authorized local Orchestrator chat. The Orchestrator uses its own assigned `CODEX_THREAD_ID` with `scripts/call.mjs`, registers, claims the objective and creates two independent tasks. Keep all pilot calls on the explicit database path. A chat's default native connection can point at the live board.

Repeat steps 3–5 with separate cloud threads, sharing the same stdio adapter. The Orchestrator approves each challenge with its own reviewer UUID. Match the challenge to the actual registration in each thread before approval. Only a chat with direct user authorization may deliver prompts. For the [timing exercise](docs/reports/stage-5b.md#assignment-and-results), hold the second dataset’s end times until the Orchestrator receives the blocker. Verify both child reports and the integrated objective before cleanup.

### Prepare a repository Worker

Use a private development environment with this repository mounted at `/workspace/orchestrator`, Node 24, pnpm 11.25.0 and package manager domains enabled. Leave VPN and secrets unset. Run these commands in the trusted setup checkout.

```sh
node scripts/cloud-worker.mjs prepare
node scripts/cloud-worker.mjs verify
git status --short
```

Preparation runs a frozen install and the full check before recording the toolchain and dependency inputs under `node_modules`. Publish the prepared environment for future chats after checking the results and clean status. Rebuild it after changing the toolchain, manifest, lockfile or workspace settings. A Worker that fails verification should stop before assignment.

From a clean local checkout at the published commit, run `node scripts/cloud-worker.mjs prompt test/example.test.mjs` with the approved new test path. Review the text and include it with the private pilot app reference in the **initial** authorized launch message. Use the repository environment in step 3 above. Check each fresh Worker's actual commit, tree, status, readiness and tool list before assigning. Follow steps 4–6 and [review the returned edits](docs/architectur.md#isolate-edits-and-integrate-the-result). This template covers one new test per Worker. A prompt cannot enforce filesystem isolation or override platform approval rules.

The saved machine may still have the commit used during preparation. The default prompt stops on a mismatch. For this public repository, if the current target is already published and a sandbox refresh is authorized, generate the prompt with `--refresh-from FULL_SNAPSHOT_SHA`. Use the verified 40-character ID of the old clean snapshot. The prompt permits one fetch of the exact target from `https://github.com/larshelg/orchestrator.git` and a detached checkout after checking both IDs. It still requires matching dependency inputs. Rebuild the environment if those inputs changed. Keep the default for private repositories.

### Repeat the manual 5D procedure

For new work use [managed workspaces](#managed-workspaces). The procedure below reproduces the earlier trial.

1. Record the published commit and tree with `git rev-parse HEAD 'HEAD^{tree}'`. Assign one path per Worker. For each local Worker and for integration, choose a separate unused absolute directory and run the following from the main checkout.

   ```sh
   git worktree add --detach "$DIRECTORY" "$BASE_COMMIT"
   (cd "$DIRECTORY" && pnpm install --frozen-lockfile)
   ```

   For local projects without Git, make independent copies of the same reviewed source snapshot. Compare file digests before editing and retain the original snapshot for integration. The cloud launch script requires Git.

2. Use one [disposable pilot](#disposable-cloud-worker-pilot) database. Start each local Worker in its own directory. Use its own thread identity and the original checkout’s pinned client for board calls, for example `COORDINATOR_DB="$PILOT_DB" node "$REVIEWER_ROOT/scripts/call.mjs" get_inbox '{}'`. Pass the database path explicitly to every local participant and the tunnel child. Keep local database paths and credentials out of cloud prompts.
3. Launch the [cloud Worker](#prepare-a-repository-worker). Verify the same clean commit and tree on both sides. Assign each Worker through the same Orchestrator. Local Workers register against the explicit pilot. Cloud Workers use the challenge and approval steps above. Both report the attempt, owned path, hash, Git status and checks.
4. [Review and combine](docs/architectur.md#isolate-edits-and-integrate-the-result) in the integration directory. Preserve unrelated changes and verify prior hashes before adding files. If interrupted, [verify the stopped attempt](#recover-interrupted-work) and transfer reviewed partial work into a fresh checkout under a new attempt. Run `pnpm check` after each integration. Remove only the trial worktrees with `git worktree remove "$DIRECTORY"` once all writers have stopped and all changes have been accounted for.

## Local development

- `pnpm run dev` opens Skybridge DevTools on the printed local port. HTTP uses a separate in-memory preview database. Desktop sessions share the database under `~/.local/share/coordinator/<project-hash>/board.sqlite`. The project pin keeps this location consistent across installs. The pair, dispatch, status and call scripts follow the pin. Direct development processes can use an absolute `COORDINATOR_DB` for isolated tests.
- `pnpm run call get_inbox '{}'` runs a fresh stdio MCP client from a Codex shell using its `CODEX_THREAD_ID`. It can diagnose a stale catalog and run tools, but cannot render a native chat card or prove which version an existing chat loaded.
- `pnpm lint` runs Biome on the files selected in [biome.json](biome.json). Experimental checks for unhandled promises, misused promises and unsafe property access report warnings. `pnpm typecheck` runs the TypeScript compiler.
- `pnpm format` writes formatting changes across the configured files. For a scoped edit, run `pnpm exec biome format --write src/cli.ts` with your own file paths. Run `pnpm check` before integrating changes.

This is a trusted, single-user local setup. Pairing scopes normal operations. Local processes with the user's filesystem permissions can read the database. Avoid storing secrets in reports. Desktop thread creation and messaging stay under the user's control.
