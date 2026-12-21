// Experiment 4. Only this disposable fixture understands pilot_requests.
// Reconstruct the grant from the saved intent and board, never from chat text.

import assert from "node:assert/strict";
import { once } from "node:events";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { Store } from "../dist/store.js";
import {
  criteriaFor,
  deliverReserved,
  reserveResearch,
} from "./research-fixture.mjs";

function scan(db, reviewer) {
  db.coordinator(reviewer);
  return db.all(
    `SELECT id FROM pilot_requests WHERE reviewer=? AND reserved=1
    AND task IS NOT NULL AND attempt IS NULL`,
    reviewer,
  );
}

export function researchGrant(db, reviewer, id, bound) {
  const row = db.one(
    `SELECT p.worker, p.task AS taskId, p.question, t.criteria, a.id AS attemptId
        FROM pilot_requests p JOIN tasks t ON t.id=p.task
        JOIN attempts a ON a.id=t.attempt_id AND a.task_id=t.id AND a.worker=p.worker
        WHERE p.id=? AND p.reviewer=? AND p.mode='read-only-research'
        AND p.reserved=1 AND ${bound ? "p.attempt=a.id" : "p.attempt IS NULL"}
        AND t.owner=p.reviewer AND t.reviewer=p.reviewer AND t.title='Worker catalog research'
        AND NOT EXISTS (SELECT 1 FROM attempts other WHERE other.task_id=t.id AND other.id<>a.id)`,
    id,
    reviewer,
  );
  if (!row || row.criteria !== criteriaFor(row.question)) return;
  return {
    reviewer,
    worker: row.worker,
    taskId: row.taskId,
    attemptId: row.attemptId,
    path: db.db.location(),
    mode: "read-only-research",
  };
}
export async function resumeRequest(db, reviewer, id, send, expectedAttempt) {
  const reservation = db.transaction(() => {
    const grant = researchGrant(db, reviewer, id, false);
    if (
      !grant ||
      (expectedAttempt !== undefined && grant.attemptId !== expectedAttempt)
    )
      return;
    if (!reserveResearch(db, { reviewer, worker: grant.worker }, grant)) return;
    assert.equal(
      db.run(
        "UPDATE pilot_requests SET attempt=? WHERE id=? AND attempt IS NULL",
        grant.attemptId,
        id,
      ).changes,
      1,
    );
    return grant;
  });
  if (reservation) await deliverReserved(db, reservation, send);
}

// Forked only by the pilot. Every process starts with a board and reviewer,
// without a request ID, Worker, task ID, attempt ID or previous connection.
if (import.meta.main) {
  assert(process.send);
  const db = new Store(
    join(process.cwd(), "board.sqlite"),
    Date.now,
    "",
    "existing",
  );
  try {
    const reviewer = process.env.REVIEWER;
    const pending = scan(db, reviewer);
    process.send(pending.length);
    const [start] = await once(process, "message");
    assert.equal(start, "start");
    for (const { id } of pending)
      await resumeRequest(db, reviewer, id, async (to, text) => {
        if (process.env.INTERRUPT === "before-send")
          process.kill(process.pid, "SIGKILL");
        appendFileSync("effects.jsonl", `${JSON.stringify({ to, text })}\n`);
        if (process.env.INTERRUPT === "after-send")
          process.kill(process.pid, "SIGKILL");
      });
  } finally {
    db.db.close();
    process.disconnect();
  }
}
