import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  installedDesktop,
  recordedDesktop,
  queued,
} from "../scripts/desktop-test-fixture.mjs";
import { Store } from "../dist/store.js";
import { desktopTrial } from "../dist/desktop-trial.js";
import { reminder } from "../dist/dispatcher.js";
import { crashWriter } from "../scripts/dot-delivery-fixture.mjs";

const workspace = { kind: "isolated_directory", paths: ["result.js"] };

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "coord-commit-"));
  const board = join(dir, "board.sqlite");
  const root = join(dir, "repo");
  mkdirSync(root);
  const reviewer = randomUUID(),
    worker = randomUUID();
  const db = new Store(board, Date.now, root);
  db.register(reviewer, undefined, "Reviewer");
  t.after(() => {
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const grant = {
    board,
    reviewer,
    workers: [worker],
    afterAttempt: 0,
    expiresAt: Date.now() + 900_000,
    mode: "managed",
  };
  const log = join(dir, "sends");
  const sends = () =>
    readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((v) => JSON.parse(v));
  return { db, reviewer, worker, grant, sends };
}

function packaged(t, managed = true) {
  const setup = installedDesktop(t);
  const { project, path, reviewer, worker } = setup;
  const root = managed ? join(project, "repo") : "";
  if (root) mkdirSync(root);
  const db = new Store(path, Date.now, root);
  setup.boards.push(db);
  db.register(reviewer, undefined, "Reviewer");
  const recorder = recordedDesktop(setup, root);
  async function register(who, mode) {
    const call = await recorder.open({ who, workerOnly: who === worker });
    const result = await call("register_session", { label: "Participant" });
    assert.equal(result.session.id, who);
    assert.equal(
      result.session.role,
      who === worker ? "worker" : "coordinator",
    );
    if (mode) assert.equal(result.delivery.mode, mode);
    else assert.equal(result.delivery, undefined);
    return call;
  }
  return { ...setup, ...recorder, db, register };
}

test("the retired --desktop-trial flag fails before opening a board even in an isolated test", (t) => {
  const { project, env, dir, path, db, worker, reviewer, allow, sends } =
    packaged(t);
  const scope = allow(worker);
  const missing = join(project, "missing.sqlite");
  for (const board of [path, missing]) {
    const run = spawnSync(
      process.execPath,
      [
        join(dir, "desktop.mjs"),
        "--stdio",
        "--desktop-trial",
        JSON.stringify({ ...scope, board }),
      ],
      {
        cwd: project,
        env: {
          ...env,
          NODE_ENV: "test",
          CODEX_THREAD_ID: reviewer,
          COORDINATOR_DB: board,
          COORDINATOR_WORKSPACE_ROOT: db.workspaces.root,
        },
        encoding: "utf8",
        timeout: 5000,
      },
    );
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stderr, /--desktop-trial is retired/);
  }
  assert(!existsSync(missing));
  assert.deepEqual(sends(), []);
});

for (const reason of [
  "missing",
  "expired",
  "revoked",
  "wrong board",
  "changed pin",
])
  test(`ordinary stdio stays passive with ${reason} delivery permission`, async (t) => {
    const {
      db,
      reviewer,
      worker,
      allow,
      off,
      open,
      project,
      path,
      build,
      boards,
      sends,
    } = packaged(t);
    const file = `${path}.delivery-${reviewer}`;
    let target = db;
    if (reason !== "missing") {
      const before = Date.now();
      const grant = allow(worker);
      assert.equal(grant.afterAttempt, 0);
      assert.ok(
        grant.expiresAt >= before + 900000 &&
          grant.expiresAt <= Date.now() + 900000,
      );
    }
    if (reason === "expired") {
      // Age the issued grant before opening the connection.
      const grant = JSON.parse(readFileSync(file, "utf8"), (key, value) =>
        key === "expiresAt" ? Date.now() - 1 : value,
      );
      writeFileSync(file, JSON.stringify(grant));
    }
    if (reason === "wrong board") {
      const other = join(project, "other.sqlite");
      target = new Store(other, Date.now, db.workspaces.root);
      boards.push(target);
      target.register(reviewer, undefined, "Reviewer");
      copyFileSync(file, `${other}.delivery-${reviewer}`);
    }
    const lead = await open({ board: target.db.location() });
    const { delivery } = await lead("register_session");
    if (reason === "revoked" || reason === "changed pin") {
      assert.equal(delivery.mode, "managed");
      if (reason === "revoked") off();
      else {
        const config = join(project, ".codex", "config.toml");
        writeFileSync(
          config,
          readFileSync(config, "utf8").replaceAll(build, "000000000000"),
        );
      }
    } else
      assert.deepEqual(
        delivery,
        reason === "wrong board" ? { state: "unavailable" } : undefined,
      );
    await lead("assign_task", {
      taskId: target.create(reviewer, "Private", "Scope").taskId,
      workerId: worker,
      label: "Worker",
      workspace,
    });
    assert.deepEqual(sends(), []);
    assert.equal(target.one("SELECT count(*) n FROM desktop_sends").n, 0);
  });

