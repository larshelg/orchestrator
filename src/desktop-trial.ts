// Stage 16.7 rehearsal. The trusted launcher names the team before assignment.
// No MCP input, pairing or inherited thread identity can create a grant.
import { realpathSync } from "node:fs";
import { isAbsolute } from "node:path";
import { z } from "zod";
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

const scope = desktopTeam.safeExtend({
  board: z.string().refine(isAbsolute),
  afterAttempt: z.int().nonnegative(),
  expiresAt: z.int().positive(),
});
const prompts = new Set(["assign_task", "prepare_workspace", "send_message"]);
const notices = new Set([
  "report_blocker",
  "complete_task",
  "fail_task",
  "ack_message",
  "review_result",
  "retry_delivery",
]);

export function desktopTrial(db: Store, input: unknown, send = queueDesktop) {
  const { board, reviewer, workers, mode, replyTo, afterAttempt, expiresAt } =
    scope.parse(input);
  const research = mode === "research";
  const now = db.now();
  if (
    db.db.location() !== realpathSync(board) ||
    expiresAt <= now ||
    expiresAt > now + desktopWindowMs ||
    (!research && !db.workspaces.root)
  )
    throw Error("Invalid local delivery grant.");
  if (research) db.coordinator(reviewer);
  else db.reviewer(reviewer);
  requireDesktopReviewer(db, reviewer);
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  const active = () => !stopped && db.now() < expiresAt;
  // All writers share the same starting cursor. Even after cancellation or
  // reconnect the original attempt consumes the slot, including unprepared work.
  const first = `SELECT min(a.id) FROM attempts a JOIN tasks t ON t.id=a.task_id
    WHERE t.reviewer=? AND a.id>? AND a.worker IN (SELECT value FROM json_each(?))
    GROUP BY a.worker`;
  const args = [reviewer, afterAttempt, JSON.stringify(workers)];
  function visible() {
    if (!active()) return [];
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
  async function notify() {
    if (!active()) return;
    await pollInbox(
      db,
      reviewer,
      (to) => send(to, reminder),
      "desktop",
      visible,
    );
    clearTimeout(timer);
    if (!active()) return;
    const due = inboxDeadline(db, reviewer, visible());
    if (due !== undefined && due < expiresAt)
      timer = setTimeout(
        () => void notify().catch(inspect),
        Math.max(1, due - db.now()),
      ).unref();
  }
  return {
    handles: (name: string) => prompts.has(name) || notices.has(name),
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
    async committed(who: string | undefined, name: string, result: unknown) {
      if (!who || !active() || db.db.isTransaction) return;
      const lead = who === reviewer;
      if (!lead && !workers.includes(who)) return;
      try {
        if (lead && prompts.has(name)) {
          const reply = name === "send_message";
          if (reply && !replyTo) return;
          const key = reply ? "messageId" : "attemptId";
          const id = z.object({ [key]: z.int().positive() }).parse(result)[key];
          const row = db.one<{ id: number; worker: string }>(
            `SELECT id,worker FROM attempts WHERE id IN (${first})
             AND id=${reply ? "(SELECT attempt_id FROM messages WHERE id=? AND sender=? AND recipient=?)" : "?"}`,
            ...args,
            ...(reply ? [id, reviewer, replyTo ?? null] : [id]),
          );
          if (row)
            await pollDesktop(
              db,
              {
                reviewer,
                worker: row.worker,
                attempt: row.id,
                research,
                reply,
                replyMessage: reply ? id : undefined,
                expiresAt,
              },
              send,
            );
        } else if (notices.has(name)) {
          await notify();
        }
      } catch {
        // A transport failure cannot turn a committed board action into a retry.
        inspect();
      }
    },
  };
}
