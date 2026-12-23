import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";
import { dispatch } from "../dist/dispatcher.js";

function start(t) {
  let now = 1000;
  const db = new Store(":memory:", () => now);
  t.after(() => db.db.close());
  db.register("lead", undefined, "Pilot");
  const { taskId } = db.create("lead", "Greeting", "One pass");
  const { attemptId } = db.assign("lead", taskId, "worker", "Greeting");
  db.claim("worker", attemptId);
  const finish = () =>
    db.finish("worker", attemptId, "completed", "All good", "1 passed");
  return {
    db,
    taskId,
    attemptId,
    finish,
    advance: () => {
      now += 1_000_000;
    },
    deliveries: () => db.board("lead").deliveries,
  };
}

test("a failed inbox write rolls back the report, task, event and attempt", (t) => {
  const { db, finish } = start(t);
  db.db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON deliveries BEGIN SELECT RAISE(ABORT, 'full'); END",
  );
  const before = db.board("lead");
  assert.throws(finish, /full/);
  assert.deepEqual(db.board("lead"), before);
  assert.deepEqual(db.inbox("lead"), []);
});
test("reports and decisions are idempotent, conflicting writes cannot bypass review", (t) => {
  const { db, attemptId, finish } = start(t);
  const { messageId } = finish();
  assert.equal(finish().messageId, messageId);
  assert.throws(
    () => db.finish("worker", attemptId, "failed", "Oops", "none"),
    /Conflicting/,
  );
  assert.equal(db.inbox("lead").length, 1);
  assert.throws(() => db.acknowledge("lead", messageId, "ack", ""), /Review/);
  const review = () => db.acknowledge("lead", messageId, "accept", "Verified");
  assert.deepEqual(review(), review());
  assert.throws(
    () => db.acknowledge("lead", messageId, "requeue", ""),
    /Already/,
  );
  assert.equal(db.board("lead").tasks[0].state, "done");
  assert.equal(
    db.board("lead").events.filter((e) => e.kind === "accept").length,
    1,
  );
  assert.deepEqual(db.inbox("lead"), []);
});
test("reject cross-board claims, late reports and approval of failed work", (t) => {
  const { db, attemptId, taskId } = start(t);
  db.register("other", undefined, "Separate");
  assert.throws(() => db.progress("other", attemptId, "oops"));
  assert.throws(() => db.send("worker", "other", "oops"));
  assert.throws(() => db.cancel("worker", taskId));
  const { messageId } = db.finish(
    "worker",
    attemptId,
    "failed",
    "failed",
    "1 failing test",
  );
  assert.throws(() => db.acknowledge("lead", messageId, "accept", ""));
  db.acknowledge("lead", messageId, "requeue", "Retry");
  const next = db.assign("lead", taskId, "worker", "Retry");
  assert.throws(() => db.progress("worker", attemptId, "late"), /Superseded/);
  db.cancel("lead", taskId);
  assert.throws(() => db.claim("worker", next.attemptId));
  assert.equal(db.board("lead").attempts.length, 2);
});
test("recipient batches, concurrent leases, quick ack and new arrivals", async (t) => {
  const { db, finish, deliveries } = start(t);
  const { messageId } = finish();
  db.send("worker", "lead", "Ready");
  const pending = dispatch(db, "lead", async () => {
    db.acknowledge("lead", messageId, "accept", "Verified");
    db.send("worker", "lead", "One more");
    assert.equal(
      (await dispatch(db, "lead", async () => assert.fail())).count,
      0,
    );
  });
  assert.equal((await pending).count, 2);
  assert.deepEqual(
    deliveries().map((d) => d.state),
    ["pending", "awaiting_ack", "acknowledged"],
  );
  assert.equal(db.inbox("lead").length, 2);
});
test("a failed batch keeps each message's retry delay and limit", async (t) => {
  const { db, finish, advance, deliveries } = start(t);
  const offline = async () => {
    throw Error("offline");
  };
  finish();
  for (let count = 1; count <= 3; count++) {
    if (count > 1) {
      advance();
      db.send("worker", "lead", "Another update");
    }
    assert.equal((await dispatch(db, "lead", offline)).count, count);
  }
  assert.deepEqual(
    deliveries().map((d) => [d.tries, d.state, d.next_at - db.now()]),
    [
      [1, "pending", 120_000],
      [2, "pending", 300_000],
      [3, "needs_attention", 900_000],
    ],
  );
});
test("lost leases, missing acknowledgments, bounded retries and manual retry", async (t) => {
  const { db, finish, advance, deliveries } = start(t);
  const { messageId } = finish();
  let release;
  const lost = dispatch(
    db,
    "lead",
    () =>
      new Promise((r) => {
        release = r;
      }),
  );
  advance();
  await dispatch(db, "lead", async () => {
    throw Error("offline");
  });
  release();
  await lost;
  assert.match(deliveries()[0].last_error, /DELIVERY_FAILED/);
  advance();
  await dispatch(db, "lead", async () => {});
  assert.equal(deliveries()[0].state, "awaiting_ack");
  advance();
  assert.equal(
    (await dispatch(db, "lead", async () => assert.fail())).count,
    0,
  );
  assert.equal(deliveries()[0].state, "needs_attention");
  db.retry("lead", messageId);
  assert.equal(deliveries()[0].state, "pending");
  assert.equal(db.inbox("lead").length, 1);
});
test("a stop hook flags a running worker only once and never completes its task", (t) => {
  const { db, finish } = start(t);
  db.hook("lead", "1", "Stop");
  db.hook("worker", "2", "Stop");
  db.hook("worker", "2", "Stop");
  assert.equal(db.inbox("lead").length, 1);
  assert.equal(db.board("lead").tasks[0].state, "running");
  finish();
  db.hook("worker", "3", "Stop");
  assert.equal(db.inbox("lead").length, 2);
});
test("busy hints postpone delivery until stop and expire if the desktop exits", async (t) => {
  const { db, finish, advance } = start(t);
  finish();
  const send = async () => {};
  db.hook("lead", "a", "UserPromptSubmit");
  assert.equal((await dispatch(db, "lead", send)).count, 0);
  db.hook("lead", "a", "Stop");
  assert.equal((await dispatch(db, "lead", send)).count, 1);
  db.hook("lead", "b", "UserPromptSubmit");
  advance();
  assert.equal((await dispatch(db, "lead", send)).count, 1);
});

