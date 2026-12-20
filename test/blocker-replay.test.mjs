import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("replaying a blocker acknowledgment preserves the resumed attempt", (t) => {
  const db = new Store(":memory:", () => 1000);
  t.after(() => db.db.close());
  db.register("lead", undefined, "Pilot");
  const { taskId } = db.create("lead", "Validate fixture", "Check all rows");
  const { attemptId } = db.assign("lead", taskId, "worker", "Validator");
  db.claim("worker", attemptId);

  const { messageId } = db.progress(
    "worker",
    attemptId,
    "Missing fixture",
    true,
  );
  const acknowledge = (note) => db.acknowledge("lead", messageId, "ack", note);
  const receipt = acknowledge("Fixture supplied");
  assert.deepEqual(receipt, { messageId, decision: "ack" });
  const blocked = db.board("lead");
  assert.equal(blocked.tasks[0].state, "blocked");
  assert.equal(blocked.tasks[0].attempt_id, attemptId);
  assert.equal(blocked.attempts[0].ended_at, null);
  assert.deepEqual(db.inbox("lead"), []);

  db.progress("worker", attemptId, "Checking rows");
  const resumed = db.board("lead");
  assert.equal(resumed.tasks[0].state, "running");
  assert.equal(resumed.tasks[0].attempt_id, attemptId);
  assert.equal(resumed.attempts[0].id, attemptId);
  assert.equal(resumed.attempts[0].progress, "Checking rows");
  assert.equal(resumed.events[0].kind, "progress");
  assert.equal(resumed.events[0].attempt_id, attemptId);
  assert.equal(
    resumed.events.filter((event) => event.kind === "ack").length,
    1,
  );

  assert.deepEqual(acknowledge("Fixture supplied"), receipt);
  assert.deepEqual(db.board("lead"), resumed);
  assert.deepEqual(db.inbox("lead"), []);
  assert.throws(() => acknowledge("Still missing"), /Already acknowledged/);
  assert.deepEqual(db.board("lead"), resumed);
  assert.deepEqual(db.inbox("lead"), []);
});
