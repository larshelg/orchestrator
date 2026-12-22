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

export async function publishReview(
  store,
  reviewer,
  current,
  send,
  requestId,
  occurrence,
) {
  if (typeof send !== "function") throw Error("A private sender is required.");
  const due = current() ? nextReview(store, reviewer) : undefined;
  if (due === undefined || due > store.now()) return { sent: false, count: 0 };
  return pollInbox(
    store,
    reviewer,
    async () => {
      if (!current() || uncertain(store, reviewer))
        throw Error("Review suspended.");
      // Historical 15B fixtures have no request binding and one sender.
      const id = occurrence
        ? occurrence()
        : legacyId(store, reviewer, requestId);
      if ((await send(id)) !== true) throw Error("No delivery receipt.");
    },
    "events",
  );
}

function legacyId(store, reviewer, requestId) {
  const { last } = store.one(
    "SELECT coalesce(max(id),0) AS last FROM events WHERE kind='reminder_queued'",
  );
  const scope = requestId ? `${reviewer}/${requestId}` : reviewer;
  return createHash("sha256").update(`${scope}/${last}`).digest("hex");
}

// Trusted local inspection only. No message text, proof, destination or
// privilege to act. Keep the original attempt even after an owner requeue.
function inspect(pilot, watchMs) {
  const { db, reviewer, requestId, expires } = pilot;
  return db.transaction(() => {
    const objective = db.one(
      `SELECT t.id,r.attempt,CASE WHEN t.attempt_id=r.attempt THEN t.state ELSE 'needs_attention' END state,
       t.updated_at updated,m.id receipt,m.decision,r.revoked,json_extract(r.brief,'$.expiresAt') deadline
       FROM dot_requests r JOIN tasks t ON t.id=r.task
       LEFT JOIN messages m ON m.attempt_id=r.attempt AND m.kind IN ('completed','failed')
       WHERE r.id=? AND r.reviewer=?`,
      requestId,
      reviewer,
    );
    if (objective.state === "needs_attention")
      return { objective, step: "inspect original objective" };
    const children = db.all(
      `SELECT t.id,t.state,t.updated_at updated,a.id attempt,m.id receipt,m.decision,
       c.approved cloud,r.state local,r.expires
       FROM tasks t LEFT JOIN attempts a ON a.id=coalesce(t.attempt_id,
         (SELECT max(id) FROM attempts WHERE task_id=t.id))
       LEFT JOIN messages m ON m.attempt_id=a.id AND m.kind IN ('completed','failed')
       LEFT JOIN cloud_routes c ON c.attempt_id=a.id
       LEFT JOIN acp_runs r ON r.attempt=a.id
       WHERE t.objective_id=? AND t.reviewer=? ORDER BY t.id`,
      objective.id,
      reviewer,
    );
    const inbox = db.all(
      `SELECT m.id,m.attempt_id attempt,m.kind,d.state,d.tries
       FROM messages m JOIN deliveries d ON d.message_id=m.id
       WHERE m.recipient=? AND m.acknowledged_at IS NULL ORDER BY m.id`,
      reviewer,
    );
    const now = db.now();
    const active = pilot.current();
    const pendingSend = !!uncertain(db, reviewer);
    const local = children.find((c) => c.local);
    const stalled = local && local.expires !== null && local.expires <= now;
    const due =
      active && watchMs > 0 && inbox.some((m) => m.kind === "completed")
        ? nextReview(db, reviewer)
        : undefined;
    // A single missed-callback check per observed change. Re-reading a
    // silent board cannot move this bound forward or cause a relaunch.
    const checkAt =
      Math.max(objective.updated, ...children.map((c) => c.updated)) + 30_000;
    function nextStep() {
      if (objective.state !== "running") return "owner";
      if (objective.revoked !== null) return "request revoked";
      if (now >= objective.deadline) return "request expired";
      if (!active) return "pair";
      if (!watchMs) return "subscribe";
      if (pendingSend) return "inspect provider send";
      if (stalled || (local && ["failed", "stopped"].includes(local.local)))
        return "inspect local run";
      if (
        children.some(
          (c) =>
            c.cloud === 0 &&
            ["assigned", "running", "blocked"].includes(c.state),
        )
      )
        return "inspect cloud assignment";
      if (
        inbox.some(
          (m) => m.state === "needs_attention" || m.kind !== "completed",
        )
      )
        return "inspect inbox";
      if (inbox.length) return "review";
      if (children.some((c) => c.decision === "requeue"))
        return "approve correction";
      if (local && local.local !== "finished" && local.receipt)
        return "confirm local exit";
      if (children.length && children.every((c) => c.state === "done"))
        return "submit";
      return now >= checkAt ? "inspect missing report" : "wait";
    }
    const step = nextStep();
    const delay =
      active && watchMs > 0
        ? Math.min(
            watchMs,
            expires - now,
            due > now ? due - now : Infinity,
            checkAt > now && ["wait", "confirm local exit"].includes(step)
              ? checkAt - now
              : Infinity,
            local?.expires > now ? local.expires - now : Infinity,
          )
        : undefined;
    // A fresh pairing can owe a final submission with no message left to wake it.
    const reference = active && watchMs > 0 ? pilot.reference : undefined;
    return { objective, children, inbox, pendingSend, step, delay, reference };
  }, true);
}

// The host signals on reconnect and controlled writes. One timer covers
// callback loss, retry and expiry. Superseded async checks cannot rearm it.
export function followReview(listener, report, clock = globalThis) {
  let timer,
    version = 0;
  function stop() {
    version++;
    clock.clearTimeout(timer);
  }
  async function signal() {
    stop();
    const ticket = version;
    let state;
    try {
      state = await listener.reconcile();
    } catch {
      state = { step: "inspect listener" };
    }

    if (ticket !== version) return;
    if (state.delay !== undefined)
      timer = clock.setTimeout(signal, state.delay);
    report(state);
  }
  return { signal, stop };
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
    inspect: (watchMs) => inspect(pilot, watchMs),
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
        pilot.occurrence,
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
