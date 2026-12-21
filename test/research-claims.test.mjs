import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Workspaces } from "../dist/workspaces.js";
import {
  channel,
  installPilot,
  newExecution,
  selectTurn,
} from "../scripts/research-claims.mjs";
import { fixture, workerClient } from "../scripts/research-fixture.mjs";

const report = { summary: "Completed", evidence: "Checked" };
const detail = { detail: "Checking" };
function setup(t, options) {
  const f = fixture(t);
  const { reviewer, worker } = f;
  const db = f.open();
  installPilot(db, options);
  db.register(reviewer, undefined, "Lead");
  const taskId = db.create(reviewer, "Test", "Inspect").taskId;
  const assign = (who = worker) =>
    db.assign(reviewer, taskId, who, "Worker").attemptId;
  const id = assign();
  const root = join(f.dir, "source");
  const channels = new Set();
  const connect = (execution = newExecution(), who = worker) => {
    const c = channel(f.path, root, who, execution);
    channels.add(c);
    return c;
  };
  const close = (c) => {
    if (channels.delete(c)) c.close();
  };
  t.after(() => {
    for (const c of channels) close(c);
  });
  function recover(sideEffects = "none") {
    return db.recoverAttempt(reviewer, {
      attemptId: id,
      observedEventId: db.inspectAttempt(reviewer, id).observedEventId,
      workerStopped: true,
      inspection: "Connections closed",
      partialWork: "Checked fixture outputs",
      sideEffects,
    });
  }
  return { ...f, db, id, taskId, assign, connect, close, root, recover };
}
function denied(action) {
  assert.throws(action, /Inactive claim/);
}
function clean(db) {
  assert.equal(
    db.one("SELECT count(*) n FROM pilot_claims WHERE permitted<>0").n,
    0,
  );
  assert.equal(db.one("PRAGMA integrity_check").integrity_check, "ok");
  assert.deepEqual(db.all("PRAGMA foreign_key_check"), []);
}

test("control: a copied bearer token permits a second execution with the same Worker identity", (t) => {
  const { id, connect, db } = setup(t, { bearer: true });
  const owner = connect(),
    other = connect();
  const { token } = owner.acquire(id);
  denied(() => other.acquire(id));
  denied(() => other.write(id, undefined, "update_progress", detail));
  other.write(id, token, "update_progress", detail);
  const result = other.write(id, token, "complete_task", report);
  assert.equal(owner.inspect(id).receipt.messageId, result.messageId);
  clean(db);
});

test("execution binding rejects a copied token, missing proof and the original Worker MCP connection", async (t) => {
  const f = setup(t);
  const { db, id, connect } = f;
  const { call } = await workerClient(f);
  assert(!(await call("register_session")).isError);
  assert((await call("claim_task", { attemptId: id })).isError);
  const owner = connect(),
    other = connect();
  const { assignment, token } = owner.acquire(id);
  assert.equal(assignment.attemptId, id);
  denied(() => other.acquire(id));
  assert.equal(other.inspect(id).taskState, "running");
  const read = await call("inspect_attempt", { attemptId: id });
  assert(!read.isError);
  const before = owner.inspect(id);
  for (const [op, args] of [
    ["update_progress", detail],
    ["report_blocker", detail],
    ["fail_task", report],
    ["complete_task", report],
  ]) {
    denied(() => other.write(id, token, op, args));
    denied(() => owner.write(id, "wrong", op, args));
    const response = await call(op, { attemptId: id, ...args });
    assert(response.isError, op);
  }
  denied(() => other.rotate(id, token));
  assert.deepEqual(owner.inspect(id), before);
  assert.equal(db.inbox(f.reviewer).length, 0);
  // Neither inspection nor a normal claim result contains the private token.
  const exposed = JSON.stringify([
    read,
    assignment,
    before,
    db.all("SELECT * FROM events"),
    db.all("SELECT * FROM pilot_claims"),
  ]);
  assert(!exposed.includes(token));
  owner.write(id, token, "update_progress", detail);
  const { messageId } = owner.write(id, token, "complete_task", report);
  assert.equal(other.inspect(id).receipt.messageId, messageId);
  assert.equal(db.inbox(f.reviewer).length, 1);
  denied(() => owner.write(id, token, "update_progress", detail));
  assert.equal(db.one("SELECT token_hash FROM pilot_claims").token_hash, null);
  clean(db);
});

