import { failureCode, guidance, OperatorError } from "./failures.js";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Store } from "./store.js";

const execute = promisify(execFile);
export const reminder = "Check your Coordinator inbox.";
const leaseMs = 30_000;
const retryMs = [120_000, 300_000, 900_000];

export async function queueReminder(owner: string) {
  await queueDesktop(owner, reminder);
}
export async function queueDesktop(owner: string, prompt: string) {
  // An argument vector, a preselected UUID and constant text keep worker data out of prompts.
  if (!/^[0-9a-f-]{36}$/i.test(owner))
    throw new Error("Expected a thread UUID.");
  await execute("codex", ["queue", "--thread", owner, "--message", prompt], {
    timeout: 15_000,
    maxBuffer: 65536,
  });
}

// A request reserves a previously unused reviewer before delegation. Never
// switch that reviewer to Desktop during an outage or between event retries.
export function requireDesktopReviewer(store: Store, reviewer: string) {
  if (
    store.one(
      "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='dot_requests'",
    ) &&
    store.one("SELECT 1 FROM dot_requests WHERE reviewer=?", reviewer)
  )
    throw new OperatorError("PERMISSION_REQUIRED", "Reserved for Events.");
}

// Arm a one-shot timer only for outstanding mail. The sender still has to
// acquire the lease and check its authority under the write lock.
export function inboxDeadline(store: Store, reviewer: string, ids?: number[]) {
  const scope = JSON.stringify(ids) ?? null;
  const row = store.one<{
    due: number | null;
    busy: number | null;
    held: number | null;
  }>(
    `SELECT min(d.next_at) AS due, s.busy_until AS busy,
       max(d.next_at) FILTER (WHERE d.state IN ('leased','awaiting_ack')) AS held
     FROM sessions s JOIN messages m ON m.recipient=s.id
     JOIN deliveries d ON d.message_id=m.id
     WHERE s.id=? AND m.acknowledged_at IS NULL
       AND d.state IN ('pending','leased','awaiting_ack')
       AND (? IS NULL OR m.id IN (SELECT value FROM json_each(?)))`,
    reviewer,
    scope,
    scope,
  );
  if (row?.due == null) return;
  return Math.max(row.due, row.busy ?? 0, row.held ?? 0);
}

// Skip empty polls. dispatch still arbitrates busy hints, leases and retry
// limits under the write lock, including deliveries that need attention.
export async function pollInbox(
  store: Store,
  owner: string,
  send = queueReminder,
  route: "desktop" | "events" = "desktop",
  actionable?: () => number[],
) {
  store.reviewer(owner);
  if (
    !store.one(
      `SELECT 1 FROM messages m JOIN deliveries d ON d.message_id=m.id
    WHERE m.recipient=? AND m.acknowledged_at IS NULL AND d.next_at<=?
    AND d.state IN ('pending','leased','awaiting_ack') LIMIT 1`,
      owner,
      store.now(),
    )
  )
    return { sent: false, count: 0 };
  return dispatch(store, owner, send, route, actionable);
}

// One outstanding reminder covers every eligible item in the recipient's inbox.
export async function dispatch(
  store: Store,
  owner: string,
  send = queueReminder,
  route: "desktop" | "events" = "desktop",
  actionable?: () => number[],
) {
  const lease = randomUUID();
  const boardOwner = store.reviewer(owner).owner;
  const count = store.transaction(() => {
    if (route !== "events" || send === queueReminder)
      requireDesktopReviewer(store, owner);
    const now = store.now();
    if (
      store.one(
        "SELECT 1 FROM sessions WHERE id=? AND busy_until>?",
        owner,
        now,
      )
    )
      return 0;
    // Recheck the paired grant and exact visible message IDs under this write lock.
    const ids = actionable ? JSON.stringify(actionable()) : null;
    const inbox = `message_id IN (SELECT id FROM messages WHERE recipient=? AND acknowledged_at IS NULL
        AND (? IS NULL OR id IN (SELECT value FROM json_each(?))))`;
    const args = [owner, ids, ids, now];
    if (
      store.one(
        `SELECT 1 FROM deliveries WHERE ${inbox} AND state IN ('leased','awaiting_ack') AND next_at>?`,
        ...args,
      )
    )
      return 0;
    const expired = store.run(
      `UPDATE deliveries SET state='needs_attention',lease=NULL,
      last_error=coalesce(last_error,'No acknowledgment received') WHERE ${inbox}
      AND state IN ('leased','awaiting_ack','pending') AND next_at<=? AND tries>=?`,
      ...args,
      retryMs.length,
    );
    if (expired.changes)
      store.event(
        boardOwner,
        null,
        null,
        "needs_attention",
        "Delivery retry limit reached",
      );
    return Number(
      store.run(
        `UPDATE deliveries SET state='leased',lease=?,next_at=?,tries=tries+1
      WHERE ${inbox} AND state IN ('pending','leased','awaiting_ack') AND next_at<=?`,
        lease,
        now + leaseMs,
        ...args,
      ).changes,
    );
  });
  if (!count) return { sent: false, count };
  let error: string | null = null;
  try {
    await send(owner);
  } catch (e) {
    error = guidance(failureCode(e, "DELIVERY_FAILED"));
  }
  store.transaction(() => {
    // An acknowledgment or a replacement lease can win the race with the CLI.
    const rows = store.all<{ message_id: number; tries: number }>(
      "SELECT message_id,tries FROM deliveries WHERE lease=? AND state='leased'",
      lease,
    );
    for (const row of rows) {
      const state =
        error === null
          ? "awaiting_ack"
          : row.tries >= retryMs.length
            ? "needs_attention"
            : "pending";
      store.run(
        "UPDATE deliveries SET state=?,next_at=?,last_error=?,lease=NULL WHERE message_id=? AND lease=?",
        state,
        store.now() + retryMs[row.tries - 1],
        error,
        row.message_id,
        lease,
      );
    }
    store.event(
      boardOwner,
      null,
      null,
      error === null ? "reminder_queued" : "reminder_failed",
      error ?? `${count} inbox item(s)`,
    );
  });
  return { sent: error === null, count, error };
}