test("team membership, messages, evidence and retries are scoped even on the same board", async (t) => {
  const { db, taskId } = start(t);
  for (const name of ["blue", "red"]) {
    const objective = db.delegate("lead", name, name, name, name, name);
    const code = db.issuePairingCode(name, name).pairingCode;
    assert.throws(() => db.register(undefined, objective.pairingCode, ""));
    assert.equal(db.register(undefined, code, "").role, "orchestrator");
    db.claim(name, objective.attemptId);
  }
  const child = db.create("blue", "private title", "private criteria");
  assert.throws(() => db.delegate("blue", "x", "x", "x", "other", "x"));
  for (const actor of ["red", "lead"]) {
    assert.throws(() => db.assign(actor, child.taskId, "bad", "x"));
    assert.throws(() => db.cancel(actor, child.taskId));
  }
  assert.throws(() => db.cancel("blue", taskId));
  assert.throws(() => db.assign("blue", child.taskId, "worker", "bad"));
  const { attemptId } = db.assign(
    "blue",
    child.taskId,
    "blue-worker",
    "private label",
  );
  db.claim("blue-worker", attemptId);
  db.hook("blue-worker", "turn", "Stop");
  assert.equal(db.inbox("blue")[0].kind, "stopped");
  assert.throws(() => db.send("blue-worker", "lead", "invalid"));
  assert.throws(() => db.send("red", "blue-worker", "invalid"));
  assert.throws(() => db.send("blue", "red", "invalid"));
  db.send("lead", "blue", "private direction");
  db.send("blue", "blue-worker", "private request");
  const { messageId } = db.finish(
    "blue-worker",
    attemptId,
    "failed",
    "private result",
    "private evidence",
  );
  db.run(
    "UPDATE deliveries SET state='needs_attention' WHERE message_id=?",
    messageId,
  );
  assert.throws(() => db.retry("red", messageId));
  assert.throws(() => db.retry("lead", messageId));
  db.retry("blue", messageId);
  assert.throws(() => db.acknowledge("red", messageId, "requeue", "wrong"));
  const decision = () =>
    db.acknowledge("blue", messageId, "escalate", "private issue");
  decision();
  decision();
  assert.equal(db.inbox("lead").length, 1);
  assert.equal(db.inbox("lead")[0].kind, "escalation");
  assert.equal(
    db.board("blue").tasks.find((t) => t.orchestrator).state,
    "blocked",
  );
  assert.equal(db.board("red").tasks.length, 1);
  assert.doesNotMatch(JSON.stringify(db.board("red")), /private|blue-worker/);
  assert.equal(db.board("lead").tasks.length, 4);
  assert.equal(db.board("lead").orchestrators.length, 2);
});

