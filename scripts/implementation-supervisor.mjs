// Stage 9.3. One disposable Experiment 12 grant. The only transport here is
// Experiment 5's simulated receiver. Never fall through to a real sender.
import { randomUUID } from "node:crypto";
import { appendFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { deliverDesktop } from "../dist/desktop-delivery.js";
import {
  assignment,
  current,
  requireScope,
} from "./implementation-channel.mjs";
import {
  ImplementationBoard,
  supervisorProof,
} from "./implementation-review.mjs";
import { deliveryKey, simulatedQueue } from "./research-reconcile.mjs";

const prompt = (id) => `Check your Coordinator assignment. Attempt ${id}.`;

// Trusted fixture operator, after the reviewer has selected a request and
// Worker. The requester key cannot launch a supervisor or authorize retry.
export function authorize(db, reviewer, id, worker) {
  const key = randomUUID();
  db.transaction(() => {
    const row = db.one(
      "SELECT * FROM implementation_grant WHERE reviewer=? AND request=? AND task IS NULL AND attempt IS NULL AND supervisor IS NULL",
      reviewer,
      id,
    );
    requireScope(row && row.board === db.db.location() && !row.revoked);
    db.coordinator(reviewer);
    requireScope(reviewer !== z.uuid().parse(worker));
    // An ordinary dispatcher also knows how to reserve work. Only this
    // disposable board requires a function on the lock holder's connection.
    // Claims settle sends by UPDATE and remain available to direct clients.
    db.db.exec(`CREATE TRIGGER supervised_send BEFORE INSERT ON desktop_sends
      WHEN NOT supervisor_owns(NEW.attempt_id)
      BEGIN SELECT RAISE(ABORT,'Missing supervisor'); END;`);
    db.run(
      "UPDATE implementation_grant SET worker=?,supervisor=?",
      worker,
      supervisorProof(key, { ...row, worker }),
    );
  });
  return key;
}

function approved(db, key, reviewer) {
  const row = db.one(
    "SELECT * FROM implementation_grant WHERE reviewer=? AND revoked=0",
    reviewer,
  );
  requireScope(
    row?.supervisor &&
      row.board === db.db.location() &&
      row.supervisor === supervisorProof(key, row),
  );
  return row;
}

async function execute(db, row, key, queue, retry, cut) {
  const { reviewer, worker, request: id, board: path } = row;
  if (!row.attempt) {
    if (row.allocating || row.task) return "inspect_checkout";
    cut("allocating", db);
    const result = db.assignRequest(id, worker, key);
    row.task = result.taskId;
    row.attempt = result.attemptId;
  }
  const { attempt, task } = row;
  const item = assignment(db, row, current(db, row));
  if (item.state !== "assigned") return item.state;
  requireScope(item.retired === null);
  const ticket = (generation) =>
    deliveryKey(
      id,
      { path, reviewer, worker, taskId: task, attemptId: attempt },
      generation,
      prompt,
    );
  const receipt = db.one(
    "SELECT state,generation FROM desktop_sends WHERE attempt_id=? AND purpose='assignment'",
    attempt,
  );
  let retryReservation;
  if (receipt) {
    const { state, generation } = receipt;
    if (state === "received" || state === "queued") return state;
    const original = ticket(generation);
    const outcome = queue.inspect(original);
    if (outcome === "queued") {
      // A concurrent claim takes precedence over even a confirmed enqueue.
      const change = db.run(
        `UPDATE desktop_sends SET state='queued',updated_at=?
        WHERE attempt_id=? AND purpose='assignment' AND generation=? AND state=?`,
        db.now(),
        attempt,
        generation,
        state,
      );
      return change.changes ? "reconciled" : "inspect_send";
    }
    if (outcome !== "closed" || retry !== original || generation !== 1)
      return "inspect_send";
    retryReservation = { purpose: "assignment", generation };
  }
  cut("reserving", db);
  const sent = await deliverDesktop(
    db,
    { reviewer, worker, attempt, reply: false },
    async (to, text) => {
      const delivery = ticket(retryReservation ? 2 : 1);
      // Count actual calls separately from the receiver's unique tickets.
      appendFileSync(
        join(dirname(path), "calls.jsonl"),
        `${JSON.stringify({ to, text, key: delivery })}\n`,
      );
      requireScope(to === worker && queue.accept(delivery, text));
      cut("accepted", db);
    },
    retryReservation,
  );
  return sent?.state ?? "inspect_send";
}

export async function supervise(env, cut = () => {}) {
  const {
    COORDINATOR_DB: path,
    COORDINATOR_WORKSPACE_ROOT: root,
    REVIEWER: reviewer,
    PILOT_SUPERVISOR_KEY: key,
    PILOT_RETRY: retry,
  } = env;
  delete env.PILOT_SUPERVISOR_KEY;
  delete env.PILOT_RETRY;
  requireScope(path && isAbsolute(path));
  const board = realpathSync.native(path);
  const file = statSync(board, { bigint: true });
  requireScope(file.isFile() && file.nlink === 1n);
  const db = new ImplementationBoard(board, root, reviewer);
  let lock, queue;
  try {
    requireScope(approved(db, key, reviewer).root === realpathSync(root));
    // Same lifetime lock as verification-vm. No board data in this file.
    // Keep its name stable even on clean shutdown.
    lock = new DatabaseSync(`${board}.supervisor`);
    lock.exec("BEGIN IMMEDIATE");
    queue = simulatedQueue(dirname(board), false, prompt);
    const row = approved(db, key, reviewer);
    db.db.function("supervisor_owns", (attempt) =>
      Number(lock.isTransaction && row.attempt === attempt),
    );
    const state = await execute(db, row, key, queue, retry, cut);
    // Observe the direct clients independently. A later claim settles an
    // uncertain send. Monitoring never launches a second attempt or send.
    let stopped = false;
    const stop = () => {
      stopped = true;
    };
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
    console.log(state);
    let previous;
    while (!stopped) {
      const live = statSync(board, { bigint: true });
      requireScope(
        live.dev === file.dev && live.ino === file.ino && live.nlink === 1n,
      );
      const grant = approved(db, key, reviewer);
      const task = db.one(
        "SELECT state FROM tasks WHERE id=? AND attempt_id=?",
        grant.task,
        grant.attempt,
      );
      if (task && task.state !== previous) console.log(task.state);
      previous = task?.state;
      await sleep(100);
    }
  } finally {
    queue?.close();
    db.db.close();
    lock?.close();
  }
}
if (import.meta.main) {
  try {
    await supervise(process.env);
  } catch (err) {
    console.error(err.errcode === 5 ? "Busy" : "Inspection required");
    process.exitCode = 1;
  }
}