test("passive assignment consumes the first grant slot even after cancellation and reconnect", async (t) => {
  const { db, reviewer, worker, allow, register, sends } = packaged(t);
  const passive = await register(reviewer);
  assert.equal(allow(worker).afterAttempt, 0);
  const assign = (call, taskId) =>
    call("assign_task", {
      taskId,
      workerId: worker,
      label: "Worker",
      workspace,
    });
  const first = db.create(reviewer, "First", "Scope").taskId;
  await assign(passive, first);
  const lead = await register(reviewer, "managed");
  await lead("get_inbox");
  await lead("get_board");
  db.cancel(reviewer, first);
  await assign(lead, db.create(reviewer, "Replacement", "Scope").taskId);
  assert.deepEqual(sends(), []);
  assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 0);
});

test("a committed assignment queues once from stdio, rollback queues nothing", async (t) => {
  const { db, reviewer, worker, allow, register, sends } = packaged(t);
  allow(worker);
  const lead = await register(reviewer, "managed");
  const taskId = db.create(
    reviewer,
    "Never forward",
    "private criteria",
  ).taskId;
  const args = { taskId, workerId: worker, label: "Worker", workspace };
  db.db.exec(
    "CREATE TRIGGER fail_prepare BEFORE INSERT ON workspaces BEGIN SELECT RAISE(ABORT,'rollback'); END",
  );
  await assert.rejects(lead("assign_task", args));
  assert.equal(db.one("select count(*) n from attempts").n, 0);
  assert.deepEqual(sends(), []);
  db.db.exec("DROP TRIGGER fail_prepare");
  const { attemptId } = await lead("assign_task", args);
  assert.deepEqual(sends(), [
    queued(worker, `Check your Coordinator assignment. Attempt ${attemptId}.`),
  ]);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "queued");
});

test("separate stdio writers wake one managed Worker, its reviewer and the approved reply", async (t) => {
  const { db, worker, reviewer, allow, register, sends, waitForReceipt } =
    packaged(t);
  allow(worker, "--reply-to", worker);
  const lead = await register(reviewer, "managed");
  const taskId = db.create(reviewer, "Private", "Only in the checkout").taskId;
  const { attemptId } = await lead("assign_task", {
    taskId,
    workerId: worker,
    label: "Worker",
  });
  assert.deepEqual(sends(), []);
  const prepared = await lead("prepare_workspace", { attemptId, ...workspace });
  await lead("prepare_workspace", { attemptId, ...workspace });
  await waitForReceipt(db, 1, { purpose: "assignment" });
  const run = await register(worker);
  const claim = await run("claim_task", { attemptId });
  assert.equal(claim.workspace.directory, prepared.directory);
  const { messageId } = await run("report_blocker", {
    attemptId,
    detail: "private question",
  });
  await waitForReceipt(db, 2, { messageId });
  await lead("ack_message", { messageId });
  assert.deepEqual(sends(), [
    queued(worker, `Check your Coordinator assignment. Attempt ${attemptId}.`),
    queued(reviewer, reminder),
  ]);
  const answer = await lead("send_message", {
    recipient: worker,
    body: "private answer",
  });
  assert.equal(
    db.one("SELECT state FROM tasks WHERE id=?", taskId).state,
    "blocked",
  );
  await waitForReceipt(db, 3, { purpose: "reply" });
  await run("ack_message", answer);
  await lead("send_message", { recipient: worker, body: "no second wake" });
  await run("update_progress", { attemptId, detail: "resumed" });
  writeFileSync(
    join(claim.workspace.directory, "result.js"),
    "export default 1;\n",
  );
  await run("collect_changes", { attemptId, final: true });
  const report = { attemptId, summary: "result", evidence: "sealed" };
  const completed = await run("complete_task", report);
  assert.deepEqual(await run("complete_task", report), completed);
  await waitForReceipt(db, 4, completed);
  await lead("review_result", {
    ...completed,
    decision: "accept",
    note: "verified",
  });
  assert.deepEqual(sends(), [
    queued(worker, `Check your Coordinator assignment. Attempt ${attemptId}.`),
    queued(reviewer, reminder),
    queued(
      worker,
      `Check your Coordinator inbox for the reply on attempt ${attemptId}.`,
    ),
    queued(reviewer, reminder),
  ]);
  assert.deepEqual(
    db.all("SELECT state FROM desktop_sends").map((r) => r.state),
    ["received", "received"],
  );
  assert.equal(
    db.one("SELECT count(*) n FROM deliveries WHERE state='acknowledged'").n,
    2,
  );
});

