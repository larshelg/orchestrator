// Stage 9.8. Run after building, with a known previous 6H package.
// Only the two verified bundles are read from outside the temporary project.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { connect } from "./acp-fixture.mjs";
import { boardCommand, checkBoard } from "./board.mjs";
import {
  activate,
  checkRelease,
  install,
  releaseDir,
} from "./installation.mjs";

const previous = process.argv[2];
const old = "357ee01efbb1";
if (!previous) throw Error("Supply the verified 6H release directory.");
checkRelease(previous, old);
const project = realpathSync(mkdtempSync(join(tmpdir(), "coord-operations-")));
const board = join(project, "trial.sqlite"),
  restore = join(project, "restore.sqlite");
const reviewer = randomUUID(),
  worker = randomUUID();
const clients = [];
async function drain() {
  while (clients.length) await clients.pop().close();
}
async function open(path, actor = reviewer) {
  const { compatible, build } = checkBoard(path, project);
  assert(compatible, "Incompatible board and release");
  return launch(path, actor, build);
}
// Exercise the real mismatched CLI only on this disposable board.
function rejectStatus(build) {
  const before = snapshot(board);
  const result = spawnSync(
    process.execPath,
    [join(releaseDir(build, project), "cli.mjs"), "status", reviewer],
    {
      cwd: project,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        HOME: project,
        COORDINATOR_DB: board,
        COORDINATOR_PROJECT_ROOT: project,
        COORDINATOR_BUILD: build,
        NODE_ENV: "production",
        SKYBRIDGE_TELEMETRY_DISABLED: "1",
      },
    },
  );
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /upgrade|schema|unsupported/i);
  assert.deepEqual(snapshot(board), before);
}
async function launch(path, actor, build) {
  const call = await connect(clients, path, actor, "", {
    project,
    build,
    server: join(releaseDir(build, project), "desktop.mjs"),
  });
  const info = await call("get_server_info");
  assert.equal(info.loadedBuild, build);
  assert.equal(info.configuredBuild, build);
  assert.equal(info.reloadRequired, false);
  return call;
}
// Compare every row, including reservations and unacknowledged deliveries.
// Restrict the SELECTs to tables from the two known synthetic schemas.
function snapshot(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("BEGIN");
    assert.equal(
      db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name",
      )
      .all();
    return Object.fromEntries(
      tables.map(({ name }) => {
        assert.match(name, /^\w+$/);
        return [name, db.prepare(`SELECT * FROM "${name}"`).all()];
      }),
    );
  } finally {
    db.close();
  }
}
try {
  install(previous, project);
  const current = install("dist", project);
  activate(old, process.execPath, project);
  const lead = await launch(board, reviewer, old);
  await lead("register_session");
  const task = await lead("create_task", {
    title: "Recovery drill",
    criteria: "One review",
  });
  const { attemptId } = await lead("assign_task", {
    ...task,
    workerId: worker,
    label: "Worker",
  });
  const work = await open(board, worker);
  await work("register_session");
  await work("claim_task", { attemptId });
  const { messageId } = await work("complete_task", {
    attemptId,
    summary: "Ready",
    evidence: "Synthetic receipt",
  });
  assert(statSync(`${board}-wal`).size > 0);
  const before = snapshot(board);
  const run = (op) => boardCommand([op, "13", current], board, project);
  const trial = run("rehearse");
  assert.deepEqual(snapshot(trial.backup), before);
  assert.deepEqual(snapshot(board), before);
  assert.equal(checkBoard(board, project).boardSchema, 13);
  assert.equal(checkBoard(trial.rehearsal, project).boardSchema, 16);
  await drain();
  activate(current, process.execPath, project);
  await assert.rejects(open(board), /Incompatible/);
  assert.equal(checkBoard(board, project).boardSchema, 13);
  rejectStatus(current);
  const migration = run("upgrade");
  assert.deepEqual(snapshot(migration.backup), before);
  const upgraded = snapshot(board);
  assert.deepEqual(upgraded, snapshot(trial.rehearsal));
  for (const [table, rows] of Object.entries(before))
    assert.deepEqual(upgraded[table], rows, table);
  const checkInbox = async (path) => {
    const call = await open(path);
    const { messages } = await call("get_inbox");
    assert.deepEqual(
      messages.map((m) => m.id),
      [messageId],
    );
    return call;
  };
  await checkInbox(board);
  await drain();
  // Roll back on a separate file, with no old or upgraded WAL sidecars.
  function rollback() {
    if (!isDeepStrictEqual(snapshot(board), upgraded))
      throw Error("Reconcile later writes before rollback.");
    copyFileSync(migration.backup, restore);
    assert.deepEqual(snapshot(restore), before);
    activate(old, process.execPath, project);
  }
  rollback();
  rejectStatus(old);
  await assert.rejects(open(board), /Incompatible/);
  assert.deepEqual(snapshot(restore), before);
  await checkInbox(restore);
  await drain();
  assert.deepEqual(snapshot(restore), before);
  activate(current, process.execPath, project);
  const resumed = await checkInbox(board);
  await resumed("review_result", {
    messageId,
    decision: "accept",
    note: "Verified",
  });
  await drain();
  const later = snapshot(board);
  assert.equal(later.deliveries[0].state, "acknowledged");
  assert.equal(later.messages[0].decision, "accept");
  assert.throws(rollback, /Reconcile later writes/);
  assert.equal(checkBoard(board, project).compatible, true);
  assert.deepEqual(snapshot(board), later);
  assert.deepEqual(snapshot(restore), before);
  console.log({
    old,
    current,
    originalTables: Object.keys(before).length,
    upgradedTables: Object.keys(upgraded).length,
    restoredPending: messageId,
    laterDecision: later.messages[0].decision,
  });
} finally {
  await drain();
  rmSync(project, { recursive: true, force: true });
}
