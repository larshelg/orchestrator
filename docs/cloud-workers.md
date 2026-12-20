# Cloud Worker runbook

[Setup and verified workflow](../README.md)

## Installed cloud Worker gateway

**Installed, off by default.** [Stage 6E](reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) verified the 6E release with a private cloud Worker on a disposable board. The [6H upgrade](reports/stage-6h-acp-adapters.md#project-upgrade-and-recovery) checked both catalogs locally. Remote discovery on 6H remains unverified. The live board remains local. Choose a dedicated production key and private app and agree on the permitted data before connecting it. Starting Desktop or upgrading the project never starts a tunnel.

### Run the local rehearsal

From the development checkout, run `pnpm check` and then `node scripts/cloud-installed.mjs`. The [rehearsal](../scripts/cloud-installed.mjs) creates its own installation, temporary board, test account keys and Git repository. It exercises the packaged Desktop server over stdio, the OAuth endpoint over loopback HTTP, the private endpoint over a Unix socket and a local stand-in for the tunnel client. The test needs local TCP and Unix sockets. It requires no private app, paid chat, actual runtime key or OAuth provider.

### Choose a release and verify the catalog

For an authorized test installation, use its checkout and an explicit absolute `COORDINATOR_DB` pointing to an initialized disposable **ordinary** board. Use a registered local reviewer UUID. The [older pilot](cloud-workers.md#disposable-cloud-worker-pilot) has its own database and entry point.

- Run `pnpm run cloud catalog private` for private mode or `pnpm run cloud catalog oauth` for OAuth (the default). This reads the selected release without opening a board. Compare its ID and seven definitions with the connection. The [cloud allowlist](../scripts/cloud-tools.json) is independent of Desktop.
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

[Stage 5A](reports/stage-5a.md) uses the existing local reviewer and a separate [stdio entry point](../src/cloud.ts) from the working copy. [Stage 5B](reports/stage-5b.md) extends that setup to two Workers. The adapter supports only a disposable pilot board. The installed Desktop server and HTTP preview remain separate. Use a dedicated private test app with synthetic data. The proof travels in native tool results and arguments and can appear in tool traces. Keep production boards and secrets out of this trial.

1. Run `pnpm check`. In a dedicated shell in the project root, initialize the trial and check that the command printed an absolute path to a fresh `pilot.sqlite`. Keep that shell scoped to this board.

   ```sh
   export COORDINATOR_DB="$(node dist/cloud.js init)"
   test -f "$COORDINATOR_DB" || exit 1
   export CODEX_THREAD_ID="$(node -p 'crypto.randomUUID()')"
   node scripts/call.mjs register_session '{"label":"Trial reviewer"}'
   node scripts/call.mjs create_task '{"title":"Compare two runs","criteria":"Report the differences with supporting evidence."}'
   ```

2. Configure one private [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) stdio child to run `node /absolute/path/to/coordinator/dist/cloud.js serve` with the same absolute `COORDINATOR_DB`. Use absolute executable paths and a minimal child environment. Keep the tunnel runtime key with the tunnel client. Connect the custom MCP app and refresh its tools. Verify the original six [pilot actions](reports/stage-5a.md#tool-coverage) and the new seventh action, `submit_changes`, before assigning managed work.
3. With direct user authorization, launch one Worker from an empty directory in a repository-free environment using `codex exec --cloud --env ENVIRONMENT_ID --skip-git-repo-check --json "Wait for assignment"`. Save the returned thread ID and verify it in Desktop. Use the local reviewer’s `assign_task` on the pilot board with that Worker ID, task ID and label. Keep the returned Desktop pairing code private. The cloud Worker uses a different registration flow.
4. Ask the assigned chat to call the connected app’s `register_session` once, retain the proof privately and return only its challenge. Confirm a successful native call in that exact thread. Within five minutes approve the challenge locally, substituting the recorded IDs and challenge.

   ```sh
   node dist/cloud.js approve "$CODEX_THREAD_ID" WORKER_UUID ATTEMPT_ID CHALLENGE_UUID
   ```

5. Ask the same chat to call `claim_task` with its proof and attempt ID, check the reviewer, and use those arguments on subsequent actions. Read `get_inbox` through the local reviewer, resolve any blocker and verify the evidence before `review_result`. If delivery is uncertain, check `inspect_attempt` for the receipt. A new registration and approval are necessary after a server restart or 15 minutes. Reconcile existing work before resuming.
6. Stop the test client, restore any temporary app configuration and close the dedicated shell. Keep the trial database private. Use a fresh database for each run.

### Repeat the two-Worker trial

Use the same pilot database for the Coordinator, Orchestrator and tunnel child. In step 1 replace the direct task with `delegate_objective` targeting a fresh authorized local Orchestrator chat. The Orchestrator uses its own assigned `CODEX_THREAD_ID` with `scripts/call.mjs`, registers, claims the objective and creates two independent tasks. Keep all pilot calls on the explicit database path. A chat's default native connection can point at the live board.

Repeat steps 3–5 with separate cloud threads, sharing the same stdio adapter. The Orchestrator approves each challenge with its own reviewer UUID. Match the challenge to the actual registration in each thread before approval. Only a chat with direct user authorization may deliver prompts. For the [timing exercise](reports/stage-5b.md#assignment-and-results), hold the second dataset’s end times until the Orchestrator receives the blocker. Verify both child reports and the integrated objective before cleanup.

### Prepare a repository Worker

Use a private development environment with this repository mounted at `/workspace/orchestrator`, Node 24, pnpm 11.25.0 and package manager domains enabled. Leave VPN and secrets unset. Run these commands in the trusted setup checkout.

```sh
node scripts/cloud-worker.mjs prepare
node scripts/cloud-worker.mjs verify
git status --short
```

Preparation runs a frozen install and the full check before recording the toolchain and dependency inputs under `node_modules`. Publish the prepared environment for future chats after checking the results and clean status. Rebuild it after changing the toolchain, manifest, lockfile or workspace settings. A Worker that fails verification should stop before assignment.

From a clean local checkout at the published commit, run `node scripts/cloud-worker.mjs prompt test/example.test.mjs` with the approved new test path. Review the text and include it with the private pilot app reference in the **initial** authorized launch message. Use the repository environment in step 3 above. Check each fresh Worker's actual commit, tree, status, readiness and tool list before assigning. Follow steps 4–6 and [review the returned edits](architectur.md#isolate-edits-and-integrate-the-result). This template covers one new test per Worker. A prompt cannot enforce filesystem isolation or override platform approval rules.

The saved machine may still have the commit used during preparation. The default prompt stops on a mismatch. For this public repository, if the current target is already published and a sandbox refresh is authorized, generate the prompt with `--refresh-from FULL_SNAPSHOT_SHA`. Use the verified 40-character ID of the old clean snapshot. The prompt permits one fetch of the exact target from `https://github.com/larshelg/orchestrator.git` and a detached checkout after checking both IDs. It still requires matching dependency inputs. Rebuild the environment if those inputs changed. Keep the default for private repositories.

### Repeat the manual 5D procedure

For new work use [managed workspaces](operator.md#managed-workspaces). The procedure below reproduces the earlier trial.

1. Record the published commit and tree with `git rev-parse HEAD 'HEAD^{tree}'`. Assign one path per Worker. For each local Worker and for integration, choose a separate unused absolute directory and run the following from the main checkout.

   ```sh
   git worktree add --detach "$DIRECTORY" "$BASE_COMMIT"
   (cd "$DIRECTORY" && pnpm install --frozen-lockfile)
   ```

   For local projects without Git, make independent copies of the same reviewed source snapshot. Compare file digests before editing and retain the original snapshot for integration. The cloud launch script requires Git.

2. Use one [disposable pilot](cloud-workers.md#disposable-cloud-worker-pilot) database. Start each local Worker in its own directory. Use its own thread identity and the original checkout’s pinned client for board calls, for example `COORDINATOR_DB="$PILOT_DB" node "$REVIEWER_ROOT/scripts/call.mjs" get_inbox '{}'`. Pass the database path explicitly to every local participant and the tunnel child. Keep local database paths and credentials out of cloud prompts.
3. Launch the [cloud Worker](cloud-workers.md#prepare-a-repository-worker). Verify the same clean commit and tree on both sides. Assign each Worker through the same Orchestrator. Local Workers register against the explicit pilot. Cloud Workers use the challenge and approval steps above. Both report the attempt, owned path, hash, Git status and checks.
4. [Review and combine](architectur.md#isolate-edits-and-integrate-the-result) in the integration directory. Preserve unrelated changes and verify prior hashes before adding files. If interrupted, [verify the stopped attempt](operator.md#recover-interrupted-work) and transfer reviewed partial work into a fresh checkout under a new attempt. Run `pnpm check` after each integration. Remove only the trial worktrees with `git worktree remove "$DIRECTORY"` once all writers have stopped and all changes have been accounted for.
