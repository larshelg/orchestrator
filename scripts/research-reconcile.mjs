// Experiment 5. A scripted queue with stronger evidence than a local timeout.
// Only the queue decides whether a delivery key was accepted or permanently
// closed. Absence of a row is never evidence of non-delivery.
import assert from "node:assert/strict";
import { once } from "node:events";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { Store } from "../dist/store.js";
import {
  deliverReserved,
  eligibleResearch,
  promptFor,
} from "./research-fixture.mjs";
import { researchGrant } from "./research-restart.mjs";

const deliveryTicket = z.tuple([
  z.string(),
  z.uuid(),
  z.uuid(),
  z.uuid(),
  z.int().positive(),
  z.int().positive(),
  z.literal("assignment"),
  z.int().positive(),
  z.string(),
]);

export function simulatedQueue(
  dir,
  create = false,
  promptForAttempt = promptFor,
) {
  const ledger = new DatabaseSync(join(dir, "transport.sqlite"), {
    timeout: 5000,
  });
  if (create)
    ledger.exec(`CREATE TABLE outcomes(ticket TEXT PRIMARY KEY, outcome TEXT NOT NULL
    CHECK(outcome IN ('queued','closed')), prompt TEXT)`);
  const put = ledger.prepare(
    "INSERT INTO outcomes VALUES(?,?,?) ON CONFLICT(ticket) DO NOTHING",
  );
  const lookup = ledger.prepare("SELECT outcome FROM outcomes WHERE ticket=?");
  return {
    close: () => ledger.close(),
    inspect: (ticket) => lookup.get(ticket)?.outcome ?? "unknown",
    // A terminal rejection and a delayed enqueue compete for the same key.
    sealAbsent: (ticket) => put.run(ticket, "closed", null).changes === 1,
    accept: (ticket, prompt) => {
      const key = deliveryTicket.parse(JSON.parse(ticket));
      if (key[8] !== prompt || prompt !== promptForAttempt(key[5]))
        return false;
      return put.run(ticket, "queued", prompt).changes === 1;
    },
    prompts: () =>
      ledger
        .prepare("SELECT ticket,prompt FROM outcomes WHERE outcome='queued'")
        .all(),
  };
}

export function deliveryKey(
  id,
  grant,
  generation,
  promptForAttempt = promptFor,
) {
  return JSON.stringify([
    grant.path,
    id,
    grant.reviewer,
    grant.worker,
    grant.taskId,
    grant.attemptId,
    "assignment",
    generation,
    promptForAttempt(grant.attemptId),
  ]);
}
function current(db, reviewer, id) {
  const grant = researchGrant(db, reviewer, id, true);
  if (
    !grant ||
    !eligibleResearch(db, { reviewer, worker: grant.worker }, grant)
  )
    return;
  const receipt = db.one(
    `SELECT state,generation,updated_at FROM desktop_sends
    WHERE attempt_id=? AND purpose='assignment' AND state IN ('sending','uncertain')`,
    grant.attemptId,
  );
  if (!receipt) return;
  const ticket = deliveryKey(id, grant, receipt.generation);
  return { grant, receipt, ticket };
}

export function inspectDelivery(db, reviewer, id, queue) {
  const observed = db.transaction(() => current(db, reviewer, id), true);
  if (!observed) return;
  const { ticket } = observed;
  return { id, ticket, outcome: queue.inspect(ticket) };
}

// Only the trusted scripted reviewer can make this call. Neither a request
// channel message nor an outcome supplied by the caller is approval.
export async function reconcileDelivery(
  db,
  reviewer,
  queue,
  observation,
  approval,
  send,
) {
  const { id, ticket } = observation;
  const outcome = queue.inspect(ticket);
  if (outcome === "unknown" || outcome !== observation.outcome) return;
  const retry = db.transaction(() => {
    const match = current(db, reviewer, id);
    if (!match || match.ticket !== ticket) return;
    const { grant, receipt } = match;
    const { attemptId } = grant;
    const generation = receipt.generation;
    const queued = outcome === "queued";
    if (
      !queued &&
      (outcome !== "closed" ||
        generation !== 1 ||
        approval !== ticket ||
        (receipt.state === "sending" && receipt.updated_at > db.now() - 60000))
    )
      return;
    const state = queued ? "queued" : "sending";
    assert.equal(
      db.run(
        `UPDATE desktop_sends SET state=?,generation=?,updated_at=?
     WHERE attempt_id=? AND purpose='assignment' AND generation=? AND state=?`,
        state,
        queued ? generation : 2,
        db.now(),
        attemptId,
        generation,
        receipt.state,
      ).changes,
      1,
    );
    db.run(
      `INSERT INTO pilot_decisions(attempt,generation,reviewer,ticket,decision)
      VALUES(?,?,?,?,?)`,
      attemptId,
      generation,
      reviewer,
      ticket,
      queued ? "confirmed_queue" : "approved_retry",
    );
    if (!queued) return { ...grant, generation: 2 };
  });
  if (retry)
    await deliverReserved(db, retry, (to, prompt) => {
      assert.equal(to, retry.worker);
      return send(deliveryKey(id, retry, 2), prompt);
    });
}

if (import.meta.main) {
  assert(process.send);
  const dir = process.cwd();
  const db = new Store(join(dir, "board.sqlite"), Date.now, "", "existing");
  const queue = simulatedQueue(dir);
  try {
    const { REVIEWER: reviewer, REQUEST: id } = process.env;
    const observed = inspectDelivery(db, reviewer, id, queue);
    assert.equal(observed?.outcome, "closed");
    process.send(1);
    const [approval] = await once(process, "message");
    await reconcileDelivery(
      db,
      reviewer,
      queue,
      observed,
      approval,
      (ticket, prompt) => {
        // Count every transport call, including any the receiver rejects.
        process.send("retry");
        assert(queue.accept(ticket, prompt));
      },
    );
  } finally {
    queue.close();
    db.db.close();
    process.disconnect();
  }
}