test("objective rework keeps the same reviewer, team and evidence", (t) => {
  const { db } = start(t);
  const first = db.delegate(
    "lead",
    "Audit",
    "Read only",
    "Check work",
    "team",
    "Team",
  );
  db.claim("team", first.attemptId);
  const child = db.create("team", "Check", "Result");
  const work = db.assign("team", child.taskId, "helper", "Helper");
  db.claim("helper", work.attemptId);
  assert.throws(() => db.cancel("lead", first.taskId), /Resolve/);
  const report = db.finish(
    "helper",
    work.attemptId,
    "completed",
    "Done",
    "Evidence",
  );
  assert.throws(
    () => db.finish("team", first.attemptId, "completed", "Early", "None"),
    /Resolve/,
  );
  db.acknowledge("team", report.messageId, "accept", "Checked");
  const result = db.finish(
    "team",
    first.attemptId,
    "completed",
    "First",
    "Draft",
  );
  const review = () =>
    db.acknowledge("lead", result.messageId, "requeue", "Revise");
  assert.deepEqual(review(), review());
  assert.throws(
    () => db.assign("lead", first.taskId, "replacement", "Other"),
    /original Orchestrator/,
  );
  const next = db.assign("lead", first.taskId, "team", "Team");
  assert.notEqual(next.attemptId, first.attemptId);
  assert.throws(
    () => db.progress("team", first.attemptId, "late"),
    /Superseded/,
  );
  db.claim("team", next.attemptId);
  assert.equal(
    db.board("team").tasks.find((t) => t.id === child.taskId).state,
    "done",
  );
  const final = db.finish(
    "team",
    next.attemptId,
    "completed",
    "Revised",
    "Revision",
  );
  db.acknowledge("lead", final.messageId, "accept", "Confirmed");
  const attempts = db
    .board("team")
    .attempts.filter((a) => a.task_id === first.taskId);
  assert.deepEqual(
    attempts.map((a) => a.evidence),
    ["Revision", "Draft"],
  );
  assert.throws(() => db.create("team", "extra", "late"), /Claim/);
});

test("a failed objective assignment rolls back the session, task, events and code", (t) => {
  const { db } = start(t);
  const before = db.board("lead");
  db.db.exec(
    "CREATE TRIGGER reject_attempt BEFORE INSERT ON attempts BEGIN SELECT RAISE(ABORT, 'no space'); END",
  );
  assert.throws(
    () => db.delegate("lead", "X", "Y", "Z", "orchestrator", "Team"),
    /no space/,
  );
  assert.equal(db.session("orchestrator"), undefined);
  assert.deepEqual(db.board("lead"), before);
});
