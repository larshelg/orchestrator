# Local Worker runbook

[Setup and verified workflow](../README.md)

## Local ACP adapters

The [installed 6H release](reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery) uses schema 13. Installation grants no provider access. Keep provider tests supervised on disposable boards. [Verify the connection](../README.md#install-and-reload) before using a previously open chat.

Select the same harness on the runner and reviewer requests. The catalog currently includes the following choices.

| Runner selection | Reviewer harness | Provider controls |
| --- | --- | --- |
| Default or `COORDINATOR_HARNESS=opencode` | `opencode` or omitted | [MiniMax request approval](local-workers.md#approve-minimax-requests), [explicit subscription source](local-workers.md#minimax-subscription-only) for included quota |
| `COORDINATOR_HARNESS=antigravity` | `antigravity` | [Gemini launch grant](local-workers.md#operator-controls-for-a-disposable-candidate) and personal Pro session with fallback off |

For a registered turn-based adapter, the operator can use `grant-turns` with its approved JSON on stdin or `revoke-turns` with the launch UUID after the reviewer UUID. Set the harness explicitly. Existing Gemini commands remain available. The runner probes availability without using a model credential for status. An idle runner may be serving another harness.

Inspect `get_worker_status` using the original harness and run ID. Match `route.provider`, `route.unit` and `route.billing` to the intended approval. Null billing means unavailable evidence. For request accounting, `lastExchange` shows the latest reservation and HTTP completion times in Unix milliseconds. With the v2 adapter, `streamStop` is 1 for a complete `message_stop` event, 0 for clean HTTP EOF without that event and null when the response end is unknown. Older builds counted the event name alone. A truncated stream stops further sends for that run. Inspect the attempt before arranging a replacement. `lastToolAt` is the most recent recorded successful scoped tool return. Confirm the seal, report and reviewer decision separately. See [shutdown and recovery](findings.md#worker-completion-and-harness-shutdown).

For development, follow [adding a harness](architectur.md#add-a-compatible-harness). Run `pnpm check` for the isolated adapter test. On a Mac with the [OpenCode prerequisites](local-workers.md#local-opencode-workers), `node scripts/acp-stalls.mjs` compares fragmented, truncated and delayed synthetic exchanges. `node scripts/acp-installed.mjs --subscription` checks the installed subscription route with simulated quota and model traffic. Neither command needs a user key. The live flags require separate authority and current account checks.

## Local Gemini pilot

The [Stage 6G](reports/stage-6g-gemini-antigravity.md) pilot continues in 6H. Antigravity stays off on the live board. Use only a separately authorized disposable board and synthetic data for the pilot.

The candidate checks the Google signature on `~/.local/bin/agy` 1.6.1 on Apple Silicon, personal Google AI Pro tier, model and thinking level. Use only the official CLI's existing personal sign-in. It creates a temporary profile with AI credit overages off. Missing sign-in, tier mismatch, changed profile or unavailable settings stop delivery. No key, model proxy or MiniMax credential is required. Task text, tool descriptions, results and assigned contents can reach Google. Only use a trusted local installation. The sandbox, hooks and worktrees provide no security boundary against malicious local software.

For the bounded arithmetic rehearsal, run `pnpm check` and then, with subscription authorization, `node scripts/gemini-installed.mjs --live`. It creates its own installation, board and scripted reviewer, launches a real Worker and checks one blocker, follow-up and acceptance. It removes the temporary project. A turn can trigger multiple internal requests. Reported tokens and remaining local turns do not establish billing.

### Operator controls for a disposable candidate

Use the same explicit absolute `COORDINATOR_DB`, installation and reviewer UUID in every process. Set `COORDINATOR_HARNESS=antigravity` for the Gemini runner and its status check. The default is opencode. One foreground process owns a reviewer queue at a time. Check both `harness` and `runnerHarness`. A queued job may be waiting for the operator to switch processes. Stop an idle runner before changing harnesses.

1. Confirm the isolated pin and the registered reviewer, then use `pnpm run runner enable "$REVIEWER_ID"` for the local ACP allowlist. This grants neither provider access nor spending authority.
2. After the reviewer creates a task, provide one JSON object on stdin to `pnpm run runner grant-gemini "$REVIEWER_ID"`. Replace the placeholders with real values. Set expiry in Unix milliseconds within the next hour. For file work set data to an object with the full Git base and exact paths matching the launch. Configure the same absolute workspace root for both processes.
3. Run `pnpm run runner status "$REVIEWER_ID"`, then `pnpm run runner start "$REVIEWER_ID" --once` in the foreground. Use the grant's request UUID for `launch_worker`. Check the [review procedure](../.agents/skills/coordinator-orchestrate/references/choose-worker.md#before-an-antigravity-launch). A new attempt needs a new grant.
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

The [Stage 6D release](reports/stage-6d-opencode-release.md#production-upgrade-and-native-connection) supports opt-in OpenCode Workers on schema 11. Ordinary Codex assignments need no OpenCode setup. The upgrade leaves OpenCode disabled. Before using the [installed runner](local-workers.md#manage-an-installed-runner), verify the chat's build, confirm the board and reviewer, and obtain separate authorization for provider access and spending.

The [v2 adapter](../src/opencode.ts) requires [the account-local installation](../README.md#local-worker-runbook) at `$HOME/.local/opencode-v2/bin/opencode` and macOS `/usr/bin/sandbox-exec`. The runner checks version 2.6.7 and `acp --help` before taking a job. The handshake must confirm the same version, model and effort. A missing command, another version or an unavailable network restriction stops delivery. There is no PATH lookup, Homebrew fallback or user model-cache prerequisite.

**Existing installations.** A board uses the runner in its pinned Coordinator build. The Stage 14 pin still requires Homebrew 1.18.18 at `/opt/homebrew/bin/opencode` and `~/.cache/opencode/models.json`. Leave both in place for that build. The [v2 rehearsal](reports/stage-16-event-driven-coordinator.md#166-opencode-2-qualification) used disposable installations. Supervise active work and [inspect uncertain outcomes](operator.md#recover-interrupted-work) before any retry.

### Disposable local OpenCode pilot

Use a separate board for scripted checks and development trials. The Stage 6C pilot supports text assignments and scoped edits in disposable Git worktrees. Recreate historical fixtures with `node dist/acp.js init`. Keep the pilot database and its reviewer IDs separate from the installed board.

### Replay without a provider account

Run `pnpm check`, then `node scripts/acp-replay.mjs`. The default is Medium. Pass `low`, `medium`, `high`, `xhigh` or `max` as the last argument to check a particular Flash level. The replay creates a temporary `board.sqlite`, enables one reviewer, starts real OpenCode with a scripted model transport, reconnects the reviewer during a turn and repeats a launch and follow-up. It reopens the database to check for one receipt and one decision, tests cancellation and cleans up. The regular suite uses simulated agents and needs no OpenCode installation.

Run `node scripts/acp-worktrees.mjs` to exercise two simultaneous OpenCode processes, denied operations, a stalled final turn and review of both patches. The default uses scripted responses. Only with explicit provider authorization, supply `MINIMAX_API_KEY` privately to `node scripts/acp-worktrees.mjs --live`. This sends two synthetic coding assignments to MiniMax M3 with a limit of six requests each. Both modes create their own temporary repository and board.

Run `node scripts/acp-mixed.mjs` to rehearse a Medium checkpoint, a reviewed High retry and verified integration with a simulated Codex peer. This uses real OpenCode processes and scripted provider responses. It checks both the candidate and the disposable source, then retires the worktrees.

Run `node scripts/acp-installed.mjs` to install the candidate in a temporary project. It compares the pin and all three build IDs, checks the tool catalog and offline views, then starts the packaged runner and exercises the scoped Worker server. A scripted provider holds one turn open during reviewer reconnect and another until cancellation. The test checks the receipt and restart, removes the installation and confirms the original pin is unchanged. Add `--subscription` to simulate the plan key and quota checks. This mode delays the first scripted reply for 15 seconds and checks that OpenCode sends it only once.

For the [mixed Desktop trial](reports/stage-6c-opencode.md#mixed-local-trial), obtain authorization for the two Desktop chats and two Flash attempts before using `--live`. Supply `MINIMAX_API_KEY` privately only to `node scripts/acp-mixed.mjs --live`. The driver prints a temporary client path. Run `node <client> claim` in the Worker chat and `node <client> assign` in the reviewer chat. The Worker calls `submit` with its quoted JSON. The reviewer calls `wait`, checks the checkpoint and uses `retry` with a quoted reason naming the missing field. After a second `wait`, inspect the two current files and receipts, run `verify` and use `accept` with the verified digest only if satisfied. All actions use the same client. This same-user fixture has fixed tasks, a six-request cap per Flash attempt and a fifteen-minute timeout.

### Choose a MiniMax credential source

The foreground runner reads `MINIMAX_API_KEY` by default. Supply it privately to that process only. To reuse the local OpenCode login for an authorized assignment, select `opencode` when starting the runner. For example, after [setting up the installed runner](local-workers.md#manage-an-installed-runner) and obtaining provider approval, run

```sh
COORDINATOR_MINIMAX_CREDENTIAL_SOURCE=opencode pnpm run runner start "$REVIEWER_ID" --once
```

The same prefix works with `node dist/acp.js run "$CODEX_THREAD_ID" --once` in development. You can save the non-secret selector in a dedicated runner shell with `export COORDINATOR_MINIMAX_CREDENTIAL_SOURCE=opencode`. Use `unset COORDINATOR_MINIMAX_CREDENTIAL_SOURCE` to restore the default.

The `opencode` source reads `~/.local/share/opencode/auth.json` once at startup and uses only `minimax.key` with `type` set to `api`. Keep the file private, owned by your account, and free of write access for other users. The runner rejects symlinks, missing or invalid entries and unknown sources. It never falls back to another source. Restart after rotating the key. Selecting a source grants no permission to send requests. The older OpenCode `--live` trials require their own environment key.

**Credential storage.** The `opencode` and `opencode-subscription` selectors still use the private `auth.json` file. [OpenCode v2](https://opencode.ai/docs/cli/providers/#storage) saves new and updated logins in its own SQLite database. Coordinator never reads that database. A v2-only login or a key rotated there will not populate or update the runner's file. Verify the selected source before a live run. Keep plan keys in subscription mode.

### MiniMax subscription only

When access is limited to included quota, use the candidate's `opencode-subscription` source. It requires exactly one private API entry with the subscription prefix in OpenCode's `minimax` or `minimax-coding-plan` slot. In 6H the metered `env` and `opencode` runner modes reject recognized plan keys. Use them only for separately authorized metered work. The older standalone live trial scripts do not perform the subscription check.

1. Check the [MiniMax console](https://platform.minimax.io/console/usage) for the account behind the saved key. Verify the plan includes the selected model and automatic Credit usage is **off** in Settings. If unavailable or unclear, stop. The [quota API](https://platform.minimax.io/docs/m-plan/usage-rules) exposes usage windows. It cannot verify that switch. [MiniMax's FAQ](https://platform.minimax.io/docs/m-plan/faq) explains overages.
2. Only after that check, include `"subscription":{"automaticCredits":"verified-off"}` in a new, short-lived [MiniMax approval](local-workers.md#approve-minimax-requests). This records the operator's verification and changes no account settings. Keep the original model, data, turn and request limits in force.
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
| `pnpm run runner approve "$REVIEWER_ID" < approval.json` | Issue a [provider approval](local-workers.md#approve-minimax-requests) after creating the tasks. Save the returned approval ID. |
| `pnpm run runner budget "$REVIEWER_ID"` | Check the current approval, remaining limits and unconfirmed requests. Returns `null` when no approval exists. |
| `pnpm run runner revoke "$REVIEWER_ID" "$APPROVAL_ID"` | Stop queued and active work tied to this approval. Inspect receipts before recovery. |
| `pnpm run runner start "$REVIEWER_ID" --once` | Take at most one queued job in the foreground. Choose a [MiniMax credential source](local-workers.md#choose-a-minimax-credential-source). Omit `--once` only for an authorized continuous run. |
| `pnpm run runner stop "$REVIEWER_ID"` | From a second terminal, request shutdown. Check status until stopped. Queued assignments remain available. |
| `pnpm run runner disable "$REVIEWER_ID"` | Revoke the board grant and cancel queued sends as well as active work. |

Only one installed runner can own a reviewer queue at a time. A changed pin causes the old runner to exit. An expired lease leaves uncertain work for inspection. Check the run, attempt and any saved receipt before [recovery](operator.md#recover-interrupted-work). Starting a runner again only delivers queued jobs for its own project and build. No login job is installed. Use the scripted rehearsal above for checks without provider access.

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

Use task 1 only on that fresh board. Save the returned run ID. To inspect from another shell, use the same project, database, reviewer ID and candidate flag. Choose a [MiniMax credential source](local-workers.md#choose-a-minimax-credential-source) for the foreground runner. With provider authorization, run `node dist/acp.js run "$CODEX_THREAD_ID" --once` in that environment. The title, criteria, OpenCode context, follow-ups and tool exchanges can reach MiniMax and incur charges. Use synthetic data. The runner takes one queued job for this reviewer. Omit `--once` only when authorized to process subsequent jobs serially. Interrupt the foreground process with Ctrl+C.

| Reviewer tool | How to use it |
| --- | --- |
| `launch_worker` | Supply a queued task ID, fresh request UUID and model. This creates the assignment and queues its first turn. For M3 use the default or `none`. For `minimax/MiniMax-M3.1-Flash` choose a supported effort within any delegated range. |
| `get_worker_status` | Pass `runId` to compare session, settings, activity, turns and receipt with task state. The reviewer can recover the run ID from `inspect_attempt`. Retry a lost launch with the original arguments. |
| `send_worker_message` | On an idle session with no pending turn or terminal report, pass `runId`, a new `requestId` UUID and `message`. Reuse that request ID and text on retry. Use normal inbox review for completed or failed work. |
| `stop_worker` | Pass `runId` to revoke further reporting and request cancellation. Wait for shutdown and inspect any committed receipt. A stop leaves the task decision with the reviewer. |

Only a trusted local operator should run `enable`, `disable`, `approve` or `revoke`. These commands require an explicit absolute `COORDINATOR_DB`, an existing database matching the build's schema and a registered reviewer. Each grant persists for that reviewer on that database. Provider use requires separate authorization. No MCP tool can enable a reviewer.

Use `node dist/acp.js disable "$CODEX_THREAD_ID"` to revoke access. It cancels queued sends and requests shutdown of active runs. Inspect status and receipts before recovery. Revocation cannot recall a request already sent. Re-enabling a reviewer leaves stopped attempts stopped.

An interrupted lease cannot establish that a process stopped. Inspect OpenCode, the runner and any external effects before [supervised recovery](operator.md#recover-interrupted-work). Use `cancel_task` for an unwanted open task once stopped. Never relaunch an uncertain turn blindly. Remove only your disposable board and temporary profile after checking cleanup. Close pilot shells before returning to regular Desktop work.
