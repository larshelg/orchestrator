import { createHash, randomBytes } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { defaultPath } from "./database.js";
import type { Store } from "./store.js";
import { readBoard, type BoardQuery } from "./board-page.js";

const grant = z.object({
  owner: z.uuid(),
  expires: z.number().int(),
  digest: z.string(),
});
const digest = (code: string) =>
  createHash("sha256").update(code).digest("hex");
function file(thread: string) {
  if (defaultPath === ":memory:") throw Error("Select a local board.");
  return `${defaultPath}.observer-${z.uuid().parse(thread)}`;
}

// The local operator controls one temporary grant per Director thread.
// Replacing it invalidates every connection using the previous code.
export function revokeObserver(thread: string) {
  rmSync(file(thread), { force: true });
}

export function grantObserver(db: Store, thread: string, owner: string) {
  const path = file(thread);
  if (db.session(thread)) throw Error("Use an unregistered Director thread.");
  db.coordinator(owner);
  const pairingCode = `mc.${thread}.${randomBytes(16).toString("base64url")}`;
  const expires = Date.now() + 30 * 60_000;
  const data = grant.parse({ owner, expires, digest: digest(pairingCode) });
  const tmp = `${path}.${randomBytes(8).toString("hex")}`;
  writeFileSync(tmp, JSON.stringify(data), { mode: 0o600, flag: "wx" });
  try {
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
  return { pairingCode, expires };
}

export function bindObserver(db: Store, code: string, host?: string) {
  const thread = code.split(".")[1];
  const expected = digest(code);
  // Never return the code or a caller-supplied path in an error.
  function check(current?: string) {
    try {
      if (
        (host && current !== host) ||
        (current && current !== thread) ||
        db.session(thread)
      )
        return;
      const data = grant.parse(JSON.parse(readFileSync(file(thread), "utf8")));
      if (
        data.digest === expected &&
        data.expires > Date.now() &&
        db.session(data.owner)?.role === "coordinator"
      )
        return data.owner;
    } catch {
      // Missing, revoked and malformed grants all deny access.
    }
  }
  const owner = check(host);
  if (!owner) throw Error("Invalid or expired observer access.");
  return { owner, valid: (current?: string) => check(current) === owner };
}

// Only these fields cross the observer boundary. In particular event details
// may repeat report and blocker bodies, and task rows can contain private notes.
export function observerPage(db: Store, owner: string, query: BoardQuery) {
  const { section = "summary", filter = "all", cursor } = query;
  const valid =
    section === "tasks"
      ? filter === "open" || filter === "attention"
      : filter === "all" &&
        (section === "events" || (section === "summary" && !cursor));
  if (!valid || query.taskId !== undefined)
    throw Error("Unsupported observer page.");
  const b = readBoard(
    db,
    owner,
    { ...query, limit: Math.min(query.limit ?? 6, 6) },
    true,
  );
  const {
    tasks,
    done,
    open,
    closed,
    active,
    running,
    review,
    blocked,
    failed,
    attention,
  } = b.counts;
  return {
    observer: true as const,
    coordinator: { id: owner },
    asOf: b.asOf,
    counts: {
      tasks,
      done,
      open,
      closed,
      active,
      running,
      review,
      blocked,
      failed,
      attention,
    },
    page: {
      ...b.page,
      more: b.page.more.filter((k) => k === section),
      nextCursor: section === "summary" ? null : b.page.nextCursor,
    },
    tasks:
      section === "tasks"
        ? b.tasks.map(
            ({
              id,
              title,
              state,
              workerLabel,
              reviewerLabel,
              recoverySignal,
            }) => ({
              id,
              title,
              state,
              workerLabel,
              reviewerLabel,
              recoverySignal,
            }),
          )
        : [],
    events:
      section === "events"
        ? b.events.map(({ id, kind, created_at, task_id }) => ({
            id,
            kind,
            created_at,
            task_id,
          }))
        : [],
  };
}
export type ObserverPage = ReturnType<typeof observerPage>;
