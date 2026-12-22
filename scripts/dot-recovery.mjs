// Offline review trials. Use the existing inbox leases with one injected sender.
// The listener owns the subscription and pairing. The publisher owns neither.
import { createHash } from "node:crypto";
import { pollInbox } from "../dist/dispatcher.js";

function uncertain(store, reviewer) {
  // Include earlier attempts, even when requeue cleared the current one.
  return store.one(
    `SELECT 1 FROM acp_runs r JOIN acp_turns t ON t.run=r.id
     JOIN acp_sends s ON s.turn=t.request
     WHERE r.reviewer=? AND s.responded IS NULL LIMIT 1`,
    reviewer,
  );
}

// The caller arms one timer at this deadline after a commit or reconnect.
// Absence of a deadline leaves no polling loop. pollInbox still arbitrates
// the actual lease and retry limit under its write lock.
export function nextReview(store, reviewer) {
  const row = store.one(
    `SELECT min(d.next_at) AS due, s.busy_until AS busy,
       max(d.next_at) FILTER (WHERE d.state IN ('leased','awaiting_ack')) AS held
     FROM sessions s JOIN messages m ON m.recipient=s.id
     JOIN deliveries d ON d.message_id=m.id
     WHERE s.id=? AND m.acknowledged_at IS NULL
       AND d.state IN ('pending','leased','awaiting_ack')`,
    reviewer,
  );
  if (row.due == null || uncertain(store, reviewer)) return;
  return Math.max(row.due, row.busy ?? 0, row.held ?? 0);
}

export async function publishReview(store, reviewer, current, send, requestId) {
  if (typeof send !== "function") throw Error("A private sender is required.");
  const due = current() ? nextReview(store, reviewer) : undefined;
  if (due === undefined || due > store.now()) return { sent: false, count: 0 };
  return pollInbox(store, reviewer, async () => {
    if (!current() || uncertain(store, reviewer))
      throw Error("Review suspended.");
    // One isolated board and one sender. If the publisher died after HTTP
    // acceptance, the previous committed receipt still names this occurrence.
    // A later reminder after a recorded delivery gets its own ID.
    const { last } = store.one(
      "SELECT coalesce(max(id),0) AS last FROM events WHERE kind='reminder_queued'",
    );
    // A second disposable board on this watch starts at the same counter.
    const scope = requestId ? `${reviewer}/${requestId}` : reviewer;
    const id = createHash("sha256").update(`${scope}/${last}`).digest("hex");
    if ((await send(id)) !== true) throw Error("No delivery receipt.");
  });
}

export function reviewRoute(pilot, connected) {
  const { db, reviewer, dot } = pilot;
  let stopped = false;
  // A writer can see its own uncommitted rows. Never publish from inside it.
  const active = () =>
    !stopped && !db.db.isTransaction && connected() && pilot.current();
  function requireAccess() {
    if (!active()) throw Error("Review suspended.");
  }
  return {
    active,
    reviewer,
    completed: pilot.completed,
    next() {
      if (active() && pilot.reviewNotice()) return nextReview(db, reviewer);
    },
    publish(send) {
      const notice = active() && pilot.reviewNotice();
      return publishReview(
        db,
        reviewer,
        () => !!notice && active(),
        (id) => send({ id, ...notice }),
        pilot.requestId,
      );
    },
    ...(dot.launch && {
      launch(session, input) {
        requireAccess();
        if (uncertain(db, reviewer))
          throw Error("Unconfirmed provider request.");
        return dot.launch(session, input);
      },
    }),
    read(session, input) {
      requireAccess();
      return dot.read(session, input);
    },
    decide(session, input) {
      requireAccess();
      return dot.decide(session, input);
    },
    stop() {
      stopped = true;
      pilot.revoke();
    },
  };
}
