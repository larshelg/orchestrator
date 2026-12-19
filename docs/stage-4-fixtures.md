# Repeat the Stage 4 tests

Run each block separately from the project root with dependencies installed and Node.js 24 or newer. These examples reproduce the [Director's checks](director-handoff.md) with synthetic data. They do not need real thread IDs, live board access or a dispatcher.

## Installed release

Run `npm run verify` first. This check requires a project pin. It starts a fresh process for every call and overrides the database and thread identity on every invocation. It prints only the build and outcome. Never use a real Worker or live database with these simulated confirmations.

```sh
node --input-type=module <<'NODE'
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pinned } from "./scripts/installation.mjs"

const build = pinned()
assert.ok(build, "Missing installed release")
const dir = mkdtempSync(join(tmpdir(), "coordinator-recovery-"))
const db = join(dir, "fixture.sqlite")
const [lead, first, next] = [randomUUID(), randomUUID(), randomUUID()]
function run(id, args, input = "") {
  return spawnSync(process.execPath, args, {
    input, encoding: "utf8",
    env: { ...process.env, COORDINATOR_DB: db, CODEX_THREAD_ID: id }
  })
}
function call(id, name, args = {}) {
  const r = run(id, ["scripts/call.mjs", name, JSON.stringify(args)])
  if (r.status !== 0) throw Error("Call failed for " + name)
  return JSON.parse(r.stdout)
}
function assign(taskId, workerId, label) {
  const { attemptId } = call(lead, "assign_task", { taskId, workerId, label })
  call(workerId, "register_session", { label })
  call(workerId, "claim_task", { attemptId })
  return attemptId
}
try {
  const info = call(lead, "get_server_info")
  assert.equal(info.loadedBuild, build)
  assert.equal(info.reloadRequired, false)
  assert.equal(info.transport, "stdio")
  call(lead, "register_session", { label: "Fixture Coordinator" })
  const { taskId } = call(lead, "create_task", {
    title: "Draft", criteria: "Verify the saved draft"
  })
  const attemptId = assign(taskId, first, "First")
  call(first, "update_progress", { attemptId, detail: "Saved draft" })
  const hook = run(first, ["scripts/local.mjs", "stop-hook"], JSON.stringify({
    session_id: first, turn_id: "synthetic", hook_event_name: "Interrupt"
  }))
  assert.equal(hook.status, 0)
  const view = call(lead, "inspect_attempt", { attemptId })
  assert.equal(view.signal, "interrupted")
  const hold = call(lead, "recover_attempt", {
    attemptId, observedEventId: view.observedEventId, workerStopped: true,
    inspection: "Synthetic job ended", partialWork: "Saved draft",
    sideEffects: "uncertain"
  })
  assert.equal(hold.disposition, "escalated")
  call(lead, "resolve_recovery", {
    messageId: hold.messageId, decision: "requeue", safeToRetry: true,
    note: "Verified the fixture has no external effect"
  })
  const replacement = assign(taskId, next, "Replacement")
  assert.notEqual(replacement, attemptId)
  const late = run(first, ["scripts/call.mjs", "complete_task", JSON.stringify({
    attemptId, summary: "Late", evidence: "Old draft"
  })])
  assert.equal(late.status, 1)
  assert.match(late.stdout, /Superseded attempt/)
  // Discard the reply, then look up the committed receipt.
  call(next, "complete_task", {
    attemptId: replacement, summary: "Done", evidence: "Verified draft"
  })
  const { receipt } = call(next, "inspect_attempt", { attemptId: replacement })
  call(lead, "review_result", {
    messageId: receipt.messageId, decision: "accept", note: "Verified"
  })
  const board = call(lead, "show_board")
  assert.deepEqual(board.tasks.map(t => t.state), ["done"])
  assert.deepEqual(board.attempts.map(a => a.outcome), ["completed", "abandoned"])
  assert.equal(board.attempts[1].progress, "Saved draft")
  assert.equal(board.deliveries.length, 3)
  assert.ok(board.deliveries.every(d => d.state === "acknowledged"))
  console.log(build, "passed. One done task, two attempts, three acknowledgments.")
} finally {
  rmSync(dir, { recursive: true, force: true })
}
NODE
```

## Skybridge preview

This example copies only the files needed by the development server, links the existing dependencies and seeds the copy's HTTP-only in-memory store. It prepares task 2 in its final state so the [browser walkthrough](director-handoff.md#in-app-browser-walkthrough) can start immediately. The original trial made that transition through MCP. The preview runs current source, which can differ from the installed release.

```sh
(
  set -eu
  preview=$(mktemp -d /private/tmp/coordinator-preview.XXXXXXXX)
  echo "Temporary preview directory is $preview"
  cp -R src tsconfig.json vite.config.ts package.json "$preview/"
  ln -s "$PWD/node_modules" "$preview/node_modules"
  cd "$preview"
  node --input-type=module <<'NODE'
import { readFileSync, writeFileSync } from "node:fs"
const path = "src/server.ts"
const source = readFileSync(path, "utf8")
const marker = 'store.register(paired, undefined, "DevTools preview")' + ";"
if (source.split(marker).length !== 2) throw Error("Check HTTP preview setup")
const seed = `
    const lead = paired
    const names = ["Build client", "Run browser checks", "Check integration",
      "Finalize approval", "Verify reports", "Update screenshots", "Check deployment"]
    for (const title of names) {
      const { taskId } = store.create(lead, title, "Verify the result")
      const worker = "fixture-" + taskId
      const { attemptId } = store.assign(lead, taskId, worker, "Worker " + taskId)
      store.claim(worker, attemptId)
      store.progress(worker, attemptId, "Saved the first draft")
      if (taskId === 1) store.run("UPDATE tasks SET updated_at=updated_at-960000 WHERE id=?", taskId)
      if (taskId === 2) store.hook(worker, "turn", "Stop")
      if (taskId === 3) store.hook(worker, "turn", "Interrupt")
      if (taskId === 4) store.progress(worker, attemptId, "Waiting for release approval", true)
      if (taskId === 5) store.finish(worker, attemptId, "failed", "Failed check", "1 failing test")
      if ([2, 6, 7].includes(taskId)) {
        const view = store.inspectAttempt(lead, attemptId)
        const result = store.recoverAttempt(lead, {
          attemptId, observedEventId: view.observedEventId!, workerStopped: true,
          inspection: "Checked thread and output. No writers remain.",
          partialWork: "Saved draft and deployment log.",
          sideEffects: taskId === 6 ? "reconciled" : "uncertain"
        })
        if (taskId === 2) store.resolveRecovery(lead, result.messageId!, "requeue",
          "Checked browser logs. No duplicate action.", true)
      }
    }
`
writeFileSync(path, source.replace(marker, marker + seed))
NODE
  SKYBRIDGE_TELEMETRY_DISABLED=1 node_modules/.bin/skybridge dev --plain
)
```

Use the localhost URL printed by Skybridge and select `show_board`. Stop the server after checking the filters and evidence. The printed temporary directory can then be discarded. Its `node_modules` entry is a symlink to the project's dependencies.