test("a blocked Worker reconnects through the trusted runner and retires the original token", (t) => {
  const { connect, db, id, reviewer, worker } = setup(t);
  const execution = newExecution();
  const initial = connect(execution);
  const { token } = initial.acquire(id);
  initial.write(id, token, "report_blocker", { detail: "Need a decision" });
  const [blocker] = db.inbox(reviewer);
  const { messageId } = db.send(reviewer, worker, "Proceed");
  db.acknowledge(reviewer, blocker.id, "ack", "Answered");
  const next = connect();
  denied(() => next.rotate(id, token));
  denied(() => next.rotate(id, token, {}));
  denied(() =>
    connect(newExecution(), randomUUID()).rotate(id, token, execution),
  );
  const fresh = next.rotate(id, token, execution);
  assert(fresh !== token);
  denied(() => initial.write(id, token, "update_progress", detail));
  denied(() => initial.rotate(id, token));
  denied(() => initial.write(id, fresh, "update_progress", detail));
  denied(() => initial.rotate(id, fresh));
  denied(() => next.rotate(id, token, execution));
  denied(() => connect().write(id, fresh, "update_progress", detail));
  db.acknowledge(worker, messageId, "ack", "Read");
  next.write(id, fresh, "update_progress", detail);
  assert.equal(next.inspect(id).taskState, "running");
  next.write(id, fresh, "complete_task", report);
  assert.equal(
    db.one("SELECT count(*) n FROM events WHERE kind='claimed'").n,
    1,
  );
  assert.equal(db.inbox(reviewer).length, 1);
  clean(db);
});

test("an isolated workspace rejects unauthorized checkpoint and final writes; the file itself is outside the guard", (t) => {
  const { root, db, connect, id, worker, reviewer } = setup(t);
  mkdirSync(root);
  writeFileSync(join(root, "entry.txt"), "original");
  const ws = new Workspaces(db, root);
  const { directory } = ws.prepare(reviewer, {
    attemptId: id,
    kind: "isolated_directory",
    paths: ["entry.txt"],
  });
  t.after(() => {
    if (existsSync(directory))
      rmSync(directory, { recursive: true, force: true });
  });
  const owner = connect(),
    other = connect();
  const { token } = owner.acquire(id);
  writeFileSync(join(directory, "entry.txt"), "changed");
  for (const final of [false, true]) {
    denied(() => other.write(id, token, "collect_changes", { final }));
    assert.throws(
      () => ws.capture(worker, id, final),
      /Protected pilot attempt/,
    );
  }
  assert.equal(db.one("SELECT count(*) n FROM submissions").n, 0);
  assert.equal(readFileSync(join(directory, "entry.txt"), "utf8"), "changed");
  owner.write(id, token, "collect_changes", { final: false });
  writeFileSync(join(directory, "entry.txt"), "verified");
  owner.write(id, token, "collect_changes", { final: true });
  assert.equal(db.one("SELECT count(*) n FROM submissions").n, 2);
  owner.write(id, token, "complete_task", report);
  ws.cleanup(reviewer, { attemptId: id }, true);
  assert(!existsSync(directory));
  assert.equal(readFileSync(join(root, "entry.txt"), "utf8"), "original");
  clean(db);
});

test("a lost claim response leaves no public recovery secret and replacement requires a fresh claim", (t) => {
  const { id, db, connect, close, assign, recover } = setup(t);
  const execution = newExecution();
  const first = connect(execution);
  const { token } = first.acquire(id);
  close(first);
  const reconnect = connect(execution);
  denied(() => reconnect.acquire(id));
  assert.equal(reconnect.inspect(id).taskState, "running");
  close(reconnect);
  assert.equal(recover().disposition, "requeued");
  const nextId = assign();
  const old = connect(execution);
  denied(() => old.rotate(id, token));
  denied(() => old.write(id, token, "complete_task", report));
  denied(() => old.write(nextId, token, "update_progress", detail));
  const replacement = connect();
  const next = replacement.acquire(nextId);
  assert(next.token !== token);
  denied(() => old.write(nextId, token, "complete_task", report));
  replacement.write(nextId, next.token, "complete_task", report);
  assert.equal(
    db.one("SELECT count(*) n FROM messages WHERE kind='completed'").n,
    1,
  );
  clean(db);
});

