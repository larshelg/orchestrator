// The local operator names the team before assignment.
// No MCP input, pairing or inherited thread identity can create a grant.
import { realpathSync } from "node:fs";
import { isAbsolute } from "node:path";
import { z } from "zod";
import { attemptCheckMs, observeBoard } from "./board-changes.js";
import {
  desktopTeam,
  desktopWindowMs,
  pollDesktop,
} from "./desktop-delivery.js";
import {
  inboxDeadline,
  pollInbox,
  queueDesktop,
  reminder,
  requireDesktopReviewer,
} from "./dispatcher.js";
import type { Store } from "./store.js";

const bounds = {
  board: z.string().refine(isAbsolute),
  afterAttempt: z.int().nonnegative(),
  expiresAt: z.int().positive(),
};
export const desktopScope = z.union([
  desktopTeam.safeExtend(bounds),
  z.strictObject({
    ...bounds,
    reviewer: z.uuid(),
    mode: z.literal("inbox"),
    workers: z.tuple([]),
    replyTo: z.never().optional(),
  }),
]);
const prompts = new Set(["assign_task", "prepare_workspace", "send_message"]);
const notices = new Set([
  "report_blocker",
  "complete_task",
  "fail_task",
  "ack_message",
  "review_result",
  "retry_delivery",
]);

export function desktopTrial(
  db: Store,
  input: unknown,
  send = queueDesktop,
  permitted = () => true,
) {
  const { board, reviewer, workers, mode, replyTo, afterAttempt, expiresAt } =
    desktopScope.parse(input);
  const research = mode === "research";
  const now = db.now();
  if (
    db.db.location() !== realpathSync(board) ||
    expiresAt <= now ||
    expiresAt > now + desktopWindowMs ||
    (mode === "managed" && !db.workspaces.root)
  )
    throw Error("Invalid local delivery grant.");
  if (research) db.coordinator(reviewer);
  else db.reviewer(reviewer);
  requireDesktopReviewer(db, reviewer);
  let stopped = false;
  let close: (() => void) | undefined;
  let timer: NodeJS.Timeout | undefined;
  const active = () => !stopped && db.now() < expiresAt && permitted();
  const queue: typeof send = (to, prompt) => {
    if (!active()) throw Error("Desktop permission ended.");
    return send(to, prompt);
  };
  // All writers share the same starting cursor. Even after cancellation or
  // reconnect the original attempt consumes the slot, including unprepared work.
  const first = `SELECT min(a.id) FROM attempts a JOIN tasks t ON t.id=a.task_id
    WHERE t.reviewer=? AND a.id>? AND a.worker IN (SELECT value FROM json_each(?))
    GROUP BY a.worker`;
  const args = [reviewer, afterAttempt, JSON.stringify(workers)];
  function visible() {
    if (!active()) return [];
    if (mode === "inbox")
      return db
        .all<{ id: number }>(
          "SELECT id FROM messages WHERE recipient=? AND acknowledged_at IS NULL",
          reviewer,
        )
        .map((row) => row.id);
    return db
      .all<{ id: number }>(
        `SELECT m.id FROM messages m JOIN attempts a ON m.attempt_id=a.id
       JOIN desktop_sends s ON s.attempt_id=a.id AND s.purpose='assignment'
       WHERE m.recipient=? AND m.sender=a.worker AND m.acknowledged_at IS NULL
         AND s.state='received' AND a.read_only_research=? AND a.id IN (${first})`,
        reviewer,
        Number(research),
        ...args,
      )
      .map((m) => m.id);
  }
  const inspect = () =>
    console.error("Inspect local Desktop delivery receipts.");
  function stop() {
    stopped = true;
    clearTimeout(timer);
    close?.();
  }
  const signal = () => void notify().catch(inspect);
  // Also recover an assignment or answer committed by a different connection.
  // The original attempt consumes the slot. Existing receipts forbid resends.
  async function workersDue() {
    if (mode === "inbox") return;
    for (const row of db.all<{ id: number; worker: string }>(
      `SELECT id,worker FROM attempts WHERE ended_at IS NULL AND id IN (${first})`,
      ...args,
    )) {
      if (!active()) return;
      await pollDesktop(
        db,
        {
          reviewer,
          worker: row.worker,
          attempt: row.id,
          research,
          reply: row.worker === replyTo,
          expiresAt,
        },
        queue,
      );
    }
  }
  function nextAttemptCheck() {
    if (!close || mode === "inbox") return Infinity;
    const row = db.one<{ due: number | null }>(
      `SELECT min(coalesce(a.started_at,t.updated_at)) + ? AS due
       FROM attempts a JOIN tasks t ON t.attempt_id=a.id
       JOIN desktop_sends s ON s.attempt_id=a.id AND s.purpose='assignment'
       WHERE a.ended_at IS NULL AND a.read_only_research=? AND a.id IN (${first})
         AND coalesce(a.started_at,t.updated_at)>?`,
      attemptCheckMs,
      Number(research),
      ...args,
      db.now() - attemptCheckMs,
    );
    return row?.due ?? Infinity;
  }
  function schedule() {
    clearTimeout(timer);
    if (!active()) return stop();
    const due = inboxDeadline(db, reviewer, visible());
    if (!close && (due === undefined || due >= expiresAt)) return;
    const next = Math.min(due ?? Infinity, nextAttemptCheck(), expiresAt);
    timer = setTimeout(
      next === expiresAt ? stop : signal,
      Math.max(1, next - db.now()),
    ).unref();
  }
  async function notify(checkWorkers = true) {
    if (!active()) return stop();
    if (checkWorkers) await workersDue();
    if (!active()) return stop();
    await pollInbox(
      db,
      reviewer,
      (to) => queue(to, reminder),
      "desktop",
      visible,
    );
    schedule();
  }
  return {
    scope: { mode, expiresAt },
    handles: (name: string) => prompts.has(name) || notices.has(name),
    stop,
    async start(who: string | undefined) {
      if (who !== reviewer || !active() || close) return;
      close = observeBoard(db, signal, (reason) => {
        console.error(
          `Board observation unavailable (${reason}). Inspect local Desktop delivery.`,
        );
        signal();
      });
      // Registration recovers pending reminders. It is not a Worker send.
      await notify(false).catch(inspect);
    },
    async committed(who: string | undefined, name: string) {
      if (!who || !active() || db.db.isTransaction) return;
      const lead = who === reviewer;
      if (!lead && !workers.some((id) => id === who)) return;
      try {
        if (lead && prompts.has(name)) {
          await workersDue();
          if (close) schedule();
        } else if (notices.has(name)) {
          await notify(false);
        }
      } catch {
        // A transport failure cannot turn a committed board action into a retry.
        inspect();
      }
    },
  };
}