for (const mode of ["managed", "research"])
  test(`a ${mode} grant cannot wake a Worker in the other mode`, async (t) => {
    const { db, reviewer, worker, register, allow, sends } = packaged(t);
    if (mode === "managed") allow(worker);
    else allow("--research", worker);
    const lead = await register(reviewer, mode);
    await lead("assign_task", {
      taskId: db.create(reviewer, "Check", "Scope").taskId,
      workerId: worker,
      label: "Worker",
      ...(mode === "managed" ? { readOnlyResearch: true } : { workspace }),
    });
    assert.deepEqual(sends(), []);
    assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 0);
  });

test("inbox-only delivery wakes the reviewer once for an independent Worker failure and requires review", async (t) => {
  const { db, reviewer, worker, register, open, allow, sends, waitForReceipt } =
    packaged(t);
  allow("--inbox");
  const wrongRole = await open({ workerOnly: true });
  await assert.rejects(wrongRole("register_session"), /Worker identity/);
  const lead = await register(reviewer, "inbox");
  const { attemptId } = await lead("assign_task", {
    taskId: db.create(reviewer, "Private", "Scope").taskId,
    workerId: worker,
    label: "Worker",
    workspace,
  });
  assert.deepEqual(sends(), []);
  const run = await register(worker);
  await run("claim_task", { attemptId });
  const report = { attemptId, summary: "Failed", evidence: "Details" };
  const failed = await run("fail_task", report);
  assert.deepEqual(await run("fail_task", report), failed);
  await waitForReceipt(db, 1, failed);
  assert.deepEqual(sends(), [queued(reviewer, reminder)]);
  await assert.rejects(lead("ack_message", failed), /Review the result/);
  await lead("review_result", {
    ...failed,
    decision: "escalate",
    note: "Investigate",
  });
  await register(reviewer, "inbox");
  assert.deepEqual(sends(), [queued(reviewer, reminder)]);
  assert.equal(
    db.one("SELECT state FROM deliveries WHERE message_id=?", failed.messageId)
      .state,
    "acknowledged",
  );
  assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 0);
});

