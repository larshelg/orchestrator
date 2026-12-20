import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

function setup(t, delegated = true) {
  const store = new Store(":memory:");
  t.after(() => store.db.close());
  store.register("owner", undefined, "Lead");
  const reviewer = delegated ? "team" : "owner";
  if (delegated) {
    const range = { min: "medium", max: "high" };
    const { attemptId } = store.delegate(
      "owner",
      "Trial",
      "Read only",
      "Verify",
      reviewer,
      "Team",
      range,
    );
    assert.deepEqual(store.claim(reviewer, attemptId).workerEffortRange, range);
  }
  const { taskId } = store.create(reviewer, "Test", "Verify delivery");
  const assign = (effort, worker = "worker") =>
    store.assign(reviewer, taskId, worker, "Worker", effort);
  return { store, reviewer, taskId, assign };
}
const observation = {
  workerId: "worker",
  turnId: "turn-1",
  model: "test-model",
  effort: "medium",
};

test("delegated policy applies to Workers only, including stale clients and replacement attempts", (t) => {
  const { store, reviewer, taskId, assign } = setup(t);
  assert.throws(
    () =>
      store.delegate("owner", "Invalid", "Test", "Check", "other", "Other", {
        min: "high",
        max: "low",
      }),
    /range/,
  );
  assert.throws(() => assign("invalid"), /Unknown reasoning/);
  for (const effort of [undefined, "low", "xhigh"])
    assert.throws(() => assign(effort), /delegated range/);
  assert.equal(store.session("worker"), undefined);
  assert.throws(
    () =>
      store.run(
        "INSERT INTO attempts(task_id,worker) VALUES(?,?)",
        taskId,
        "owner",
      ),
    /range/,
  );
  const { attemptId: id, delivery } = assign("medium");
  assert.deepEqual(delivery.desktop, {
    threadId: "worker",
    thinking: "medium",
  });
  assert.deepEqual(delivery.localCliOptions, [
    "-c",
    'model_reasoning_effort="medium"',
  ]);
  assert.deepEqual(store.inspectAttempt(reviewer, id).delivery, delivery);
  assert.equal(store.inspectAttempt("worker", id).delivery, undefined);
  assert.equal(store.claim("worker", id).effort, "medium");
  const { messageId } = store.finish(
    "worker",
    id,
    "failed",
    "Missing case",
    "Evidence",
  );
  const review = (level) =>
    store.acknowledge(reviewer, messageId, "requeue", "Missed a race", level);
  for (const effort of ["medium", "low", "xhigh"])
    assert.throws(() => review(effort));
  assert.throws(() =>
    store.acknowledge(reviewer, messageId, "requeue", " ", "high"),
  );
  assert.equal(store.inbox(reviewer).length, 1);
  const receipt = review("high");
  assert.throws(() => assign("medium"), /previous review/);
  assert.throws(
    () =>
      store.run(
        "INSERT INTO attempts(task_id,worker,requested_effort) VALUES(?,?,'medium')",
        taskId,
        "worker",
      ),
    /previous review/,
  );
  const replacement = assign(undefined, "new");
  assert.equal(replacement.effort, "high");
  assert.deepEqual(review("high"), receipt);
  assert.throws(() => review(undefined), /different decision/);
  assert.throws(
    () => store.recordWorkerSettings(reviewer, id, observation),
    /Superseded/,
  );
  assert.equal(
    store.claim("new", replacement.attemptId).criteria,
    "Verify delivery",
  );
  const final = store.finish(
    "new",
    replacement.attemptId,
    "completed",
    "OK",
    "Test passed",
  );
  assert.throws(
    () =>
      store.acknowledge(reviewer, final.messageId, "requeue", "More", "xhigh"),
    /range/,
  );
  store.acknowledge(reviewer, final.messageId, "accept", "Verified");
  const previous = store.inspectAttempt(reviewer, id);
  assert.equal(previous.attempt.next_effort, "high");
  assert.equal(previous.retryReason, "Missed a race");
  assert.equal(store.inspectAttempt("worker", id).retryReason, undefined);
  assert.equal(previous.attempt.evidence, "Evidence");
  assert.equal(
    store.board(reviewer).attempts.filter((a) => a.task_id === taskId).length,
    2,
  );
});

test("only the assigned reviewer records one harness turn and a mismatch stays visible", (t) => {
  const { store, reviewer, assign } = setup(t);
  const { attemptId: id } = assign("medium");
  store.claim("worker", id);
  const record = (actor, input) => store.recordWorkerSettings(actor, id, input);
  assert.equal(
    store.inspectAttempt(reviewer, id).reasoningStatus,
    "unverified",
  );
  for (const id of ["worker", "owner"])
    assert.throws(() => record(id, observation));
  assert.throws(() => record(reviewer, { ...observation, workerId: "other" }));
  const mismatch = { ...observation, effort: "high" };
  assert.equal(record(reviewer, mismatch).status, "mismatch");
  assert.equal(record(reviewer, mismatch).status, "mismatch");
  assert.throws(() => record(reviewer, observation), /Conflicting/);
  const { messageId } = store.finish(
    "worker",
    id,
    "completed",
    "Done",
    "Proof",
  );
  assert.throws(
    () => store.acknowledge(reviewer, messageId, "requeue", "More", "high"),
    /higher/,
  );
  assert.throws(
    () => store.acknowledge(reviewer, messageId, "accept", "Proof", "high"),
    /requeue/,
  );
  store.acknowledge(reviewer, messageId, "requeue", "Correct settings");
  const retry = assign();
  assert.equal(retry.effort, "medium");
  assert.throws(
    () => store.recordWorkerSettings(reviewer, retry.attemptId, observation),
    /UNIQUE/,
  );
  assert.equal(store.inspectAttempt(reviewer, id).reasoningStatus, "mismatch");
});

test("defaults remain implicit and a blocker or unknown level cannot cause an increase", (t) => {
  const { store, assign, reviewer } = setup(t, false);
  const assignment = assign();
  assert.equal(assignment.delivery, undefined);
  const id = assignment.attemptId;
  assert.equal(store.claim("worker", id).effort, undefined);
  const blocker = store.progress("worker", id, "Need permission", true);
  assert.throws(() =>
    store.acknowledge(reviewer, blocker.messageId, "requeue", "More", "high"),
  );
  assert.equal(store.board(reviewer).tasks[0].state, "blocked");
  store.acknowledge(reviewer, blocker.messageId, "ack", "");
  store.progress("worker", id, "Resumed");
  const report = store.finish("worker", id, "completed", "Partial", "Evidence");
  const retry = () =>
    store.acknowledge(
      reviewer,
      report.messageId,
      "requeue",
      "Missing case",
      "high",
    );
  assert.throws(retry, /higher/);
  store.recordWorkerSettings(reviewer, id, observation);
  retry();
  assert.equal(assign().effort, "high");
});
