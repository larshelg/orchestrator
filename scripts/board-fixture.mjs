// @ts-check
// Deterministic high-volume fixture for the Stage 8 board budget.
/**
 * @param {import("../src/store.js").Store} db
 * @param {string} owner
 * @param {number} completed
 */
export function seedBoard(db, owner, completed) {
  db.register(owner, undefined, "Release coordinator");
  /** @param {number} n */
  const start = (n) => {
    const worker = `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    const { taskId } = db.create(owner, `Package ${n}`, "Check the release");
    const { attemptId } = db.assign(owner, taskId, worker, `Worker ${n}`);
    db.claim(worker, attemptId);
    return { worker, attemptId, taskId };
  };
  for (let n = 1; n <= completed; n++) {
    const { worker, attemptId } = start(n);
    const report = db.finish(
      worker,
      attemptId,
      "completed",
      "Checked",
      "x".repeat(4000),
    );
    db.acknowledge(owner, report.messageId, "accept", "Verified");
  }
  const quiet = start(completed + 1);
  db.run(
    "UPDATE tasks SET updated_at=updated_at-960000 WHERE id=?",
    quiet.taskId,
  );
  const blocked = start(completed + 2);
  db.progress(blocked.worker, blocked.attemptId, "Which target?", true);
  const pending = start(completed + 3);
  db.finish(
    pending.worker,
    pending.attemptId,
    "completed",
    "Candidate ready",
    "y".repeat(4000),
  );
  for (let n = 0; n < 5; n++) db.create(owner, `Next ${n}`, "Run the checks");
  return { quiet, blocked, pending };
}
