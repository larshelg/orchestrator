import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  statSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { boardCommand, checkBoard } from "../scripts/board.mjs";
import { activate, install } from "../scripts/installation.mjs";
import { dropOperational } from "../scripts/upgrade-fixture.mjs";
import { verificationFixture } from "../scripts/verification-fixture.mjs";
import { readBoard } from "../dist/board-page.js";
import { Store } from "../dist/store.js";
import { upgradeBoard } from "../dist/upgrade.js";
import { taskStates, assertTransition } from "../dist/task-state.js";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "board-87-")),
    file = join(dir, "test.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = new Store(file);
  const owner = randomUUID();
  db.register(owner, undefined, "Owner");
  function legacy() {
    db.db.exec(`${dropOperational}PRAGMA user_version=14`);
    db.db.close();
  }
  return { dir, file, owner, db, legacy };
}
function readonly(file, sql) {
  const reader = new DatabaseSync(file, { readOnly: true });
  try {
    return reader.prepare(sql).all();
  } finally {
    reader.close();
  }
}
function withoutHistory(db) {
  for (const name of ["one", "all"]) {
    const run = db[name].bind(db);
    db[name] = (sql, ...args) => {
      assert.doesNotMatch(sql, /\b(?:FROM|JOIN)\s+events\b/i);
      return run(sql, ...args);
    };
  }
}

test("every task state pair agrees in the application and SQLite", () => {
  const db = new Store(":memory:");
  try {
    db.register("lead", undefined, "Lead");
    const { taskId } = db.create("lead", "Task", "Check");
    // Reach each source through legal edges, then roll back the probe.
    const paths = {
      queued: [],
      assigned: ["assigned"],
      running: ["assigned", "running"],
      blocked: ["assigned", "running", "blocked"],
      review: ["assigned", "running", "review"],
      failed: ["assigned", "running", "failed"],
      done: ["assigned", "running", "review", "done"],
      cancelled: ["cancelled"],
    };
    const set = (state) =>
      db.run("UPDATE tasks SET state=? WHERE id=?", state, taskId);
    for (const from of taskStates) {
      for (const to of taskStates) {
        db.db.exec("SAVEPOINT edge");
        for (const step of paths[from]) set(step);
        const accepts = (fn) => {
          try {
            fn();
            return true;
          } catch (error) {
            assert.match(error.message, /Invalid task transition/);
            return false;
          }
        };
        assert.equal(
          accepts(() => assertTransition(from, to)),
          accepts(() => set(to)),
          `${from} to ${to}`,
        );
        db.db.exec("ROLLBACK TO edge; RELEASE edge");
      }
    }
    assert.throws(
      () =>
        db.run(
          "INSERT INTO tasks(owner,reviewer,title,criteria,state,updated_at) VALUES('lead','lead','skip','check','done',0)",
        ),
      /start queued/,
    );
  } finally {
    db.db.close();
  }
});

test("check, status, hooks and normal opens leave missing or mismatched boards alone", (t) => {
  const { dir, file, owner, legacy } = fixture(t);
  legacy();
  const invoke = (path, ...args) =>
    spawnSync(process.execPath, ["dist/cli.mjs", ...args], {
      env: { ...process.env, COORDINATOR_DB: path },
      input: JSON.stringify({
        hook_event_name: "Stop",
        session_id: owner,
        turn_id: "one",
      }),
      encoding: "utf8",
    });
  const missing = join(dir, "missing.db");
  assert.equal(checkBoard(missing, dir).boardSchema, null);
  assert.notEqual(invoke(missing, "status", owner).status, 0);
  assert(!existsSync(missing));
  const sql = "SELECT * FROM sqlite_schema ORDER BY name";
  const schema = readonly(file, sql);
  assert.throws(() => new Store(file), /Upgrade/);
  for (const command of [
    ["status", owner],
    ["status", owner, "--full"],
    ["stop-hook"],
  ]) {
    const run = invoke(file, ...command);
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /Upgrade/);
  }
  assert.deepEqual(readonly(file, sql), schema);
  assert.equal(checkBoard(file, dir).boardSchema, 14);
  const foreign = join(dir, "foreign.db");
  const unknown = new DatabaseSync(foreign);
  unknown.exec("CREATE TABLE other(id INTEGER)");
  unknown.close();
  assert.throws(() => new Store(foreign), /empty database/);
  assert.equal(checkBoard(foreign, dir).boardSchema, 0);
  const newer = new DatabaseSync(file);
  newer.exec("PRAGMA user_version=17");
  newer.close();
  assert.throws(() => new Store(file), /Unsupported/);
  assert.equal(checkBoard(file, dir).boardSchema, 17);
});

