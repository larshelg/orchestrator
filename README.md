# Coordinator

**Coordinator** is a local Skybridge MCP app. A **chat** is an independent Codex Desktop thread. One chat acts as the **board owner** (also called the Coordinator). It accepts the objective, assigns work and decides whether to apply the result. Workers return evidence through SQLite. An optional Orchestrator reviews delegated work.

Use Trusted mode only with trusted participants and code. Worktrees separate edits while sharing your OS account. Independently review changes before relying on them. See the [trust model](docs/architectur.md#trust-boundaries) for the limits of the Restricted and VM pilots.

In a registered reviewer chat, ask **“Show Mission Control”** for progress, decisions, assignments and recent activity. Ask **“Show board”** to inspect the evidence and delivery history. [Mission Control](docs/operator.md#mission-control) requires a build with both views.

On Stage 14 and later builds, ask a Director **“Show Mission Control for this Coordinator”** and identify the intended Coordinator chat. [Director observation](docs/operator.md#director-observation) grants a temporary overview without joining the board.

## Install and reload

Use Node.js 24+, the Codex CLI and the pnpm version pinned in [package.json](package.json). From the project root, build and test a development checkout with the first two commands. The last command lists verified builds without opening a board.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm run releases
```

For a **new board** in a trusted project, run `pnpm run connect` to install and pin the tested release for Desktop. Run `pnpm run verify` to probe it with an in-memory database. In the target chat, reconnect and call native `get_server_info`. Require matching loaded, disk and configured IDs with `reloadRequired: false`. [Workspace access](docs/operator.md#managed-workspaces) is a separate opt-in.

### Upgrade an existing board

Before updating an older checkout, [stop existing delivery jobs](docs/operator.md#background-reminders-on-macos). Run `pnpm run board check` before switching builds. Follow the [backup, rehearsal and recovery procedure](docs/operator.md#upgrade-an-existing-board) before connecting schema 16 to existing data. A code rollback alone cannot reverse a migration.

### Rehearse the foreground reviewer offline

After a build, run `SKYBRIDGE_TELEMETRY_DISABLED=1 node --test test/dot-installed.test.mjs`. This [scripted host](test/dot-installed.test.mjs) installs the candidate in a temporary project, starts the listener, checks a signed loopback wake and stops it. A separate temporary installation exercises Desktop with a recording queue. No project activation or cloud connection is needed.

- **Start.** Only the trusted host forks the verified release's `review.mjs` over private Node IPC. Set `NODE_ENV=test` for this child only, with the temporary `COORDINATOR_PROJECT_ROOT`, matching `COORDINATOR_BUILD` and absolute `COORDINATOR_DB` for an existing disposable request board. Leave Desktop and the gateway on their ordinary settings. Keep older senders away from trial boards.
- **Pair and check.** Follow the [host exchange](docs/architectur.md#foreground-reviewer-rehearsal). Confirm the challenge with the operator. Check the build and expect `subscribe` before watch verification. Health reports the last observed step. Signal after external writes and reconnects for fresh state. Inspect any unresolved send before retrying.
- **Stop.** Unsubscribe, disconnect the parent channel or send SIGTERM, then wait for exit and release of the board's `.review` directory. Revoke the request when retiring the trial. Verify no active grants, intact SQLite and empty foreign key checks before deleting disposable data.
- **Recover.** After a crash, confirm the old sender and writers stopped. Inspect the board and any uncertain receipt. Only then remove the abandoned empty reservation directory. Restart against the same verified release and board with fresh pairing and subscription. Respect the existing lease. Never replay a Worker launch on silence. A stale pin requires checking the selected release first.

## Run one project

The [verified rehearsal](docs/reports/stage-8-system-review.md#repeatability-results) used two local Workers on a disposable Git copy of `ms` 2.1.3. It requires no activation, cloud service or provider key. Use a trusted disposable Git root with a committed base. From the checked development root, set these values once and give each participating chat the same **absolute** paths through its local shell.

```sh
export COORDINATOR_DB="$(node dist/cloud.js init)"
export COORDINATOR_WORKSPACE_ROOT=/absolute/path/to/disposable-ms-copy
export COORDINATOR_CANDIDATE=1
```

1. Authorize the three Desktop chats, their exact edits and tests, delivery and any application to the copy. Start two Workers waiting without registering. Give the owner their IDs and one objective such as “Parse wk and wks like w, preserve formatting, and test both the aliases and existing behavior.”
2. For a development checkout use `node scripts/call.mjs TOOL 'JSON'` for the owner and `node scripts/call.mjs --worker TOOL 'JSON'` for Workers in their own chats. The owner registers first. These one-shot clients need manual delivery. Send the numbered assignments once after preparation, then ask the owner to check the inbox when reports arrive.

   For automatic delivery use a **pinned Stage 16 build**, the original reviewer's persistent Desktop connection and [the managed grant procedure](docs/operator.md#managed-desktop-delivery) on the same board. Leave the candidate client flag unset. After the owner registers and before assignment, run `pnpm run delivery allow "$COORDINATOR_ID" "$WORKER_A" "$WORKER_B"`. Register again, check for `delivery.mode` of `managed` and let the server queue prompts. Never combine automatic and manual delivery for an attempt.

3. The owner [preflights](docs/operator.md#repository-preflight) each file and assigns two tasks with local worktrees at the same base. Give one Worker `index.js`, the other `weeks.test.cjs`. On delivery each registers, claims, tests, stops writing, seals with `collect_changes` and submits evidence. Expect new alias tests to fail on the old parser.
4. On review, the owner inspects both submissions, prepares one integration and reviews the test code. Run `node dist/cli.mjs verify-integration ID -- node --test weeks.test.cjs` in the owner's shell. Only after a valid receipt, accept both reports and apply the verified digest within the agreed scope. Independently [replay the checks](docs/reports/stage-8-system-review.md#reproduce-the-external-check).
5. Confirm all writers have stopped. Retire both worktrees and the integration with `cleanup_workspace`, then revoke any automatic grant with `pnpm run delivery off "$COORDINATOR_ID"`. If delivery is uncertain, [inspect receipts](docs/operator.md#managed-desktop-delivery) before resending.

## Documentation

- [Board operations, recovery and verification](docs/operator.md) · [Local ACP and provider pilots](docs/local-workers.md) · [Cloud gateway and trials](docs/cloud-workers.md)
- [Specification](SPEC.md) · [Architecture](docs/architectur.md) · [Engineering findings](docs/findings.md)
- [Roadmap and reports](docs/roadmap.md) · [Director handoff](docs/director-handoff.md) · [Project roles](AGENTS.md)

<details>
<summary>Runbook index</summary>

### Board operations and verification

#### [Read a paged board](docs/operator.md#read-a-paged-board)
#### [Delegate a larger objective](docs/operator.md#delegate-a-larger-objective)
#### [Worker reasoning](docs/operator.md#worker-reasoning)
#### [Schedule dependent work](docs/operator.md#schedule-dependent-work)
#### [Recover interrupted work](docs/operator.md#recover-interrupted-work)
#### [Delivery](docs/operator.md#delivery)
#### [Managed Desktop delivery](docs/operator.md#managed-desktop-delivery)

[Automatic research delivery](docs/operator.md#automatic-research-delivery) requires an explicit research assignment and a grant for the named local Workers. The [Stage 16 release](docs/reports/stage-16-event-driven-coordinator.md#project-rollout) uses the open reviewer connection. Earlier releases use their own delivery instructions.

#### [Desktop tool discovery](docs/operator.md#desktop-tool-discovery)
#### [Background reminders on macOS](docs/operator.md#background-reminders-on-macos)
#### [Manual reminders](docs/operator.md#manual-reminders)
#### [Recover a missed reminder](docs/operator.md#recover-a-missed-reminder)
#### [Optional hooks](docs/operator.md#optional-hooks)
#### [Managed workspaces](docs/operator.md#managed-workspaces)
#### [Repository preflight](docs/operator.md#repository-preflight)
#### [Bounded verification](docs/operator.md#bounded-verification)
#### [Prepare the optional VM runtime](docs/operator.md#prepare-the-optional-vm-runtime)

### Local Worker runbook

For optional OpenCode Workers on Apple Silicon, this checkout uses [OpenCode 2.6.7](https://github.com/anomalyco/opencode/releases/tag/v2.6.7). Install the [official CLI](https://opencode.ai/docs/) under the runner's account and check it by its full path.

```sh
npm install --global --prefix "$HOME/.local/opencode-v2" @opencode/cli@2.6.7
"$HOME/.local/opencode-v2/bin/opencode" --version
```

Expect `opencode v2.6.7`. Leave PATH and Homebrew unchanged. Older pinned releases still use their original CLI. See [Worker prerequisites](docs/local-workers.md#local-opencode-workers) and [scripted verification](docs/local-workers.md#replay-without-a-provider-account) before enabling a runner.

#### [Local ACP adapters](docs/local-workers.md#local-acp-adapters)
#### [Local Gemini pilot](docs/local-workers.md#local-gemini-pilot)
#### [Operator controls for a disposable candidate](docs/local-workers.md#operator-controls-for-a-disposable-candidate)
#### [Local OpenCode Workers](docs/local-workers.md#local-opencode-workers)
#### [Disposable local OpenCode pilot](docs/local-workers.md#disposable-local-opencode-pilot)
#### [Replay without a provider account](docs/local-workers.md#replay-without-a-provider-account)
#### [Choose a MiniMax credential source](docs/local-workers.md#choose-a-minimax-credential-source)
#### [MiniMax subscription only](docs/local-workers.md#minimax-subscription-only)
#### [Manage an installed runner](docs/local-workers.md#manage-an-installed-runner)
#### [Approve MiniMax requests](docs/local-workers.md#approve-minimax-requests)
#### [Retry a local Worker after review](docs/local-workers.md#retry-a-local-worker-after-review)
#### [Assign scoped worktrees](docs/local-workers.md#assign-scoped-worktrees)
#### [Run an authorized synthetic assignment](docs/local-workers.md#run-an-authorized-synthetic-assignment)

### Cloud Worker runbook

#### [Installed cloud Worker gateway](docs/cloud-workers.md#installed-cloud-worker-gateway)
#### [Run the local rehearsal](docs/cloud-workers.md#run-the-local-rehearsal)
#### [Choose a release and verify the catalog](docs/cloud-workers.md#choose-a-release-and-verify-the-catalog)
#### [Account and tunnel settings](docs/cloud-workers.md#account-and-tunnel-settings)
#### [Operate one reviewer gateway](docs/cloud-workers.md#operate-one-reviewer-gateway)
#### [Disposable cloud Worker pilot](docs/cloud-workers.md#disposable-cloud-worker-pilot)
#### [Repeat the two-Worker trial](docs/cloud-workers.md#repeat-the-two-worker-trial)
#### [Prepare a repository Worker](docs/cloud-workers.md#prepare-a-repository-worker)
#### [Repeat the manual 5D procedure](docs/cloud-workers.md#repeat-the-manual-5d-procedure)

</details>

## Local development

- For the [concurrency rehearsal](docs/reports/stage-8-9-concurrency.md#clean-repeat-and-audit), run `node scripts/concurrency/audit.mjs` to check the saved results. After `pnpm check` in a committed Git root, `node scripts/concurrency/curve.mjs ABC 25 burst` runs a fresh comparison using temporary boards and simulated Workers. No installed service or provider is required.

- `pnpm run dev` opens Skybridge DevTools on the printed local port. HTTP uses a separate in-memory preview database. Desktop sessions share the database under `~/.local/share/coordinator/<project-hash>/board.sqlite`. The project pin keeps this location consistent across installs. The pair, dispatch, status and call scripts follow the pin. Direct development processes can use an absolute `COORDINATOR_DB` for isolated tests.
- `pnpm run call get_inbox '{}'` runs a fresh stdio MCP client from a Codex shell using its `CODEX_THREAD_ID`. It can diagnose a stale catalog and run tools, but cannot render a native chat card or prove which version an existing chat loaded.
- `pnpm lint` runs Biome on the files selected in [biome.json](biome.json). Experimental checks for unhandled promises, misused promises and unsafe property access report warnings. `pnpm typecheck` runs the TypeScript compiler.
- `pnpm format` writes formatting changes across the configured files. For a scoped edit, run `pnpm exec biome format --write src/cli.ts` with your own file paths. Run `pnpm check` before integrating changes.

This is a trusted, single-user local setup. Pairing scopes normal operations. Local processes with the user's filesystem permissions can read the database. Avoid storing secrets in reports. Desktop thread creation and messaging stay under the user's control.
