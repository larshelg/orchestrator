import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";
import { dispatch } from "../dist/dispatcher.js";

function fixture(t, reviewer = "lead") {
  let now = 1000;
  const db = new Store(":memory:", () => now);
  t.after(() => db.db.close());
  db.register("lead", undefined, "Coordinator");
  let objective;
  if (reviewer !== "lead") {
    objective = db.delegate(
      "lead",
      "Release",
      "Review",
      "Verify",
      reviewer,
      "Team",
    );
    db.claim(reviewer, objective.attemptId);
  }
  const { taskId } = db.create(reviewer, "Build", "Run tests");
  const assign = (worker = "old") =>
    db.assign(reviewer, taskId, worker, worker);
  const current = () => db.board(reviewer).tasks.find((t) => t.id === taskId);
  const inspect = (id) => db.inspectAttempt(reviewer, id);
  const recovery = (id, sideEffects = "none") => ({
    attemptId: id,
    observedEventId: inspect(id).observedEventId,
    workerStopped: true,
    inspection: "Thread ended and no writers remain",
    partialWork: "Checked the partial build log",
    sideEffects,
  });
  return {
    db,
    taskId,
    assign,
    inspect,
    recovery,
    current,
    objective,
    advance: () => (now += 900000),
  };
}

test("silence, a stopped turn, a resumed worker, a blocker and failure stay distinct", (t) => {
  const { db, taskId, assign, current, advance, recovery, inspect } =
    fixture(t);
  const { attemptId: id } = assign();
  advance();
  assert.equal(current().recoverySignal, "stale");
  assert.equal(current().state, "assigned");
  assert.throws(
    () => db.recoverAttempt("lead", { ...recovery(id), workerStopped: false }),
    /Confirm/,
  );
  db.claim("old", id);
  assert.equal(current().recoverySignal, null);
  advance();
  assert.equal(current().recoverySignal, "stale");
  assert.equal(current().ready, false);
  assert.deepEqual(db.board("lead").availableWorkerIds, []);
  db.hook("old", "one", "Stop");
  assert.equal(inspect(id).signal, "stopped");
  assert.deepEqual(db.board("lead").attentionTaskIds, [taskId]);
  const stale = recovery(id);
  db.progress("old", id, "Back at work");
  assert.equal(current().recoverySignal, null);
  assert.throws(() => db.recoverAttempt("lead", stale), /changed/);
  db.progress("old", id, "Need approval", true);
  db.hook("old", "two", "Interrupt");
  advance();
  assert.equal(current().state, "blocked");
  assert.equal(current().recoverySignal, null);
  assert.throws(() => db.recoverAttempt("lead", recovery(id)), /blockers/);
  const { messageId } = db.finish(
    "old",
    id,
    "failed",
    "No approval",
    "Evidence",
  );
  assert.equal(inspect(id).receipt.messageId, messageId);
  assert.equal(current().state, "failed");
  assert.equal(current().recoverySignal, null);
  assert.throws(() => db.recoverAttempt("lead", recovery(id)), /reports/);
});

test("supervised recovery retains evidence, rejects stale writes and keeps dependencies locked", (t) => {
  const { db, taskId, assign, recovery, current, inspect } = fixture(t);
  const downstream = db.create("lead", "Publish", "Checks", [taskId]);
  const old = assign();
  const id = old.attemptId;
  db.claim("old", id);
  db.progress("old", id, "Draft saved");
  db.hook("old", "turn", "Interrupt");
  assert.equal(current().recoverySignal, "interrupted");
  db.send("old", "lead", "Unrelated mail");
  const input = recovery(id, "reconciled");
  const closed = db.recoverAttempt("lead", input);
  assert.equal(closed.disposition, "requeued");
  assert.deepEqual(
    db.inbox("lead").map((m) => m.kind),
    ["message"],
  );
  assert.equal(
    db.board("lead").deliveries.find((d) => d.kind === "interrupted").state,
    "acknowledged",
  );
  assert.equal(current().state, "queued");
  assert.equal(current().attempt_id, null);
  assert.equal(current().recoveriesRemaining, 1);
  assert.throws(
    () => db.register(undefined, old.pairingCode, "Old"),
    /Invalid/,
  );
  const next = assign("replacement");
  db.claim("replacement", next.attemptId);
  const before = db.board("lead");
  assert.deepEqual(db.recoverAttempt("lead", input), closed);
  assert.throws(
    () => db.recoverAttempt("lead", { ...input, inspection: "Different" }),
    /Conflicting/,
  );
  for (const action of [
    () => db.claim("old", id),
    () => db.progress("old", id, "late"),
    () => db.progress("old", id, "late blocker", true),
    () => db.finish("old", id, "completed", "late", "evidence"),
    () => db.finish("old", id, "failed", "late", "evidence"),
  ])
    assert.throws(action, /Superseded/);
  assert.deepEqual(db.board("lead"), before);
  assert.equal(before.attempts.filter((a) => a.ended_at === null).length, 1);
  assert.equal(inspect(id).attempt.outcome, "abandoned");
  assert.equal(inspect(id).attempt.progress, "Draft saved");
  assert.equal(inspect(id).attempt.evidence, input.partialWork);
  assert.equal(inspect(id).attempt.summary, input.inspection);
  assert.throws(
    () => db.assign("lead", downstream.taskId, "third", "Third"),
    /Waiting/,
  );
  const report = db.finish(
    "replacement",
    next.attemptId,
    "completed",
    "OK",
    "Checks pass",
  );
  db.acknowledge("lead", report.messageId, "accept", "Verified");
  assert.deepEqual(db.board("lead").readyTaskIds, [downstream.taskId]);
});

