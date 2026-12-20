import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("a cancelled prerequisite blocks assignment without changing the board", (t) => {
  const db = new Store(":memory:", () => 1000);
  t.after(() => db.db.close());
  db.register("lead", undefined, "Coordinator");
  const { taskId: review } = db.create("lead", "Review draft", "Check sources");
  const { taskId: publish } = db.create("lead", "Publish", "Verify link", [
    review,
  ]);
  const { taskId: archive } = db.create(
    "lead",
    "Archive notes",
    "Verify backup",
  );

  db.cancel("lead", review);
  const before = db.board("lead");
  const dependent = before.tasks.find((task) => task.id === publish);
  assert.equal(dependent.state, "queued");
  assert.equal(dependent.attempt_id, null);
  assert.deepEqual(dependent.prerequisites, [
    { id: review, title: "Review draft", state: "cancelled" },
  ]);
  assert.equal(dependent.ready, false);
  assert.deepEqual(before.readyTaskIds, [archive]);

  assert.throws(
    () => db.assign("lead", publish, "worker", "Worker"),
    /Waiting for acceptance of .*Review draft \(cancelled\)/,
  );
  assert.deepEqual(db.board("lead"), before);
  assert.equal(db.session("worker"), undefined);

  const { attemptId } = db.assign("lead", archive, "worker", "Worker");
  assert.equal(db.claim("worker", attemptId).taskId, archive);
});