test("research requires explicit scope, preserves mode on reconnect and excludes a replacement", async (t) => {
  const { db, worker, reviewer, allow, register, sends, waitForReceipt } =
    packaged(t, false);
  allow("--research", worker);
  const lead = await register(reviewer, "research");
  const assign = async (call, workerId, readOnlyResearch) =>
    call("assign_task", {
      taskId: db.create(reviewer, "Research", "Read only").taskId,
      workerId,
      label: "Worker",
      readOnlyResearch,
    });
  const unlisted = randomUUID();
  await assign(lead, unlisted, true);
  assert.deepEqual(sends(), []);
  const { attemptId } = await assign(lead, worker, true);
  await waitForReceipt(db, 1, { purpose: "assignment" });
  const run = await register(worker);
  const claim = await run("claim_task", { attemptId });
  assert.equal(claim.readOnlyResearch, true);
  assert.equal(claim.workspace, undefined);
  const { messageId } = await run("report_blocker", {
    attemptId,
    detail: "ask",
  });
  await waitForReceipt(db, 2, { messageId });
  await lead("send_message", { recipient: worker, body: "manual" });
  await lead("ack_message", { messageId });
  await run("update_progress", { attemptId, detail: "resumed" });
  const report = await run("complete_task", {
    attemptId,
    summary: "checked",
    evidence: "reference",
  });
  await waitForReceipt(db, 3, report);
  await lead("review_result", {
    ...report,
    decision: "accept",
    note: "checked",
  });
  await lead.close();
  const other = await register(reviewer, "research");
  await assign(other, worker, true);
  assert.deepEqual(sends(), [
    queued(
      worker,
      `Check your read-only Coordinator research assignment. Attempt ${attemptId}. No file edits.`,
    ),
    queued(reviewer, reminder),
    queued(reviewer, reminder),
  ]);
  assert.equal(db.one("SELECT count(*) n FROM workspaces").n, 0);
  assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 1);
});

function research(db, reviewer, worker) {
  const { taskId } = db.create(reviewer, "Check", "Cite evidence");
  return db.assign(
    reviewer,
    taskId,
    worker,
    "Worker",
    undefined,
    undefined,
    true,
  );
}

for (const restart of [false, true])
  test(`a committed report survives writer death across ${restart ? "reviewer restart" : "independent stdio"}`, async (t) => {
    const {
      db,
      reviewer,
      worker,
      register,
      sends,
      allow,
      path,
      waitForReceipt,
    } = packaged(t, false);
    allow("--research", worker);
    const lead = await register(reviewer, "research");
    const task = await lead("assign_task", {
      taskId: db.create(reviewer, "Read", "Cite").taskId,
      workerId: worker,
      label: "Worker",
      readOnlyResearch: true,
    });
    await waitForReceipt(db, 1, { purpose: "assignment" });
    db.claim(worker, task.attemptId);
    if (restart) await lead.close();
    const exited = await crashWriter(path, { worker, ...task }, Date.now());
    if (restart) {
      assert.equal(sends().length, 1);
      await register(reviewer, "research");
    }
    // Only inspect the external recorder until delivery. No signals or SQL.
    await waitForReceipt(db, 2, { deadline: exited + 5000 });
    assert.deepEqual(sends().slice(1), [queued(reviewer, reminder)]);
    await register(reviewer, "research");
    assert.equal(sends().length, 2);
    assert.equal(db.one("SELECT tries FROM deliveries").tries, 1);
  });

