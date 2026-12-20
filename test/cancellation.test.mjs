import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("cancelling a running attempt preserves progress and rejects late writes", (t) => {
  const db = new Store(":memory:");
  t.after(() => db.db.close());
  db.register("lead", undefined, "Pilot");
  const { taskId } = db.create("lead", "Review draft", "Check references");
  const { attemptId } = db.assign("lead", taskId, "worker", "Review draft");
  db.claim("worker", attemptId);
  db.progress("worker", attemptId, "Checked the first reference");

  const inspect = () => db.inspectAttempt("lead", attemptId);
  assert.equal(inspect().taskState, "running");
  assert.deepEqual(db.cancel("lead", taskId), { cancelled: true });

  const cancelled = inspect();
  assert.equal(cancelled.taskState, "cancelled");
  assert.equal(cancelled.attempt.outcome, "cancelled");
  assert.notEqual(cancelled.attempt.ended_at, null);
  assert.equal(cancelled.attempt.progress, "Checked the first reference");
  assert.equal(cancelled.receipt, null);

  const checkUnchanged = () => {
    assert.deepEqual(inspect(), cancelled);
    assert.deepEqual(db.inbox("lead"), []);
  };
  checkUnchanged();
  assert.throws(
    () => db.progress("worker", attemptId, "Late update"),
    /Claim an open assignment first/,
  );
  checkUnchanged();
  for (const outcome of ["completed", "failed"]) {
    assert.throws(
      () => db.finish("worker", attemptId, outcome, "Late report", "Evidence"),
      /Conflicting or cancelled report/,
    );
    checkUnchanged();
  }
});
