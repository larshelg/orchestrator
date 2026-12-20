import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("a worker cannot inspect, update or finish a sibling's running attempt", (t) => {
  const store = new Store(":memory:", () => 1000);
  t.after(() => store.db.close());
  store.register("lead", undefined, "Reviewer");

  function start(worker) {
    const { taskId } = store.create("lead", worker, "One pass");
    const { attemptId } = store.assign("lead", taskId, worker, worker);
    store.claim(worker, attemptId);
    return attemptId;
  }

  const a = start("alice");
  const b = start("bob");
  const snapshot = () => ({
    alice: store.inspectAttempt("alice", a),
    bob: store.inspectAttempt("bob", b),
    inbox: store.inbox("lead"),
  });
  const before = snapshot();
  assert.equal(before.alice.taskState, "running");
  assert.equal(before.bob.taskState, "running");

  function rejected(operation, error) {
    assert.throws(operation, error);
    assert.deepEqual(snapshot(), before);
  }

  rejected(
    () => store.inspectAttempt("alice", b),
    /Attempt outside your scope/,
  );
  rejected(
    () => store.progress("alice", b, "Wrong worker"),
    /Assignment not found for this worker/,
  );
  rejected(
    () => store.finish("alice", b, "completed", "Done", "One pass"),
    /Assignment not found for this worker/,
  );
});
