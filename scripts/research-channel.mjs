// Experiments 3–10. Test-only request channel and Coordinator delegation.
import assert from "node:assert/strict";
import { once } from "node:events";
import { MessageChannel } from "node:worker_threads";
import { z } from "zod";
import { criteriaFor, toolsToCheck } from "./research-fixture.mjs";

// This pilot accepts only a bounded catalog question. The caller cannot name a
// reviewer, Worker, board or grant. The trusted fixture binds both endpoints.
const request = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("submit"),
    id: z.uuid(),
    check: toolsToCheck,
  }),
  z.strictObject({ op: z.literal("status"), id: z.uuid() }),
]);
const denied = { state: "unavailable" };
export function createRequests(db) {
  db.db.exec(`CREATE TABLE pilot_requests(
    id TEXT PRIMARY KEY, requester TEXT NOT NULL, reviewer TEXT NOT NULL,
    question TEXT NOT NULL, reserved INTEGER NOT NULL DEFAULT 0,
    worker TEXT, mode TEXT,
    task INTEGER UNIQUE REFERENCES tasks(id), attempt INTEGER UNIQUE REFERENCES attempts(id)
 )`);
}
function handle(db, reviewer, requester, input) {
  const parsed = request.safeParse(input);
  if (!parsed.success) return denied;
  const msg = parsed.data;
  if (msg.op === "submit") {
    db.run(
      `INSERT INTO pilot_requests(id,requester,reviewer,question) VALUES (?,?,?,?)
     ON CONFLICT(id) DO NOTHING`,
      msg.id,
      requester,
      reviewer,
      JSON.stringify(msg.check),
    );
  }
  // Resolve from the actual decision on the bound attempt, even after a disconnect.
  // Never copy raw reports, review notes, task text or routing fields to the caller.
  const r = db.one(
    `SELECT p.question,p.reserved,p.attempt,t.state,t.attempt_id,
       a.evidence,m.decision,m.acknowledged_at,d.state AS delivery
    FROM pilot_requests p
    LEFT JOIN tasks t ON t.id=p.task AND t.owner=p.reviewer AND t.reviewer=p.reviewer
    LEFT JOIN attempts a ON a.id=p.attempt AND a.task_id=t.id
    LEFT JOIN desktop_sends d ON d.attempt_id=a.id AND d.purpose='assignment'
    LEFT JOIN messages m ON m.attempt_id=a.id AND m.sender=a.worker AND
       m.recipient=p.reviewer AND m.kind='completed'
    WHERE p.id=? AND p.requester=? AND p.reviewer=?`,
    msg.id,
    requester,
    reviewer,
  );
  if (!r || (msg.op === "submit" && r.question !== JSON.stringify(msg.check)))
    return denied;
  if (!r.reserved) return { state: "submitted" };
  if (!r.attempt || r.attempt !== r.attempt_id)
    return { state: "needs_attention" };
  if (r.state === "assigned" && r.delivery !== "queued")
    return { state: "needs_attention" };
  if (r.state === "review") return { state: "awaiting_review" };
  if (["assigned", "running", "blocked"].includes(r.state))
    return { state: "in_progress" };
  if (
    r.state !== "done" ||
    r.decision !== "accept" ||
    r.acknowledged_at == null
  )
    return { state: "needs_attention" };
  const catalog = r.evidence.split(", ");
  return {
    state: "accepted",
    evidence: toolsToCheck.parse(JSON.parse(r.question)).map((tool) => ({
      tool,
      visible: catalog.includes(tool),
    })),
  };
}

// One request per connection. Reconnection uses a new port and the same
// fixture-assigned identity. No filesystem path or board session goes over it.
export function channel(db, reviewer, requester) {
  return async (input, disconnect = false) => {
    const { port1, port2 } = new MessageChannel();
    try {
      const incoming = once(port2, "message");
      port1.postMessage(input);
      const [msg] = await incoming;
      if (disconnect) port1.close();
      const answer = handle(db, reviewer, requester, msg);
      if (disconnect) return;
      const reply = once(port1, "message");
      port2.postMessage(answer);
      return (await reply)[0];
    } finally {
      port1.close();
      port2.close();
    }
  };
}

// The Coordinator explicitly selects a submitted question. Reserve before
// invoking MCP. Interrupted allocation requires inspection, never blind retry.
export async function assignResearch(f, lead, id) {
  const { db, reviewer, worker } = f;
  const item = db.one(
    "UPDATE pilot_requests SET reserved=1 WHERE id=? AND reviewer=? AND reserved=0 RETURNING question",
    id,
    reviewer,
  );
  if (!item) return;
  const criteria = criteriaFor(item.question);
  const { taskId } = await lead("create_task", {
    title: "Worker catalog research",
    criteria,
  });
  // Experiment 4 records the intended scope before assignment. A task
  // creation with a lost reply still requires inspection.
  assert.equal(
    db.run(
      `UPDATE pilot_requests SET task=?,worker=?,mode='read-only-research'
    WHERE id=? AND reviewer=? AND reserved=1 AND task IS NULL`,
      taskId,
      worker,
      id,
      reviewer,
    ).changes,
    1,
  );
  const { attemptId } = await lead("assign_task", {
    taskId,
    workerId: worker,
    label: "Research",
  });
  return { taskId, attemptId };
}
