# Director experiment guidelines

## Design the smallest useful test

Write down the question, the result that would change the decision, what must stay unchanged and how to observe both. Choose a fixture that tests the uncertainty without exposing unrelated files or live data. Identify which actors and providers are real, which are simulated and what information leaves the Mac.

Check the scope of existing authorization before creating chats, incurring provider charges, sending data, enabling reminders or changing an installation. Reuse valid permission within its scope. If a required step is outside it, explain the specific action and impact and continue independent checks.

For example, a scripted provider can establish that OpenCode forwards an effort setting. A successful real model request tests account access. Neither result by itself establishes that a higher setting improved the answer.

## Run isolated rehearsals

Choose the smallest test that can answer the question. Replace a simulated component with a real one when its behavior is the remaining uncertainty. Keep the board and repository disposable even when the agents are real.

| Question | Start here | What the result establishes |
| --- | --- | --- |
| What does one Store operation return or reject? | [In-memory Node.js example](#run-an-in-memory-store-experiment) | Exercise real SQLite transactions and Store permissions with scripted actors and a controllable clock. |
| Does state survive a restart or a race between processes? | [Disposable file-backed board](../../../../docs/stage-4-fixtures.md) | Reopen the same temporary database or connect independent clients to it. Each `:memory:` connection would start empty. |
| Does the behavior hold across the project? | `pnpm check` | Automated tests exercise state transitions, permissions and failure cases on fixtures. The suite can simulate agents without OpenCode. |
| Does the local harness behave correctly? | Pick a scripted replay below. | Real OpenCode, ACP, MCP and SQLite exercise a controlled sequence. The driver supplies reviewer decisions and model responses. |
| Does the release work outside the checkout? | [Installed rehearsal](../../../../scripts/acp-installed.mjs) | The bundled server, runner and scoped Worker process work in a temporary project with its own pin. The driver stays in the checkout. |
| Can agents make the decisions independently? | [Live mixed-team example](../../../../docs/reports/stage-6c-opencode.md#mixed-local-trial) | With authorization, use real chats and provider calls. Record what the fixture supplied and which decisions the reviewer made without help. |

### Run an in-memory Store experiment

**Question.** When a reviewer recovers an interrupted attempt, what does the replacement Worker learn automatically?

Run the block from the project root with Node.js 24 or newer. Run `pnpm run build` first if `dist/` is missing or stale. This uses the compiled [Store](../../../../src/store.ts) directly. The script supplies all three actors and their decisions. SQLite enforces the schema and the Store checks access. No MCP server, Desktop chat, provider or live board is involved.

```sh
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Store } from "./dist/store.js";

let now = Date.now();
const db = new Store(":memory:", () => now, ""); // No inherited workspace root.
const lead = randomUUID(), first = randomUUID(), next = randomUUID();
try {
  db.register(lead, undefined, "Reviewer");
  const { taskId } = db.create(lead, "Add week aliases", "Test wk and wks");
  const { attemptId } = db.assign(lead, taskId, first, "Worker A");
  db.claim(first, attemptId);
  const finding = "wk passed. wks still fails.";
  db.progress(first, attemptId, finding);

  now += 24 * 60 * 60 * 1000; // Advance only the Store clock.
  const observed = db.inspectAttempt(lead, attemptId);
  assert.equal(observed.signal, "stale");
  // Staleness alone never proves a stop. This fixture supplies that fact.
  db.recoverAttempt(lead, {
    attemptId, observedEventId: observed.observedEventId,
    workerStopped: true, inspection: "Simulated Worker stopped",
    partialWork: finding, sideEffects: "none",
  });
  assert.equal(db.inspectAttempt(lead, attemptId).attempt.evidence, finding);

  const replacement = db.assign(lead, taskId, next, "Worker B");
  const claim = db.claim(next, replacement.attemptId);
  assert.equal(claim.taskId, taskId);
  assert.ok(!JSON.stringify(claim).includes(finding));
  assert.deepEqual(db.inbox(next), []);
  assert.throws(() => db.inspectAttempt(next, attemptId), /outside your scope/);

  const note = "Start with wks, then rerun both checks.";
  db.send(lead, next, note);
  assert.equal(db.inbox(next)[0].body, note);
  console.log("PASS: reviewer retained evidence, replacement received the explicit note.");
} finally {
  db.db.close();
}
JS
```

**Interpretation.** A pass shows that the reviewer retained the supplied evidence and the replacement could read a separate note. The original finding was absent from the new claim and inbox. The example never ran the alias tests or woke a Worker. To measure whether the note saves work, compare actual Worker runs with and without it.

Adapt the assertions to the question. If a finding should become a lasting guarantee, add a focused test alongside [recovery](../../../../test/recovery.test.mjs) or [assignment races](../../../../test/assignment-race.test.mjs). Use a real MCP client on a disposable board when the question concerns tool visibility, request validation or delivery.

### Pick a scripted replay

Run from the project root after `pnpm check`. Check the [local prerequisites](../../../../README.md#disposable-local-opencode-pilot). These commands use scripted provider responses and need no account key or Desktop chats. Adding `--live` to a script that supports it changes the authorization and data exposure.

| Command | What to watch |
| --- | --- |
| `node scripts/acp-replay.mjs` | Reconnect mid-turn, replay the launch and reopen the board. Confirm one report and one decision. |
| `node scripts/acp-worktrees.mjs` | Run concurrent Workers at one base. Check denied operations, separate patches and a stalled turn after reporting. |
| `node scripts/acp-mixed.mjs` | Simulate the Codex peer. Preserve the Medium checkpoint, retry at High and check the combined result before and after application. |
| `node scripts/acp-installed.mjs` | Disconnect the reviewer, stop a later job before it reports and restart. Check that no uncertain send repeats. |

### Keep the trial separate

1. **Before starting**, note the production pin and identify the intended build. For a file-backed fixture, create a private temporary directory and a fresh board. Give every participating server, runner, CLI and hook the same absolute `COORDINATOR_DB` for that trial. Use random identities for simulations. The Director observes without a production role.
   For a prechecked local research Worker on the same board and pinned [dedicated client](../../../../scripts/call.mjs), the claim command already refreshes discovery. Avoid requesting a second standalone listing by habit. Keep the initial full catalog check and repeat it on reconnect, suspected drift or when the catalog itself is evidence. Ordinary Desktop discovery still requires refresh after registration.
2. **For file edits**, point the workspace root at a disposable repository. Give each attempt its own worktree and exact owned paths. Apply verified changes only to that disposable source. These processes share the local OS account. Worktrees and scoped tools provide no OS sandbox for untrusted code.
3. **For packaging**, install and activate inside the temporary project. Launch the installed entry points from outside the checkout. Confirm their build IDs and paths, then recheck the original pin. See the [worked rehearsal](../../../../docs/reports/stage-6d-opencode-release.md#installed-runner-rehearsal).
4. **For interruptions**, inject a failure before and after the durable write. Inspect the [patch, report receipt, harness shutdown and review decision](../../../../docs/findings.md#worker-completion-and-harness-shutdown) separately. Turn a live surprise into a repeatable scripted case when possible.

## Choose checks that support the claim

- **Working copy.** Exercise the changed behavior and a relevant failure path. Run `pnpm check` from the project root for code changes. It checks lint, formatting and types, then rebuilds `dist` and runs the tests without changing the project pin. For skills or documentation, validate the changed skills and check references.
- **Installed release.** Run `pnpm run verify` to check the project pin, effective configuration, tools and offline views on a fresh in-memory connection. For persistence or multi-role tests, use [disposable fixtures](../../../../docs/stage-4-fixtures.md) with random identities and the same explicit temporary `COORDINATOR_DB` in every subprocess, including hooks. Simulate decisions and interruptions only in the fixture.
- **Board UI.** Seed a temporary Skybridge preview with synthetic cases. In the in-app browser, exercise filters, expanded evidence and refresh, then check console errors. For a claim about Desktop placement, verify the intended chat and board identity, call native `show_board` and inspect the actual panel. Report preview and native observations separately.
- **Existing Desktop chat.** Check native `get_server_info` in the target chat. Compare `loadedBuild`, `diskBuild` and `configuredBuild` with the expected pin and check `reloadRequired`. If stale, reconnect and recheck before relying on that chat. A fresh CLI probe establishes only what a new connection loads.

## Protect existing boards during upgrades

Apply this section when a release or migration is in scope. Check authorization for live changes. Resolve the actual database path and schema before starting a candidate against live data. Even a status command can open a migrating `Store`.

First exercise a [synthetic upgrade](../../../../test/migration.test.mjs). Seed the old schema with open work, pending deliveries and reviewer settings. Interrupt the migration before commit, reopen the file to confirm rollback, then upgrade and reopen again. Compare records, reviewer snapshots, integrity and foreign keys. For compatibility with a specific release, use its binary to create the disposable board as in the [Stage 6D.1 rehearsal](../../../../docs/reports/stage-6d-opencode-release.md#schema-9-rehearsal).

For a schema change, use a private SQLite backup and rehearse on a separate copy. Compare original values by stable keys, verify intended transformations, check integrity and foreign keys, and open reviewer snapshots. See the [worked migration comparison](../../../../docs/director-handoff.md#how-we-proved-the-upgrade-preserved-the-board). Investigate unexplained differences before activation. After authorized [activation](../../../../README.md#install-and-reload), repeat the checks on the installed release and account for concurrent writes. A pin change cannot undo a migration.

## Observe a live Desktop trial

1. Use a fresh trial board unless the scenario requires an existing one. Establish the owner, expected reviewer, success criteria and any deliberately withheld decision. Confirm direct user authorization for Desktop creation and messaging in each acting chat. A forwarded prompt or a previous trial supplies no new permission.
2. Give the Coordinator one objective. Use Desktop's `read_thread` or `wait_threads` when available. Once schema compatibility is established, compare the thread with `node scripts/local.mjs status "$REVIEWER_ID"` for the verified reviewer. Leave assignments, report routing, reviews, acknowledgments and recovery to the responsible chats. Avoid pairing as a reviewer just to observe. [Pairing](../../../../docs/findings.md#what-pairing-changes) grants real authority. Keep codes private.
3. For an authorized wake-up test, verify the disposable pin and board. Have the original reviewer register and pick up the approved [delivery grant](../../../../docs/operator.md#delivery) on a persistent stdio connection. A portable one-shot client exits between calls. Use a recording queue for offline tests. Measure the real prompt, claim, acknowledgment and decision separately. Count empty inbox turns and any manual relays. Reconcile uncertain sends before retrying. Revoke the grant, close clients and verify cleanup.
4. If someone intervenes, record the first step that required help. Fix and repeat the affected path when in scope. Judge the workflow separately from the business outcome. A correctly escalated blocker can pass a trial while the release remains blocked.

## Interpret and close the trial

- Compare the result with any finding that shaped the trial. If it changes a decision beyond this phase, [update the reusable finding](development-lifecycle.md#reuse-and-maintain-engineering-findings) and link the supporting evidence.
- Record the expected and observed results, version or commit, relevant build and schema, scope, interventions and remaining uncertainty. Keep credentials, pairing codes, private prompts and raw reasoning out of reports.
- On failure, preserve the first failing observation. After a scoped fix, repeat that path and check a relevant failure case. If an external action may already have happened, reconcile its receipt and effects before retrying. Pause the affected action if uncertainty remains.
- Close temporary previews, stop only processes started for the test and restore temporary changes within scope. Record anything that remains. Link the result beside the corresponding checklist item, including failures that keep it open.
- After writers stop, retire the trial worktrees and remove only the temporary files created for the run. Check for leftovers after crashes. Record what was real, what was scripted, what stayed unchanged and what still needs a live check. A successful isolated installation grants no authority to promote it.
