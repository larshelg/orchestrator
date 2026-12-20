import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("only the assigned reviewer can accept a worker's terminal receipt", (t) => {
  const store = new Store(":memory:", () => 1000);
  t.after(() => store.db.close());
  store.register("lead", undefined, "Coordinator");
  for (const reviewer of ["blue", "red"]) {
    const objective = store.delegate(
      "lead",
      reviewer,
      "Audit",
      "Check rows",
      reviewer,
      reviewer,
    );
    store.claim(reviewer, objective.attemptId);
  }

  const { taskId } = store.create("blue", "Validate rows", "All rows valid");
  const { attemptId } = store.assign("blue", taskId, "worker", "Validator");
  store.claim("worker", attemptId);
  const { messageId } = store.finish(
    "worker",
    attemptId,
    "completed",
    "All valid",
    "12 rows checked",
  );

  function snapshot() {
    const { tasks, deliveries } = store.board("blue");
    return {
      task: tasks.find((task) => task.id === taskId),
      delivery: deliveries.find((row) => row.message_id === messageId),
      inbox: store.inbox("blue"),
      otherInbox: store.inbox("red"),
    };
  }

  const before = snapshot();
  assert.equal(before.task.state, "review");
  assert.equal(before.task.reviewer, "blue");
  assert.equal(before.delivery.state, "pending");
  assert.equal(before.delivery.recipient, "blue");
  assert.deepEqual(
    before.inbox.map((message) => message.id),
    [messageId],
  );
  assert.deepEqual(before.otherInbox, []);

  const accept = (reviewer) =>
    store.acknowledge(reviewer, messageId, "accept", "Verified");
  assert.throws(() => accept("red"), /Inbox message not found/);
  assert.deepEqual(snapshot(), before);

  assert.deepEqual(accept("blue"), { messageId, decision: "accept" });
  const after = snapshot();
  assert.equal(after.task.state, "done");
  assert.equal(after.delivery.state, "acknowledged");
  assert.deepEqual(after.inbox, []);
});
