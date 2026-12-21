import { dropOperational } from "../scripts/upgrade-fixture.mjs";
import {
  dropProviderBudgets,
  fixtureApproval,
} from "../scripts/acp-fixture.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../dist/store.js";
import { openAcp } from "../dist/acp-worker.js";
import { execFileSync, spawnSync } from "node:child_process";

test("simultaneous first opens retry SQLITE_BUSY only during WAL setup", (t) => {
  const exec = DatabaseSync.prototype.exec;
  let calls = 0;
  t.mock.method(DatabaseSync.prototype, "exec", function (sql) {
    if (sql === "PRAGMA journal_mode=WAL;" && ++calls === 1)
      throw Object.assign(new Error("database is locked"), { errcode: 5 });
    return exec.call(this, sql);
  });
  const dir = mkdtempSync(join(tmpdir(), "coordinator-wal-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new Store(join(dir, "board.sqlite"));
  try {
    assert.equal(calls, 2);
    assert.equal(store.one("PRAGMA journal_mode").journal_mode, "wal");
    assert.equal(store.one("PRAGMA integrity_check").integrity_check, "ok");
  } finally {
    store.db.close();
  }
});

const dropLocalWorkers =
  dropOperational +
  dropProviderBudgets +
  `
DROP TABLE acp_runners;
DROP TRIGGER acp_scope;
DROP TABLE acp_turns;
DROP TABLE acp_runs;
DROP TABLE acp_reviewers;
`;
const dropReasoning =
  dropLocalWorkers +
  `
DROP TRIGGER require_worker_effort;
DROP INDEX one_worker_turn;
ALTER TABLE attempts DROP COLUMN requested_effort;
ALTER TABLE attempts DROP COLUMN observed_effort;
ALTER TABLE attempts DROP COLUMN observed_model;
ALTER TABLE attempts DROP COLUMN observed_turn;
ALTER TABLE attempts DROP COLUMN next_effort;
ALTER TABLE tasks DROP COLUMN effort_min;
ALTER TABLE tasks DROP COLUMN effort_max;
`;
const dropWorkspaces =
  dropReasoning +
  "DROP TRIGGER require_submission; DROP TABLE integrations; DROP TABLE submissions; DROP TABLE workspaces;";

for (const early of [true, false]) {
  test(`schema 6 upgrade preserves ${early ? "early" : "final"} workspace history`, (t) => {
    const folder = mkdtempSync(join(tmpdir(), "coord-schema6-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const file = join(folder, "board.sqlite");
    const seed = new Store(file, () => 1000);
    seed.register("lead", undefined, "Lead");
    const task = seed.create("lead", "Test", "Check");
    const { attemptId } = seed.assign("lead", task.taskId, "worker", "Worker");
    if (early)
      seed.db.exec(`
     ALTER TABLE workspaces DROP COLUMN manifest;
     DROP TABLE integrations;
     CREATE TABLE integrations (
       id INTEGER PRIMARY KEY, reviewer TEXT NOT NULL REFERENCES sessions(id),
       inputs TEXT NOT NULL, digest TEXT NOT NULL, patch TEXT NOT NULL,
       location TEXT UNIQUE NOT NULL, identity TEXT NOT NULL, verification TEXT,
       applied INTEGER, retired INTEGER, UNIQUE(reviewer,inputs,digest));
   `);
    seed.run(
      "INSERT INTO workspaces(attempt_id,kind,root,base,tree,paths) VALUES(?,'cloud_sandbox','root','base','tree','[]')",
      attemptId,
    );
    seed.db.exec(`
     INSERT INTO integrations VALUES(1,'lead','[1]','digest','[]','old','identity',NULL,NULL,42);
     PRAGMA user_version=6;`);
    const before = seed.board("lead");
    seed.db.exec(dropReasoning);
    seed.db.close();
    const db = new Store(file, () => 1000, undefined, {
      from: 6,
      check: () => {},
    });
    t.after(() => db.db.close());
    assert.deepEqual(db.board("lead"), before);
    assert.equal(db.one("SELECT manifest FROM workspaces").manifest, null);
    assert.equal(db.one("PRAGMA user_version").user_version, 16);
    db.db.exec(
      "INSERT INTO integrations VALUES(2,'lead','[1]','digest','[]','fresh','identity',NULL,NULL,NULL)",
    );
    assert.throws(
      () =>
        db.db.exec(
          "INSERT INTO integrations VALUES(3,'lead','[1]','digest','[]','extra','identity',NULL,NULL,NULL)",
        ),
      /UNIQUE/,
    );
    assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  });
}

test("an unpinned development process cannot migrate the implicit board", (t) => {
  const home = mkdtempSync(join(tmpdir(), "coord-legacy-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
   import {defaultPath} from "./dist/database.js";
   import {Store} from "./dist/store.js";
   import {DatabaseSync} from "node:sqlite";
   import assert from "node:assert/strict";
   assert.ok(defaultPath.startsWith(process.env.HOME+"/"));
   const s=new Store();
   s.db.exec("PRAGMA user_version=6");s.db.close();
   assert.throws(()=>new Store(),/pinned project release/);
   const check=new DatabaseSync(defaultPath,{readOnly:true});
   assert.equal(check.prepare("pragma user_version").get().user_version,6);
   check.close();
 `,
    ],
    { env: { HOME: home } },
  );
});

test("schema 5 preserves an open assignment, a pending receipt and existing identities", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "coordinator-v5-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "board.sqlite");
  const seed = new Store(file, () => 1000);
  seed.register("lead", undefined, "Lead");
  for (const who of ["a", "b"]) {
    const task = seed.create("lead", who, "test");
    const attempt = seed.assign("lead", task.taskId, who, who);
    seed.claim(who, attempt.attemptId);
    if (who === "a")
      seed.finish(who, attempt.attemptId, "completed", "ok", "checked");
  }
  const before = seed.board("lead");
  seed.db.exec(`${dropWorkspaces} PRAGMA user_version=5;`);
  seed.db.close();
  const reopened = new Store(file, () => 1000, undefined, {
    from: 5,
    check: () => {},
  });
  t.after(() => reopened.db.close());
  assert.deepEqual(reopened.board("lead"), before);
  assert.equal(reopened.one("pragma user_version").user_version, 16);
  assert.deepEqual(reopened.all("pragma foreign_key_check"), []);
});

// Restore the original CHECK and columns so upgrades run against the actual
// legacy attempt shape, including populated foreign keys.
const oldAttempts = `
${dropWorkspaces}
PRAGMA foreign_keys=OFF;
DROP TRIGGER protect_recovery;
DROP TRIGGER require_recovery_decision;
DROP INDEX attempt_history;
CREATE TABLE old_attempts(
 id INTEGER PRIMARY KEY,task_id INTEGER NOT NULL REFERENCES tasks(id),
 worker TEXT NOT NULL REFERENCES sessions(id),started_at INTEGER,ended_at INTEGER,
 progress TEXT,outcome TEXT CHECK(outcome IN ('completed','failed','cancelled')),
 evidence TEXT,summary TEXT);
INSERT INTO old_attempts SELECT id,task_id,worker,started_at,ended_at,progress,outcome,evidence,summary FROM attempts;
DROP TABLE attempts;
ALTER TABLE old_attempts RENAME TO attempts;
CREATE UNIQUE INDEX one_job_per_worker ON attempts(worker) WHERE ended_at IS NULL;
`;

// Build the legacy layout from a disposable direct board. Retain all six
// populated tables, including a pending report and an unused pairing hash.
test("schema 2 preserves direct assignments, reports and pairing across upgrade", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coordinator-upgrade-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "old.sqlite");
  const seed = new Store(file);
  seed.register("lead", undefined, "Lead");
  const task = seed.create("lead", "Old task", "Test");
  const { attemptId, pairingCode } = seed.assign(
    "lead",
    task.taskId,
    "worker",
    "Worker",
  );
  seed.claim("worker", attemptId);
  const { messageId } = seed.finish(
    "worker",
    attemptId,
    "completed",
    "Ready",
    "A passing check",
  );
  const before = seed.board("lead");
  seed.db.close();
  const legacy = new DatabaseSync(file);
  legacy.exec(oldAttempts);
  legacy.exec(`
 PRAGMA foreign_keys=OFF;
 DROP TRIGGER require_accepted_prerequisites;
 DROP TABLE task_dependencies;
 DROP TRIGGER require_reviewer;
 DROP INDEX one_objective_per_orchestrator;
 DROP INDEX objective_tasks;
 ALTER TABLE tasks DROP COLUMN scope;
 ALTER TABLE tasks DROP COLUMN orchestrator;
 ALTER TABLE tasks DROP COLUMN objective_id;
 ALTER TABLE tasks DROP COLUMN reviewer;
 CREATE TABLE old_sessions (
   id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('coordinator','worker')),
   owner TEXT NOT NULL REFERENCES sessions(id), label TEXT NOT NULL,
   pairing_hash TEXT UNIQUE, last_seen INTEGER NOT NULL, busy_until INTEGER);
 INSERT INTO old_sessions SELECT id,role,owner,label,pairing_hash,last_seen,busy_until FROM sessions;
 DROP TABLE sessions;
 ALTER TABLE old_sessions RENAME TO sessions;
 PRAGMA user_version=2;`);
  legacy.close();
  const db = new Store(file, undefined, undefined, {
    from: 2,
    check: () => {},
  });
  t.after(() => db.db.close());
  assert.equal(db.one("PRAGMA user_version").user_version, 16);
  assert.equal(db.one("PRAGMA foreign_keys").foreign_keys, 1);
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  const after = db.board("lead");
  assert.deepEqual({ ...after, asOf: before.asOf }, before);
  assert.equal(db.register(undefined, pairingCode, "").supervisor, "lead");
  db.acknowledge("lead", messageId, "accept", "Verified");
  assert.equal(db.board("lead").tasks[0].state, "done");
  db.delegate("lead", "Next", "Read only", "Check", "team", "Team");
  assert.equal(db.board("lead").orchestrators.length, 1);
});

test("schema 3 retains a delegated queue, then enforces new links after reconnect", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coordinator-readiness-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "v3.sqlite");
  const seed = new Store(file);
  seed.register("lead", undefined, "Lead");
  const obj = seed.delegate(
    "lead",
    "App",
    "Read only",
    "Checks",
    "team",
    "Team",
  );
  seed.claim("team", obj.attemptId);
  const first = seed.create("team", "Client", "Checks").taskId;
  const next = seed.create("team", "Integrate", "Checks").taskId;
  const before = seed.board("lead");
  seed.db.exec(oldAttempts);
  seed.db.exec(
    "DROP TRIGGER require_accepted_prerequisites; DROP TABLE task_dependencies; PRAGMA user_version=3;",
  );
  seed.db.close();

  const migrated = new Store(file, undefined, undefined, {
    from: 3,
    check: () => {},
  });
  assert.equal(migrated.one("PRAGMA user_version").user_version, 16);
  const after = migrated.board("lead");
  assert.deepEqual({ ...after, asOf: before.asOf }, before);
  migrated.setDependencies("team", next, [first]);
  migrated.db.close();

  const reopened = new Store(file);
  t.after(() => reopened.db.close());
  assert.deepEqual(reopened.board("team").readyTaskIds, [first]);
  assert.throws(
    () => reopened.assign("team", next, "worker", "Worker"),
    /Client/,
  );
  assert.deepEqual(reopened.all("PRAGMA foreign_key_check"), []);
});

test("schema 4 upgrades in-flight work and keeps stop evidence, dependencies and recovery receipts after restart", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coordinator-recover-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "v4.sqlite");
  const seed = new Store(file);
  seed.register("lead", undefined, "Lead");
  const { taskId } = seed.create("lead", "Build", "Check");
  const integration = seed.create("lead", "Integrate", "Verify", [taskId]);
  const { attemptId } = seed.assign("lead", taskId, "worker", "Worker");
  seed.claim("worker", attemptId);
  seed.progress("worker", attemptId, "Partial output");
  seed.hook("worker", "turn", "Stop");
  const before = seed.board("lead");
  seed.db.exec(`${oldAttempts}PRAGMA user_version=4;`);
  seed.db.close();
  const upgraded = new Store(file, undefined, undefined, {
    from: 4,
    check: () => {},
  });
  assert.equal(upgraded.one("PRAGMA user_version").user_version, 16);
  const after = upgraded.board("lead");
  assert.deepEqual({ ...after, asOf: before.asOf }, before);
  const { observedEventId } = upgraded.inspectAttempt("lead", attemptId);
  const recovery = {
    attemptId,
    observedEventId,
    workerStopped: true,
    inspection: "Thread ended",
    partialWork: "Checked diff",
    sideEffects: "uncertain",
  };
  const result = upgraded.recoverAttempt("lead", recovery);
  upgraded.db.close();
  const reopened = new Store(file);
  t.after(() => reopened.db.close());
  assert.deepEqual(reopened.recoverAttempt("lead", recovery), result);
  assert.equal(reopened.inbox("lead").length, 1);
  reopened.resolveRecovery(
    "lead",
    result.messageId,
    "requeue",
    "Checked effects",
    true,
  );
  assert.deepEqual(reopened.board("lead").readyTaskIds, [taskId]);
  assert.throws(
    () => reopened.assign("lead", integration.taskId, "other", "Other"),
    /Waiting/,
  );
  assert.deepEqual(reopened.all("PRAGMA foreign_key_check"), []);
  assert.equal(reopened.one("PRAGMA integrity_check").integrity_check, "ok");
});

test("schema 7 upgrades without inventing Worker settings or changing pending reviews", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coord-v7-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "board.sqlite");
  const seed = new Store(path, () => 1000);
  seed.register("owner", undefined, "Owner");
  const { taskId } = seed.create("owner", "Verify", "Read only");
  const { attemptId } = seed.assign("owner", taskId, "worker", "Worker");
  seed.claim("worker", attemptId);
  const { messageId } = seed.finish(
    "worker",
    attemptId,
    "completed",
    "Result",
    "Proof",
  );
  const before = seed.board("owner");
  seed.db.exec(`${dropReasoning}PRAGMA user_version=7;`);
  seed.db.close();
  const db = new Store(path, () => 1000, undefined, {
    from: 7,
    check: () => {},
  });
  t.after(() => db.db.close());
  assert.equal(db.one("PRAGMA user_version").user_version, 16);
  assert.deepEqual(db.board("owner"), before);
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  db.acknowledge("owner", messageId, "accept", "Verified");
});

test("schema 8 survives interrupted migration and reopens with unchanged Codex records and no OpenCode grants", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coord-v8-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "board.sqlite");
  const clock = () => 1000;
  const seed = new Store(path, clock);
  assert.equal(seed.one("PRAGMA user_version").user_version, 16);
  seed.register("lead", undefined, "Lead");
  const objective = seed.delegate(
    "lead",
    "Feature",
    "Scope",
    "Check",
    "team",
    "Team",
    { min: "medium", max: "high" },
  );
  seed.claim("team", objective.attemptId);
  for (const actor of ["lead", "team"]) {
    const { taskId } = seed.create(actor, "Deliver", "Check");
    const worker = `worker-${actor}`;
    const { attemptId } = seed.assign(actor, taskId, worker, worker, "medium");
    seed.claim(worker, attemptId);
    seed.recordWorkerSettings(actor, attemptId, {
      workerId: worker,
      turnId: `turn-${actor}`,
      model: "test",
      effort: "medium",
    });
    seed.finish(worker, attemptId, "completed", "Done", "Verified");
    seed.create(actor, "Follow-up", "Wait for acceptance", [taskId]);
  }
  const active = seed.create("lead", "Unfinished", "Keep running");
  const { attemptId } = seed.assign("lead", active.taskId, "active", "Active");
  seed.claim("active", attemptId);
  const views = (db) =>
    ["lead", "team"].map((id) => [db.board(id), db.inbox(id)]);
  const expected = views(seed);
  assert.equal(seed.all("SELECT * FROM deliveries").length, 2);
  seed.db.exec(`${dropLocalWorkers}PRAGMA user_version=8;`);
  const rows = (db) =>
    [
      "sessions",
      "tasks",
      "attempts",
      "messages",
      "deliveries",
      "events",
      "task_dependencies",
      "workspaces",
      "integrations",
      "submissions",
    ].map((table) => db.prepare(`SELECT * FROM ${table} ORDER BY 1,2`).all());
  const original = rows(seed.db);
  seed.db.close();
  assert.throws(() => openAcp(path), /Upgrade the board/);
  assert.throws(() => openAcp(join(dir, "missing.sqlite")), /existing board/);
  assert.throws(() => openAcp("board.sqlite"), /explicit absolute/);
  assert.throws(
    () => new DatabaseSync(join(dir, "missing.sqlite"), { readOnly: true }),
  );
  const check = new DatabaseSync(path, { readOnly: true });
  assert.equal(check.prepare("PRAGMA user_version").get().user_version, 8);
  check.close();

  // Abruptly exit after the new tables exist but before the migration commits.
  const crash = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `
    import { DatabaseSync } from "node:sqlite";
    import { Store } from "./dist/store.js";
    const exec=DatabaseSync.prototype.exec;
    DatabaseSync.prototype.exec=function(sql) {
      const result=exec.call(this,sql);
      if(sql.includes("CREATE TABLE acp_reviewers") && this.isTransaction) process.exit(23);
      return result;
    };
    new Store(process.argv[1],undefined,undefined,{from:8,check:()=>{}});
  `,
    path,
  ]);
  assert.equal(crash.status, 23);
  const legacy = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(legacy.prepare("PRAGMA user_version").get().user_version, 8);
    assert.deepEqual(
      legacy
        .prepare("SELECT name FROM sqlite_schema WHERE name GLOB 'acp_*'")
        .all(),
      [],
    );
    assert.deepEqual(rows(legacy), original);
  } finally {
    legacy.close();
  }
  for (let n = 0; n < 2; n++) {
    const db = new Store(
      path,
      clock,
      undefined,
      n === 0 ? { from: 8, check: () => {} } : "open",
    );
    try {
      assert.equal(db.one("PRAGMA user_version").user_version, 16);
      const migrated = rows(db.db);
      for (const attempt of migrated[2]) {
        assert.equal(attempt.read_only_research, 0);
        delete attempt.read_only_research;
      }
      assert.deepEqual(migrated, original);
      assert.deepEqual(views(db), expected);
      for (const name of [
        "acp_reviewers",
        "acp_runs",
        "acp_turns",
        "acp_approvals",
        "acp_sends",
      ])
        assert.deepEqual(db.all(`SELECT * FROM ${name}`), []);
      assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
      assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
      if (n === 1) {
        db.finish("active", attemptId, "completed", "Resumed", "Checked");
        assert.equal(db.inbox("lead").length, 2);
      }
    } finally {
      db.db.close();
    }
  }
});

test("schema 10 interrupted upgrade preserves a pending ACP receipt and leaves all old jobs unapproved", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "coord-v10-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "board.sqlite");
  const now = Date.now();
  const db = new Store(path, () => now);
  const owner = crypto.randomUUID();
  db.register(owner, undefined, "Fixture");
  const runs = openAcp(path);
  runs.setEnabled(owner, true);
  const tasks = ["First", "Second"].map(
    (title) => db.create(owner, title, "Verify").taskId,
  );
  runs.approve(owner, fixtureApproval(tasks));
  const [first, second] = tasks.map((taskId) =>
    runs.launch(owner, {
      requestId: crypto.randomUUID(),
      model: "minimax/MiniMax-M3",
      taskId,
    }),
  );
  const job = runs.take(owner);
  runs.db.claim(runs.identity(job, true), job.attemptId);
  runs.ready(job, "test", job.model, "none");
  const turn = runs.next(job);
  const receipt = runs.db.finish(
    runs.identity(job),
    job.attemptId,
    "completed",
    "Answer",
    "Evidence",
  );
  runs.end(job, turn.request, "end_turn", 7);
  runs.close(job, "end_turn");
  runs.db.db.close();
  db.db.exec(`${dropProviderBudgets}PRAGMA user_version=10`);
  const before = db.board(owner);
  const inbox = db.inbox(owner);
  db.db.exec(dropOperational);
  db.db.close();
  assert.throws(() => openAcp(path), /Upgrade the board/);
  const crash = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `
    import {DatabaseSync} from "node:sqlite";
    import {Store} from "./dist/store.js";
    const exec=DatabaseSync.prototype.exec;
    DatabaseSync.prototype.exec=function(sql){
      const result=exec.call(this,sql);
      if(sql.includes("CREATE TABLE acp_sends")&&this.isTransaction)process.exit(23);
      return result;
    };
    new Store(process.argv[1],undefined,undefined,{from:10,check:()=>{}});
  `,
    path,
  ]);
  assert.equal(crash.status, 23);
  const old = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(old.prepare("PRAGMA user_version").get().user_version, 10);
    assert.equal(
      old
        .prepare("SELECT name FROM sqlite_schema WHERE name='acp_approvals'")
        .get(),
      undefined,
    );
  } finally {
    old.close();
  }
  for (let n = 0; n < 2; n++) {
    const store = new Store(
      path,
      () => now,
      undefined,
      n === 0 ? { from: 10, check: () => {} } : "open",
    );
    try {
      assert.equal(store.one("PRAGMA user_version").user_version, 16);
      assert.deepEqual(store.board(owner), before);
      assert.deepEqual(store.inbox(owner), inbox);
      assert.equal(store.one("PRAGMA integrity_check").integrity_check, "ok");
      assert.deepEqual(store.all("PRAGMA foreign_key_check"), []);
      assert.deepEqual(store.all("SELECT * FROM acp_approvals"), []);
    } finally {
      store.db.close();
    }
  }
  const reopened = openAcp(path);
  try {
    assert.equal(
      reopened.status(owner, first.runId).receipt.messageId,
      receipt.messageId,
    );
    assert.equal(reopened.status(owner, second.runId).state, "queued");
    assert.equal(reopened.take(owner), undefined);
    assert.equal(
      reopened.status(owner, second.runId).providerDenial,
      "missing",
    );
    assert.deepEqual(reopened.db.all("SELECT * FROM acp_sends"), []);
  } finally {
    reopened.db.db.close();
  }
});