test("the packaged operator checks the pin, preserves committed WAL frames and rehearses before writing", (t) => {
  const { dir, file, owner, legacy } = fixture(t);
  legacy();
  const id = install("dist", dir);
  assert.throws(() => boardCommand(["upgrade", "14", id], file, dir), /pin/);
  const writer = new DatabaseSync(file);
  t.after(() => writer.close());
  writer.exec(
    "PRAGMA wal_autocheckpoint=0; UPDATE sessions SET label='Committed in WAL'",
  );
  assert(statSync(`${file}-wal`).size > 0);
  const run = (cmd) => boardCommand([cmd, "14", id], file, dir);
  const result = run("rehearse");
  assert.equal(result.applied, false);
  assert.equal(checkBoard(file, dir).boardSchema, 14);
  assert.equal(checkBoard(result.backup, dir).boardSchema, 14);
  assert.equal(checkBoard(result.rehearsal, dir).boardSchema, 16);
  assert.equal(
    readonly(result.backup, "SELECT label FROM sessions")[0].label,
    "Committed in WAL",
  );
  assert.equal(statSync(result.backup).mode & 0o077, 0);
  activate(id, process.execPath, dir);
  assert.equal(checkBoard(file, dir).compatible, false);
  assert.throws(
    () => boardCommand(["upgrade", "14", "000000000000"], file, dir),
    /pin/,
  );
  const applied = run("upgrade");
  assert(applied.applied);
  assert.notEqual(result.backup, applied.backup);
  assert(checkBoard(file, dir).compatible);
  const updated = new Store(file, Date.now, "", "readonly");
  try {
    assert.equal(updated.reviewer(owner).label, "Committed in WAL");
    assert.throws(
      () => updated.create(owner, "Forbidden", "Read only"),
      /readonly/,
    );
  } finally {
    updated.db.close();
  }
  assert.equal(checkBoard(applied.backup, dir).boardSchema, 14);
});

test("backfill preserves review scopes, hook deduplication, revoked routes and recovery counts", async (t) => {
  const { dir, file, owner, db, legacy } = fixture(t);
  const lead = "team",
    gate = db.delegate(owner, "Plan", "scope", "check", lead, "Review");
  db.claim(lead, gate.attemptId);
  const { taskId } = db.create(lead, "Quiet", "Tests");
  const recovery = (attemptId) => ({
    attemptId,
    workerStopped: true,
    inspection: "checked",
    partialWork: "none",
    sideEffects: "none",
  });
  for (const worker of ["first", "second"]) {
    const { attemptId } = db.assign(lead, taskId, worker, worker);
    const observedEventId = db.inspectAttempt(lead, attemptId).observedEventId;
    db.recoverAttempt(lead, { ...recovery(attemptId), observedEventId });
  }
  const { attemptId } = db.assign(lead, taskId, "third", "Third");
  db.claim("third", attemptId);
  db.hook("third", "unique", "Interrupt");
  const observed = db.inspectAttempt(lead, attemptId);
  const remote = db.create(owner, "Remote", "private");
  const remoteId = db.assign(owner, remote.taskId, "remote", "Cloud").attemptId;
  db.event(owner, remote.taskId, remoteId, "cloud_approved", "Approved");
  db.event(owner, remote.taskId, remoteId, "cloud_revoked", "Revoked");
  db.event(owner, null, attemptId, "unrelated", "Skip");
  for (let n = 0; n < 13; n++) db.create(owner, "Noise", "Check");
  const snapshot = (s, id) => ({ ...s.board(id), asOf: 0, inbox: s.inbox(id) });
  const before = [snapshot(db, owner), snapshot(db, lead)];
  const history = db.all("SELECT * FROM events ORDER BY id");
  legacy();
  await upgradeBoard(file, 14, true, () => {});
  assert.equal(checkBoard(file, dir).boardSchema, 16);
  const s = new Store(file);
  t.after(() => s.db.close());
  assert.deepEqual([snapshot(s, owner), snapshot(s, lead)], before);
  assert.deepEqual(s.all("SELECT * FROM events ORDER BY id"), history);
  withoutHistory(s);
  assert.deepEqual(s.inspectAttempt(lead, attemptId), observed);
  assert.equal(s.cloudAttempt(remoteId), true);
  assert.equal(
    s.one("SELECT approved FROM cloud_routes WHERE attempt_id=?", remoteId)
      .approved,
    0,
  );
  assert.throws(() => s.claim("remote", remoteId), /cloud connection/);
  s.hook("third", "unique", "Interrupt");
  assert.deepEqual(s.inbox(lead), before[1].inbox);
  const pending = readBoard(s, lead, { section: "tasks", filter: "inspect" });
  assert.equal(pending.tasks[0].recoverySignal, "interrupted");
  assert.equal(pending.tasks[0].recoveriesRemaining, 0);
  assert.equal(
    s.recoverAttempt(lead, {
      ...recovery(attemptId),
      observedEventId: observed.observedEventId,
    }).disposition,
    "escalated",
  );
  assert.equal(
    readBoard(s, owner, { section: "tasks", filter: "inspect" }).tasks[0]
      .recoverySignal,
    "recovery_hold",
  );
});

