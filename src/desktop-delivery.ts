import { isAbsolute } from "node:path";
import { realpathSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { defaultPath } from "./database.js";
import {
  requireDesktopReviewer,
  pollInbox,
  queueDesktop,
} from "./dispatcher.js";
import { Store } from "./store.js";
import { type Base, type Location, checkLocation } from "./workspace-files.js";

type Purpose = "assignment" | "reply";
type Target = {
  reviewer: string;
  worker: string;
  reply: boolean;
  replyMessage?: number;
  attempt?: number;
  research?: boolean;
  expiresAt?: number;
};
type Retry = { purpose: Purpose; generation: number };
type Receipt = {
  state: "sending" | "queued" | "uncertain" | "received";
  generation: number;
  message_id: number | null;
};
type Current = Base &
  Location & {
    id: number;
    state: string;
    read_only_research: number;
    requested_effort: string | null;
    kind: string;
    retired: number | null;
  };
const uuid = z.uuid();
export const desktopWindowMs = 15 * 60_000;
export const desktopTeam = z
  .strictObject({
    reviewer: uuid,
    workers: z.array(uuid).min(1).max(16),
    mode: z.enum(["managed", "research"]),
    replyTo: uuid.optional(),
  })
  .refine(
    ({ reviewer, workers, mode, replyTo }) =>
      new Set(workers).size === workers.length &&
      !workers.includes(reviewer) &&
      (!replyTo || (mode === "managed" && workers.includes(replyTo))),
    "Use distinct authorized Workers and select at most one of them for a reply.",
  );

// Targets live only for the foreground run. Never follow a replacement attempt.
function eligible(store: Store, target: Target, retry?: Retry) {
  const { reviewer, worker } = target;
  uuid.parse(reviewer);
  uuid.parse(worker);
  store.reviewer(reviewer);
  const row = store.one<Current>(
    `SELECT a.id,t.state,a.read_only_research,a.requested_effort,w.root,w.location,w.identity,w.base,w.tree,w.kind,w.retired
     FROM attempts a JOIN tasks t ON t.attempt_id=a.id
     LEFT JOIN workspaces w ON w.attempt_id=a.id
     WHERE a.worker=? AND t.reviewer=? AND a.ended_at IS NULL AND t.orchestrator IS NULL`,
    worker,
    reviewer,
  );
  if (!row || (target.attempt !== undefined && target.attempt !== row.id))
    return;
  target.attempt = row.id;
  if (
    Boolean(row.read_only_research) !== Boolean(target.research) ||
    (target.research
      ? row.kind !== null || row.state !== "assigned"
      : !row.kind || row.retired !== null || row.kind === "cloud_sandbox") ||
    row.requested_effort !== null ||
    store.isLocalWorker(worker) ||
    store.cloudAttempt(row.id)
  )
    return;
  const purpose: Purpose = row.state === "assigned" ? "assignment" : "reply";
  if (purpose === "reply" && (!target.reply || row.state !== "blocked")) return;
  const previous = store.one<Receipt>(
    "SELECT * FROM desktop_sends WHERE attempt_id=? AND purpose=?",
    row.id,
    purpose,
  );
  if (previous && !retry) return;
  if (
    retry &&
    (!previous ||
      retry.purpose !== purpose ||
      previous.generation !== retry.generation ||
      previous.state === "received")
  )
    return;
  if (
    retry &&
    previous?.state === "sending" &&
    store.one(
      "SELECT 1 FROM desktop_sends WHERE attempt_id=? AND purpose=? AND updated_at>?",
      row.id,
      purpose,
      store.now() - 60000,
    )
  )
    throw Error("An active send may still be running.");
  let message: number | null = null;
  if (purpose === "reply") {
    const reply = store.one<{ id: number }>(
      `SELECT m.id FROM messages m JOIN desktop_sends d ON d.attempt_id=m.attempt_id
      WHERE d.purpose='assignment' AND d.state='received' AND m.attempt_id=? AND m.kind='message'
      AND m.sender=? AND m.recipient=? AND m.acknowledged_at IS NULL
      ORDER BY m.id LIMIT 1`,
      row.id,
      reviewer,
      worker,
    );
    if (!reply || (previous && previous.message_id !== reply.id)) return;
    message = reply.id;
  }
  // A hosted answer cannot be used to trigger an assignment or older mail.
  if (target.replyMessage !== undefined && target.replyMessage !== message)
    return;
  return { row, purpose, previous, message };
}

// Bind the first observed attempt even if preparation is incomplete. A
// positive hint still needs a fresh check under the reservation lock.
export async function pollDesktop(
  store: Store,
  target: Target,
  send = queueDesktop,
) {
  if (!eligible(store, target)) return;
  return deliverDesktop(store, target, send);
}
function reserve(store: Store, target: Target, retry?: Retry) {
  const current = eligible(store, target, retry);
  if (!current) return;
  const { row, purpose, previous, message } = current;
  if (!row.read_only_research) {
    if (
      !store.workspaces.root ||
      row.root !== realpathSync(store.workspaces.root)
    )
      throw Error("Delivery workspace root mismatch.");
    checkLocation(row, row);
  }
  // A listener can wait for another writer before it acquires this lock.
  if (target.expiresAt !== undefined && store.now() >= target.expiresAt) return;
  const generation = (previous?.generation ?? 0) + 1;
  store.run(
    `INSERT INTO desktop_sends(attempt_id,purpose,message_id,state,generation,updated_at) VALUES(?,?,?,'sending',?,?)
    ON CONFLICT(attempt_id,purpose) DO UPDATE SET state='sending',generation=excluded.generation,updated_at=excluded.updated_at`,
    row.id,
    purpose,
    message,
    generation,
    store.now(),
  );
  return {
    attempt: row.id,
    purpose,
    generation,
    research: Boolean(row.read_only_research),
  };
}

export async function deliverDesktop(
  store: Store,
  target: Target,
  send = queueDesktop,
  retry?: Retry,
) {
  const lease = store.transaction(() => reserve(store, target, retry));
  if (!lease) {
    if (retry)
      throw Error(
        "No matching unreceived delivery. Check the current attempt and receipt.",
      );
    return;
  }
  const { attempt, purpose, generation } = lease;
  const prompt = lease.research
    ? `Check your read-only Coordinator research assignment. Attempt ${attempt}. No file edits.`
    : purpose === "assignment"
      ? `Check your Coordinator assignment. Attempt ${attempt}.`
      : `Check your Coordinator inbox for the reply on attempt ${attempt}.`;
  let state = "queued";
  try {
    await send(target.worker, prompt);
  } catch {
    state = "uncertain";
  }
  // A claim/ack may arrive while the queue call is still in flight.
  store.run(
    "UPDATE desktop_sends SET state=?,updated_at=? WHERE attempt_id=? AND purpose=? AND generation=? AND state='sending'",
    state,
    store.now(),
    attempt,
    purpose,
    generation,
  );
  const saved = store.one<Receipt>(
    "SELECT * FROM desktop_sends WHERE attempt_id=? AND purpose=?",
    attempt,
    purpose,
  );
  return { ...lease, state: saved?.state };
}

export async function desktopCommand(command: string, args: string[]) {
  const research = args[0] === "--research";
  if (research) args = args.slice(1);
  if (
    !process.env.COORDINATOR_DB ||
    (research && !isAbsolute(process.env.COORDINATOR_DB)) ||
    (!research && !process.env.COORDINATOR_WORKSPACE_ROOT)
  )
    throw Error(
      research
        ? "Set an absolute board path for research delivery."
        : "Set an explicit board and workspace root for Desktop delivery.",
    );
  const reviewer = uuid.parse(args[0]);
  const db = new Store(
    defaultPath,
    Date.now,
    process.env.COORDINATOR_WORKSPACE_ROOT,
    "existing",
  );
  try {
    if (research) db.coordinator(reviewer);
    else db.reviewer(reviewer);
    if (command === "desktop-receipts") {
      if (args.length !== 1) throw Error("Expected only reviewer UUID.");
      console.log(
        JSON.stringify(
          db.all(
            `SELECT s.attempt_id,s.purpose,s.generation,s.state,s.updated_at,t.state AS task_state
        FROM desktop_sends s JOIN attempts a ON a.id=s.attempt_id JOIN tasks t ON t.id=a.task_id
        WHERE t.reviewer=? ORDER BY s.updated_at DESC LIMIT 50`,
            reviewer,
          ),
        ),
      );
      return;
    }
    if (command === "retry-desktop") {
      const [, worker, attempt, purpose, generation] = z
        .tuple([
          uuid,
          uuid,
          z.coerce.number().int().positive(),
          z.enum(["assignment", "reply"]),
          z.coerce.number().int().positive(),
          z.literal("--confirmed-absent"),
        ])
        .parse(args);
      console.log(
        await deliverDesktop(
          db,
          { reviewer, worker, attempt, research, reply: purpose === "reply" },
          queueDesktop,
          { purpose, generation },
        ),
      );
      return;
    }
    requireDesktopReviewer(db, reviewer);
    const workers = args.slice(1);
    const reply =
      workers.at(-2) === "--reply-to"
        ? uuid.parse(workers.splice(-2)[1])
        : undefined;
    desktopTeam.parse({
      reviewer,
      workers,
      mode: research ? "research" : "managed",
      replyTo: reply,
    });
    const targets: Target[] = workers.map((worker) => ({
      worker,
      reviewer,
      research,
      reply: worker === reply,
    }));
    const deadline = Date.now() + desktopWindowMs;
    while (Date.now() < deadline) {
      for (const target of targets) {
        const result = await pollDesktop(db, target);
        if (result) console.log(JSON.stringify(result));
      }
      const notice = await pollInbox(db, reviewer);
      if (notice.count)
        console.log(
          JSON.stringify({ reminder: notice.sent, count: notice.count }),
        );
      await sleep(2000);
    }
  } finally {
    db.db.close();
  }
}