test("uncertain delegated effects require an explicit owner decision and resist ordinary acknowledgments", async (t) => {
  const { db, taskId, assign, recovery, current, objective } = fixture(
    t,
    "team",
  );
  const { attemptId: id } = assign();
  db.claim("old", id);
  const other = db.delegate(
    "lead",
    "Separate",
    "Read",
    "Check",
    "other",
    "Other",
  );
  db.claim("other", other.attemptId);
  const input = recovery(id, "uncertain");
  for (const who of ["other", "lead", "old"])
    assert.throws(() => db.recoverAttempt(who, input));
  assert.throws(() => db.inspectAttempt("other", id));
  assert.throws(() =>
    db.recoverAttempt("lead", { ...input, attemptId: objective.attemptId }),
  );
  const result = db.recoverAttempt("team", input);
  const msg = result.messageId;
  assert.equal(result.disposition, "escalated");
  assert.deepEqual(db.recoverAttempt("team", input), result);
  assert.deepEqual(
    db.inbox("lead").map((m) => m.kind),
    ["recovery"],
  );
  assert.deepEqual(db.board("lead").attentionTaskIds, [taskId]);
  assert.deepEqual(db.board("team").attentionTaskIds, []);
  assert.equal(current().recoverySignal, "recovery_hold");
  assert.equal(db.inbox("team").length, 0);
  assert.equal(
    (await dispatch(db, "lead", async (id) => assert.equal(id, "lead"))).count,
    1,
  );
  assert.throws(
    () => db.acknowledge("lead", msg, "ack", ""),
    /resolve_recovery/,
  );
  assert.throws(
    () => db.acknowledge("lead", msg, "requeue", "unsafe"),
    /resolve_recovery/,
  );
  assert.throws(() => db.cancel("team", taskId), /resolve_recovery/);
  assert.throws(
    () => db.run("UPDATE tasks SET state='queued' WHERE id=?", taskId),
    /hold/,
  );
  assert.throws(() => db.progress("old", id, "late"), /Superseded/);
  assert.throws(() => assign("replacement"), /queued/);
  assert.throws(
    () => db.finish("team", objective.attemptId, "completed", "done", "test"),
    /open/,
  );
  assert.throws(() => db.resolveRecovery("team", msg, "requeue", "OK", true));
  assert.throws(
    () => db.resolveRecovery("lead", msg, "requeue", "Unknown"),
    /Reconcile/,
  );
  const resolve = () =>
    db.resolveRecovery(
      "lead",
      msg,
      "requeue",
      "Verified no duplicate write",
      true,
    );
  const decision = resolve();
  assert.equal(current().state, "queued");
  const next = assign("replacement");
  assert.deepEqual(resolve(), decision);
  assert.equal(current().attempt_id, next.attemptId);
  assert.throws(
    () => db.resolveRecovery("lead", msg, "cancel", "oops"),
    /different/,
  );
  assert.equal(db.inbox("lead").length, 0);
});

test("third abandonment holds the task and cancellation never offers it again", (t) => {
  const { db, assign, recovery, current } = fixture(t);
  for (let i = 0; i < 2; i++) {
    const { attemptId } = assign();
    assert.equal(
      db.recoverAttempt("lead", recovery(attemptId)).disposition,
      "requeued",
    );
  }
  assert.equal(current().recoveriesRemaining, 0);
  const { attemptId } = assign();
  const result = db.recoverAttempt("lead", recovery(attemptId));
  assert.equal(result.disposition, "escalated");
  assert.match(db.inbox("lead")[0].body, /limit/);
  db.resolveRecovery("lead", result.messageId, "cancel", "Abandon the task");
  assert.equal(current().state, "cancelled");
  assert.throws(() => assign(), /queued/);
});

test("failure during recovery rolls back the attempt, queue, notice, and escalation", (t) => {
  const { db, assign, recovery } = fixture(t);
  const { attemptId } = assign();
  db.claim("old", attemptId);
  db.hook("old", "one", "Stop");
  const before = db.board("lead");
  db.db.exec(
    "CREATE TRIGGER abort_hold BEFORE INSERT ON events WHEN NEW.kind='recovery_hold' BEGIN SELECT RAISE(ABORT,'disk full'); END",
  );
  assert.throws(
    () => db.recoverAttempt("lead", recovery(attemptId, "uncertain")),
    /disk full/,
  );
  assert.deepEqual(db.board("lead"), before);
  assert.deepEqual(
    db.inbox("lead").map((m) => m.kind),
    ["stopped"],
  );
});