test("verified receipts survive backfill and a newer run invalidates them without scanning history", async (t) => {
  const f = verificationFixture();
  t.after(f.close);
  await f.verify("pass");
  f.db.db.exec(`${dropOperational}PRAGMA user_version=14`);
  await upgradeBoard(f.board, 14, true, () => {});
  withoutHistory(f.db);
  assert.equal(f.ws.verified(f.id), true);
  f.db.event(f.owner, null, null, "verification_started", String(f.id));
  assert.equal(f.ws.verified(f.id), false);
});

test("writer drift and interruption during source backfill preserve the old schema and backup", async (t) => {
  const { dir, file, legacy } = fixture(t);
  legacy();
  await assert.rejects(
    upgradeBoard(file, 13, true, () => {}),
    /source schema/,
  );
  let once = false;
  await assert.rejects(
    upgradeBoard(file, 14, true, () => {
      if (
        !once &&
        readdirSync(dir).some((n) => n.startsWith("board-upgrade-"))
      ) {
        once = true;
        const writer = new DatabaseSync(file);
        writer.exec("UPDATE sessions SET label='Concurrent'");
        writer.close();
      }
    }),
    /changed/,
  );
  assert.equal(checkBoard(file, dir).boardSchema, 14);
  const crash = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `
 import {DatabaseSync} from "node:sqlite";
 import {upgradeBoard} from "./dist/upgrade.js";
 const original=DatabaseSync.prototype.exec;
 let runs=0;
 DatabaseSync.prototype.exec=function(sql){
  const r=original.call(this,sql);
  if(sql.includes("CREATE TABLE attempt_activity")&&++runs===2&&this.isTransaction)process.exit(23);
  return r;
 };
 await upgradeBoard(process.argv[1],14,true,()=>{});
 `,
    file,
  ]);
  assert.equal(crash.status, 23);
  assert.equal(checkBoard(file, dir).boardSchema, 14);
  assert.equal(
    readonly(file, "SELECT label FROM sessions")[0].label,
    "Concurrent",
  );
  assert.equal(
    readonly(
      file,
      "SELECT name FROM sqlite_schema WHERE name='attempt_activity'",
    ).length,
    0,
  );
  assert.equal(
    readonly(file, "PRAGMA integrity_check")[0].integrity_check,
    "ok",
  );
  const snapshots = readdirSync(dir).filter((n) =>
    n.startsWith("board-upgrade-"),
  );
  assert.equal(snapshots.length, 2);
  for (const name of snapshots)
    assert.equal(
      checkBoard(join(dir, name, "backup.sqlite"), dir).boardSchema,
      14,
    );
  await upgradeBoard(file, 14, true, () => {});
  assert.equal(checkBoard(file, dir).boardSchema, 16);
});

test("a release change just before commit rolls back the schema and projections", async (t) => {
  const { dir, file, legacy } = fixture(t);
  legacy();
  const exec = DatabaseSync.prototype.exec;
  let backfills = 0;
  t.mock.method(DatabaseSync.prototype, "exec", function (sql) {
    const result = exec.call(this, sql);
    if (sql.includes("CREATE TABLE attempt_activity")) backfills++;
    return result;
  });
  await assert.rejects(
    upgradeBoard(file, 14, true, () => {
      if (backfills === 2) throw Error("Pin changed");
    }),
    /Pin changed/,
  );
  assert.equal(checkBoard(file, dir).boardSchema, 14);
  assert.equal(
    readonly(file, "SELECT name FROM sqlite_schema WHERE name='cloud_routes'")
      .length,
    0,
  );
});

test("a matching version cannot disguise an unrelated or incomplete board", (t) => {
  const { dir, file, db } = fixture(t);
  const build = install("dist", dir);
  activate(build, process.execPath, dir);
  assert.equal(checkBoard(file, dir).compatible, true);
  db.db.exec("DROP TRIGGER update_operational_state");
  db.db.close();
  const other = join(dir, "unrelated.sqlite");
  const foreign = new DatabaseSync(other);
  foreign.exec("CREATE TABLE other(id INTEGER); PRAGMA user_version=16;");
  foreign.close();
  for (const path of [file, other]) {
    const status = checkBoard(path, dir);
    assert.equal(status.boardSchema, status.pinnedSchema);
    assert(!status.recognized && !status.compatible);
    assert.throws(() => new Store(path), /Incomplete/);
  }
});