test("issuance and progress failures roll back the token, permit, claim and delivery together", (t) => {
  const { id, db, connect } = setup(t);
  const owner = connect();
  db.run(
    "INSERT INTO desktop_sends(attempt_id,purpose,state,generation,updated_at) VALUES(?,'assignment','queued',1,?)",
    id,
    db.now(),
  );
  db.db.exec(`CREATE TRIGGER break_claim BEFORE INSERT ON events WHEN NEW.kind='claimed'
 BEGIN SELECT RAISE(ABORT,'lost claim'); END`);
  assert.throws(() => owner.acquire(id), /lost claim/);
  assert.equal(db.one("SELECT token_hash FROM pilot_claims").token_hash, null);
  assert.equal(owner.inspect(id).taskState, "assigned");
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "queued");
  db.db.exec("DROP TRIGGER break_claim");
  const { token } = owner.acquire(id);
  assert.equal(db.one("SELECT state FROM desktop_sends").state, "received");
  db.db.exec(`CREATE TRIGGER break_progress BEFORE INSERT ON events WHEN NEW.kind='progress'
 BEGIN SELECT RAISE(ABORT,'lost progress'); END`);
  assert.throws(
    () => owner.write(id, token, "update_progress", detail),
    /lost progress/,
  );
  assert.equal(owner.inspect(id).attempt.progress, null);
  clean(db);
  db.db.exec("DROP TRIGGER break_progress");
  owner.write(id, token, "fail_task", report);
  assert.equal(owner.inspect(id).taskState, "failed");
  denied(() => owner.rotate(id, token));
  clean(db);
});

test("two independent connections race for the same claim and only one execution reports", async (t) => {
  const f = setup(t);
  const actors = Array.from({ length: 2 }, () => {
    const child = fork(
      new URL("../scripts/research-claims.mjs", import.meta.url),
      [],
      {
        cwd: f.dir,
        execArgv: [],
        env: { WORKER: f.worker, ATTEMPT: String(f.id) },
      },
    );
    const exit = once(child, "exit");
    const ready = Promise.race([
      once(child, "message"),
      exit.then(() => [null]),
    ]);
    const messages = [];
    child.on("message", (msg) => messages.push(msg));
    return { child, exit, ready, messages };
  });
  const stop = () => {
    for (const { child } of actors) if (child.connected) child.kill("SIGKILL");
  };
  const watchdog = setTimeout(stop, 10000);
  try {
    for (const actor of actors)
      assert.equal((await actor.ready)[0], "assigned");
    for (const actor of actors) actor.child.send("claim");
    for (const actor of actors) assert.deepEqual(await actor.exit, [0, null]);
    assert.deepEqual(actors.map((a) => a.messages[1]).sort(), [
      "denied",
      "won",
    ]);
  } finally {
    clearTimeout(watchdog);
    stop();
    await Promise.all(actors.map((a) => a.exit));
  }
  for (const kind of ["claimed", "progress", "completed"]) {
    assert.equal(
      f.db.one("SELECT count(*) n FROM events WHERE kind=?", kind).n,
      1,
    );
  }
  assert.equal(f.db.inbox(f.reviewer).length, 1);
  clean(f.db);
});

