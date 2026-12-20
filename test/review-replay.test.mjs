import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("replaying an earlier review preserves the fresh attempt", (t) => {
  const db = new Store(":memory:", () => 1000);
  t.after(() => db.db.close());
  db.register("lead", undefined, "Pilot");
  const { taskId } = db.create("lead", "Validate fixture", "Check all rows");
  const first = db.assign("lead", taskId, "worker", "Validator");
  db.claim("worker", first.attemptId);
  const { messageId } = db.finish(
    "worker",
    first.attemptId,
    "completed",
    "Checked sample",
    "One row passed",
  );
  const requeue = () =>
    db.acknowledge("lead", messageId, "requeue", "Check remaining rows");
  const receipt = requeue();
  assert.deepEqual(receipt, { messageId, decision: "requeue" });

  const { attemptId } = db.assign("lead", taskId, "worker", "Validator");
  assert.notEqual(attemptId, first.attemptId);
  db.claim("worker", attemptId);
  db.progress("worker", attemptId, "Checking remaining rows");
  const running = db.board("lead");
  assert.equal(running.tasks[0].state, "running");
  assert.equal(running.tasks[0].attempt_id, attemptId);
  assert.equal(
    running.events.filter((event) => event.kind === "requeue").length,
    1,
  );
  assert.deepEqual(db.inbox("lead"), []);

  assert.deepEqual(requeue(), receipt);
  assert.deepEqual(db.board("lead"), running);
  assert.deepEqual(db.inbox("lead"), []);

  assert.throws(
    () => db.acknowledge("lead", messageId, "accept", "Sample sufficient"),
    /Already acknowledged/,
  );
  assert.deepEqual(db.board("lead"), running);
  assert.deepEqual(db.inbox("lead"), []);
});
