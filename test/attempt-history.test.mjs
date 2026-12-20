import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../dist/store.js";

test("a failed attempt and its receipt remain inspectable while a replacement runs", (t) => {
  const store = new Store(":memory:", () => 1000);
  t.after(() => store.db.close());
  store.register("lead", undefined, "Reviewer");
  const { taskId } = store.create("lead", "Build", "Run tests");
  const { attemptId: failedId } = store.assign("lead", taskId, "old", "First");
  store.claim("old", failedId);
  const failure = store.finish(
    "old",
    failedId,
    "failed",
    "Build failed",
    "Compiler exited with code 1",
  );
  store.acknowledge("lead", failure.messageId, "requeue", "Retry the build");

  const { attemptId: replacementId } = store.assign(
    "lead",
    taskId,
    "replacement",
    "Second",
  );
  store.claim("replacement", replacementId);
  const current = store.inspectAttempt("lead", replacementId);
  assert.equal(current.current, true);
  assert.equal(current.taskState, "running");
  assert.equal(current.attempt.worker, "replacement");
  assert.equal(current.receipt, null);

  const history = store.inspectAttempt("old", failedId);
  assert.equal(history.current, false);
  assert.equal(history.taskState, null);
  assert.equal(history.signal, null);
  assert.equal(history.attempt.id, failedId);
  assert.equal(history.attempt.outcome, "failed");
  assert.equal(history.attempt.summary, "Build failed");
  assert.equal(history.attempt.evidence, "Compiler exited with code 1");
  assert.equal(history.receipt.messageId, failure.messageId);
  assert.equal(history.receipt.kind, "failed");
  assert.equal(history.receipt.decision, "requeue");
  assert.equal(history.receipt.acknowledged_at, 1000);

  assert.throws(
    () => store.progress("old", failedId, "Late progress"),
    /Superseded attempt/,
  );
  assert.deepEqual(store.inspectAttempt("lead", replacementId), current);
  assert.deepEqual(store.inspectAttempt("old", failedId), history);
});

test("accepting a replacement preserves the requeued completion and its receipt", (t) => {
  let now = 1000;
  const db = new Store(":memory:", () => now);
  t.after(() => db.db.close());
  db.register("lead", undefined, "Pilot");
  const { taskId } = db.create(
    "lead",
    "Check greetings",
    "Cover both languages",
  );

  function complete(summary, evidence) {
    const { attemptId } = db.assign(
      "lead",
      taskId,
      "worker",
      "Check greetings",
    );
    db.claim("worker", attemptId);
    const { messageId } = db.finish(
      "worker",
      attemptId,
      "completed",
      summary,
      evidence,
    );
    return { attemptId, messageId };
  }

  const first = complete("Checked English", "Hello");
  db.acknowledge("lead", first.messageId, "requeue", "Include French");
  now = 2000;
  const replacement = complete("Checked both languages", "Hello, Bonjour");
  db.acknowledge("lead", replacement.messageId, "accept", "Verified both");

  assert.notEqual(first.attemptId, replacement.attemptId);
  assert.notEqual(first.messageId, replacement.messageId);
  const historical = db.inspectAttempt("lead", first.attemptId);
  assert.equal(historical.current, false);
  assert.equal(historical.taskState, null);
  assert.equal(historical.attempt.outcome, "completed");
  assert.equal(historical.attempt.evidence, "Hello");
  assert.deepEqual(
    { ...historical.receipt },
    {
      messageId: first.messageId,
      kind: "completed",
      decision: "requeue",
      acknowledged_at: 1000,
    },
  );

  const current = db.inspectAttempt("lead", replacement.attemptId);
  assert.equal(current.current, true);
  assert.equal(current.taskState, "done");
  assert.equal(current.attempt.outcome, "completed");
  assert.equal(current.attempt.evidence, "Hello, Bonjour");
  assert.deepEqual(
    { ...current.receipt },
    {
      messageId: replacement.messageId,
      kind: "completed",
      decision: "accept",
      acknowledged_at: 2000,
    },
  );
});