test("cancellation revokes the claim, including a connection that previously inspected the active attempt", (t) => {
  const { connect, db, id, taskId, reviewer } = setup(t);
  const owner = connect();
  const { token } = owner.acquire(id);
  assert.equal(owner.inspect(id).taskState, "running");
  db.cancel(reviewer, taskId);
  denied(() => owner.write(id, token, "update_progress", detail));
  denied(() => owner.write(id, token, "complete_task", report));
  denied(() => owner.rotate(id, token));
  const row = db.one("SELECT * FROM pilot_claims");
  assert.equal(row.token_hash, null);
  assert.equal(row.holder_hash, null);
  assert.equal(db.inbox(reviewer).length, 0);
  clean(db);
});
test("reviewer restores a checkpoint before the replacement Worker makes its own claim", (t) => {
  const { db, id, reviewer, root, connect, recover, assign, close } = setup(t);
  mkdirSync(root);
  writeFileSync(join(root, "entry.txt"), "base");
  const ws = new Workspaces(db, root);
  const prepare = (attemptId, restoreFrom) => {
    const { directory } = ws.prepare(reviewer, {
      attemptId,
      kind: "isolated_directory",
      paths: ["entry.txt"],
      restoreFrom,
    });
    t.after(() => {
      if (existsSync(directory))
        rmSync(directory, { recursive: true, force: true });
    });
    return directory;
  };
  const original = prepare(id);
  const first = connect();
  const { token } = first.acquire(id);
  writeFileSync(join(original, "entry.txt"), "checkpoint");
  const saved = first.write(id, token, "collect_changes", { final: false });
  close(first);
  assert.equal(recover("reconciled").disposition, "requeued");
  const worker = randomUUID();
  const nextId = assign(worker);
  const restored = prepare(nextId, id);
  assert.notEqual(original, restored);
  assert.equal(readFileSync(join(restored, "entry.txt"), "utf8"), "checkpoint");
  const seed = db.one(
    "SELECT digest,final FROM submissions WHERE attempt_id=?",
    nextId,
  );
  assert.equal(seed.digest, saved.digest);
  assert.equal(seed.final, 0);
  const next = connect(newExecution(), worker);
  denied(() => next.write(nextId, token, "collect_changes", { final: true }));
  assert.throws(() => ws.capture(worker, nextId, true), /current running/);
  const fresh = next.acquire(nextId);
  assert.throws(
    () => ws.capture(worker, nextId, true),
    /Protected pilot attempt/,
  );
  assert.equal(
    db.one(
      "SELECT count(*) n FROM submissions WHERE attempt_id=? AND final=1",
      nextId,
    ).n,
    0,
  );
  writeFileSync(join(restored, "entry.txt"), "finished");
  next.write(nextId, fresh.token, "collect_changes", { final: true });
  next.write(nextId, fresh.token, "complete_task", report);
  close(next);
  ws.cleanup(reviewer, { attemptId: id }, true);
  ws.cleanup(reviewer, { attemptId: nextId }, true);
  assert.equal(readFileSync(join(root, "entry.txt"), "utf8"), "base");
  clean(db);
});

function callMeta(worker, turnId) {
  return {
    threadId: worker,
    sessionId: worker,
    callId: randomUUID(),
    "x-codex-turn-metadata": {
      session_id: worker,
      thread_id: worker,
      turn_id: turnId,
    },
  };
}

test("the controller must select a turn independently and reject ambiguous or repeated calls", () => {
  const worker = randomUUID(),
    turn = randomUUID();
  assert.throws(() => selectTurn(worker, undefined), /Missing selection/);
  const selected = selectTurn(worker, turn);
  const meta = callMeta(worker, turn);
  const nested = meta["x-codex-turn-metadata"];
  for (const bad of [
    undefined,
    { ...meta, callId: "" },
    { ...meta, threadId: randomUUID() },
    { ...meta, sessionId: randomUUID() },
    callMeta(worker, randomUUID()),
    { ...meta, "x-codex-turn-metadata": undefined, turn_id: turn },
    {
      ...meta,
      "x-codex-turn-metadata": { ...nested, thread_id: randomUUID() },
    },
    {
      ...meta,
      "x-codex-turn-metadata": { ...nested, session_id: randomUUID() },
    },
  ])
    assert.throws(() => selected.correlate(bad), /Unmatched call/);
  const handle = selected.correlate(meta);
  assert.throws(() => selected.correlate(meta), /Unmatched call/);
  assert.equal(selected.correlate(callMeta(worker, turn)), handle);
  selected.close();
  assert.throws(
    () => selected.correlate(callMeta(worker, turn)),
    /Unmatched call/,
  );
});

test("a matched follow-up needs an explicit transfer of the active claim", (t) => {
  const { worker, id, connect } = setup(t);
  const first = randomUUID(),
    followUp = randomUUID();
  const selected = selectTurn(worker, first);
  const previous = selected.correlate(callMeta(worker, first));
  const initial = connect(previous);
  const { token } = initial.acquire(id);
  const later = callMeta(worker, followUp);
  assert.throws(() => selected.correlate(later), /Unmatched call/);
  selected.close();
  const next = selectTurn(worker, followUp);
  const resumed = connect(next.correlate(later));
  denied(() => resumed.write(id, token, "update_progress", detail));
  const fresh = resumed.rotate(id, token, previous);
  denied(() => initial.write(id, token, "update_progress", detail));
  const secondCall = connect(next.correlate(callMeta(worker, followUp)));
  secondCall.write(id, fresh, "complete_task", report);
  next.close();
  assert.equal(initial.inspect(id).taskState, "review");
});
