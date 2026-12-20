import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("a second assignment is rejected atomically until the worker's attempt ends", (t) => {
  const store = new Store(":memory:", () => 1000);
  t.after(() => store.db.close());
  store.register("lead", undefined, "Reviewer");
  const { taskId: first } = store.create("lead", "First", "Check draft");
  const { taskId: second } = store.create("lead", "Second", "Check references");
  const { attemptId } = store.assign("lead", first, "worker", "First");
  store.claim("worker", attemptId);
  const assignSecond = () => store.assign("lead", second, "worker", "Second");

  const before = store.board("lead");
  assert.deepEqual(before.availableWorkerIds, []);
  assert.throws(assignSecond, /Worker already has an open assignment/);

  const after = store.board("lead");
  assert.deepEqual(after, before);
  assert.partialDeepStrictEqual(
    after.tasks.find((task) => task.id === first),
    {
      state: "running",
      attempt_id: attemptId,
    },
  );
  assert.partialDeepStrictEqual(
    after.tasks.find((task) => task.id === second),
    {
      state: "queued",
      attempt_id: null,
    },
  );
  assert.equal(after.attempts.length, 1);
  assert.partialDeepStrictEqual(after.attempts[0], {
    id: attemptId,
    task_id: first,
    worker: "worker",
    ended_at: null,
  });

  store.cancel("lead", first);
  assert.deepEqual(store.board("lead").availableWorkerIds, ["worker"]);
  const next = assignSecond();
  assert.notEqual(next.attemptId, attemptId);
  assert.equal(store.claim("worker", next.attemptId).taskId, second);
});