test("a sender killed just after queueing preserves the Worker receipt and reviewer lease", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1800000000000 });
  const { db, worker, reviewer, grant, sends } = fixture(t);
  grant.mode = "research";
  const task = research(db, reviewer, worker);
  function killAfterQueue(who, name, result) {
    const child = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import {appendFileSync} from "node:fs";
      import {dirname,join} from "node:path";
      import {Store} from "./dist/store.js";
      import {desktopTrial} from "./dist/desktop-trial.js";
      const [scope,now,...signal]=JSON.parse(process.argv[1]);
      const db=new Store(scope.board,()=>now,"","existing");
      await desktopTrial(db,scope,async to=>{
        appendFileSync(join(dirname(scope.board),"sends"),JSON.stringify(to)+"\\n");
        process.kill(process.pid,"SIGKILL");
      }).committed(...signal);
    `,
        JSON.stringify([grant, Date.now(), who, name, result]),
      ],
      { timeout: 15000, encoding: "utf8" },
    );
    assert.equal(child.signal, "SIGKILL", child.stderr);
  }
  killAfterQueue(reviewer, "assign_task", task);
  const recovered = [];
  const route = desktopTrial(db, grant, async (to) => {
    recovered.push(to);
  });
  await route.committed(reviewer, "assign_task", task);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "sending");
  db.claim(worker, task.attemptId);
  const report = db.finish(
    worker,
    task.attemptId,
    "completed",
    "Done",
    "Evidence",
  );
  killAfterQueue(worker, "complete_task", report);
  assert.deepEqual(sends(), [worker, reviewer]);
  assert.equal(db.one("SELECT state FROM deliveries").state, "leased");
  await route.start(reviewer);
  try {
    t.mock.timers.tick(29999);
    assert.deepEqual(recovered, []);
    t.mock.timers.tick(1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(recovered, [reviewer]);
    assert.equal(db.one("SELECT tries FROM deliveries").tries, 2);
    const accepted = db.acknowledge(
      reviewer,
      report.messageId,
      "accept",
      "Verified",
    );
    await route.committed(reviewer, "review_result", accepted);
    t.mock.timers.tick(300000);
    assert.deepEqual(recovered, [reviewer]);
    assert.equal(db.one("SELECT generation FROM desktop_sends").generation, 1);
  } finally {
    route.stop();
  }
});

test("a known local claim keeps its inspection deadline without an external change hint", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1800000000000 });
  const { db, worker, reviewer, grant } = fixture(t);
  grant.mode = "research";
  const targets = [];
  const route = desktopTrial(db, grant, async (to) => {
    targets.push(to);
  });
  const task = research(db, reviewer, worker);
  await route.committed(reviewer, "assign_task", task);
  db.claim(worker, task.attemptId);
  t.mock.timers.tick(15000);
  await route.start(reviewer);
  try {
    t.mock.timers.tick(44000);
    // This connection's own writes do not advance its PRAGMA data_version.
    db.finish(worker, task.attemptId, "completed", "Done", "No signal");
    t.mock.timers.tick(999);
    assert.deepEqual(targets, [worker]);
    t.mock.timers.tick(1);
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(targets, [worker, reviewer]);
  } finally {
    route.stop();
  }
});

test("the board, delivery type, cursor and time limit come from the launcher", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1800000000000 });
  const { db, reviewer, worker, grant } = fixture(t);
  const calls = [];
  const send = async (to) => {
    calls.push(to);
  };
  for (const override of [
    { board: db.workspaces.root },
    { workers: [] },
    { workers: [worker, worker] },
    { workers: [reviewer] },
    { workers: Array.from({ length: 17 }, () => randomUUID()) },
    { replyTo: randomUUID() },
    { replyTo: worker, mode: "research" },
    { expiresAt: Date.now() },
    { expiresAt: grant.expiresAt + 1 },
    { afterAttempt: -1 },
  ])
    assert.throws(() => desktopTrial(db, { ...grant, ...override }, send));
  const task = research(db, reviewer, worker);
  const managed = desktopTrial(db, grant, send);
  await managed.committed(reviewer, "assign_task", task);
  grant.mode = "research";
  const later = desktopTrial(
    db,
    { ...grant, afterAttempt: task.attemptId },
    send,
  );
  await later.committed(reviewer, "assign_task", task);
  const trial = desktopTrial(db, grant, send);
  await trial.committed(worker, "assign_task", task);
  await trial.committed(reviewer, "get_board", task);
  db.transaction(() => {
    void trial.committed(reviewer, "assign_task", task);
  });
  // The grant expires while waiting for the reservation lock.
  const begin = db.transaction.bind(db);
  t.mock.method(db, "transaction", (cb) =>
    begin(() => {
      t.mock.timers.tick(900000);
      return cb();
    }),
  );
  await trial.committed(reviewer, "assign_task", task);
  assert.equal(Date.now(), grant.expiresAt);
  await trial.committed(reviewer, "assign_task", task);
  assert.deepEqual(calls, []);
  assert.equal(db.one("SELECT count(*) n FROM desktop_sends").n, 0);
});

test("a lost queue response holds the Worker receipt across duplicate signals and reconnect", async (t) => {
  const { db, reviewer, worker, grant } = fixture(t);
  grant.mode = "research";
  const task = research(db, reviewer, worker);
  const calls = [];
  const send = async (to) => {
    calls.push([to, db.db.isTransaction]);
    throw Error("lost");
  };
  const signal = () =>
    desktopTrial(db, grant, send).committed(reviewer, "assign_task", task);
  await Promise.all([signal(), signal()]);
  await signal();
  assert.deepEqual(calls, [[worker, false]]);
  const receipt = () => db.one("SELECT state,generation FROM desktop_sends");
  assert.deepEqual({ ...receipt() }, { state: "uncertain", generation: 1 });
  db.claim(worker, task.attemptId);
  assert.equal(receipt().state, "received");
});

for (const acknowledged of [true, false])
  test(`concurrent writers share the ${acknowledged ? "review grace period" : "reminder lease"} and stop when settled`, async (t) => {
    t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1800000000000 });
    const { db, reviewer, worker, grant } = fixture(t);
    const other = new Store(grant.board, Date.now, "", "existing");
    const b = randomUUID();
    grant.mode = "research";
    grant.workers.push(b);
    const reminders = [];
    const send = async (to, text) => {
      if (to === reviewer) reminders.push(text);
    };
    const aRoute = desktopTrial(db, grant, send);
    const bRoute = desktopTrial(other, grant, send);
    t.after(() => {
      aRoute.stop();
      bRoute.stop();
      other.db.close();
    });
    async function finish(who) {
      const task = research(db, reviewer, who);
      await aRoute.committed(reviewer, "assign_task", task);
      db.claim(who, task.attemptId);
      return db.finish(who, task.attemptId, "completed", "Ready", "Checks")
        .messageId;
    }
    const unexpected = await finish(randomUUID());
    const a = await finish(worker);
    await Promise.all(
      [aRoute, bRoute].map((route) =>
        route.committed(worker, "complete_task", { messageId: a }),
      ),
    );
    const second = await finish(b);
    await bRoute.committed(b, "complete_task", { messageId: second });
    const accept = async (id) =>
      aRoute.committed(
        reviewer,
        "review_result",
        db.acknowledge(reviewer, id, "accept", "OK"),
      );
    if (acknowledged) await accept(a);
    const advance = async (ms) => {
      t.mock.timers.tick(ms);
      await new Promise((resolve) => setImmediate(resolve));
    };
    await advance((acknowledged ? 30000 : 120000) - 1);
    assert.deepEqual(reminders, [reminder]);
    await advance(1);
    assert.deepEqual(reminders, [reminder, reminder]);
    const tries = (id) =>
      db.one("SELECT tries FROM deliveries WHERE message_id=?", id).tries;
    assert.deepEqual(
      [tries(a), tries(second), tries(unexpected)],
      [acknowledged ? 1 : 2, 1, 0],
    );
    if (!acknowledged) await accept(a);
    await accept(second);
    // The second connection did not see the review. Allow its already-armed
    // deadline to fire once, then verify that neither writer keeps scanning.
    await advance(300000);
    const probes = [db, other].map((s) => t.mock.method(s.db, "prepare"));
    await advance(grant.expiresAt - Date.now());
    assert.deepEqual(
      probes.map((p) => p.mock.callCount()),
      [0, 0],
    );
    assert.deepEqual(reminders, [reminder, reminder]);
  });

test("busy review stays pending when the process stops or the clock reaches expiry", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1800000000000 });
  const { db, reviewer, worker, grant } = fixture(t);
  grant.mode = "research";
  const task = research(db, reviewer, worker);
  const targets = [];
  const send = async (to) => {
    targets.push(to);
  };
  const route = desktopTrial(db, grant, send);
  await route.committed(reviewer, "assign_task", task);
  db.claim(worker, task.attemptId);
  db.hook(reviewer, "busy", "UserPromptSubmit");
  const report = db.finish(
    worker,
    task.attemptId,
    "failed",
    "Failed",
    "Checks",
  );
  await route.committed(worker, "fail_task", report);
  const short = desktopTrial(
    db,
    { ...grant, expiresAt: Date.now() + 600000 },
    send,
  );
  await short.committed(worker, "fail_task", report);
  route.stop();
  t.mock.timers.tick(600000);
  await short.committed(worker, "fail_task", report);
  await route.committed(worker, "fail_task", report);
  assert.deepEqual(targets, [worker]);
  assert.equal(
    db.one("SELECT tries FROM deliveries WHERE message_id=?", report.messageId)
      .tries,
    0,
  );
});
