// Experiment 2. Trusted scripted reviewer, disposable board, no Desktop sender.
// The grant exists only in the fixture. A task description cannot opt itself in.

import { randomUUID } from "node:crypto";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { z } from "zod";
import { Store } from "../dist/store.js";

export function fixture(t) {
  const dir = realpathSync(
    mkdtempSync(join(tmpdir(), "coordinator-research-")),
  );
  const path = join(dir, "board.sqlite");
  const clients = [],
    stores = [];
  const open = (root = "") => {
    const store = new Store(path, Date.now, root);
    stores.push(store);
    return store;
  };
  t.after(async () => {
    try {
      await Promise.all(clients.map((c) => c.close()));
    } finally {
      for (const store of stores) store.db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
  return {
    dir,
    path,
    clients,
    open,
    reviewer: randomUUID(),
    worker: randomUUID(),
  };
}

export const toolsToCheck = z
  .array(
    z.enum([
      "claim_task",
      "review_result",
      "apply_integration",
      "complete_task",
    ]),
  )
  .min(1)
  .max(4);

export function criteriaFor(question) {
  return `Report the sorted Worker catalog to verify visibility of ${toolsToCheck.parse(JSON.parse(question)).join(", ")}.`;
}

// One simulated poll. Bind the trusted reviewer's opt-in to the exact board,
// recipients and attempt. Never follow a replacement or retry an uncertain send.
export async function poll(db, route, grant, send) {
  if (db.transaction(() => reserveResearch(db, route, grant)))
    await deliverReserved(db, grant, send);
}

export function eligibleResearch(db, route, grant) {
  if (!db.db.isTransaction) throw Error("Reservation requires a transaction");
  const { reviewer, worker } = route;
  if (
    grant?.mode !== "read-only-research" ||
    grant.reviewer !== reviewer ||
    grant.worker !== worker ||
    grant.path !== db.db.location()
  )
    return;
  const { attemptId } = grant;

  db.coordinator(reviewer);
  if (db.isLocalWorker(worker) || db.cloudAttempt(attemptId)) return false;
  return !!db.one(
    `SELECT 1 FROM attempts a
       JOIN tasks t ON t.id=a.task_id AND t.attempt_id=a.id
       JOIN sessions s ON s.id=a.worker AND s.owner=t.owner
       WHERE a.id=? AND t.id=? AND t.owner=? AND t.reviewer=t.owner AND a.worker=?
       AND s.role='worker' AND s.supervisor=t.reviewer AND t.orchestrator IS NULL
       AND t.state='assigned' AND a.ended_at IS NULL AND a.requested_effort IS NULL
       AND NOT EXISTS (SELECT 1 FROM workspaces w WHERE w.attempt_id=a.id)`,
    attemptId,
    grant.taskId,
    reviewer,
    worker,
  );
}

export function reserveResearch(db, route, grant) {
  if (!eligibleResearch(db, route, grant)) return false;
  return (
    db.run(
      `INSERT INTO desktop_sends(attempt_id,purpose,state,generation,updated_at)
    VALUES(?,'assignment','sending',1,?) ON CONFLICT(attempt_id,purpose) DO NOTHING`,
      grant.attemptId,
      db.now(),
    ).changes === 1
  );
}
export function promptFor(attemptId) {
  return `Check your read-only Coordinator research assignment. Attempt ${attemptId}. No file edits.`;
}
export async function deliverReserved(
  db,
  { worker, attemptId, generation = 1 },
  send,
) {
  if (
    !db.one(
      "SELECT 1 FROM desktop_sends WHERE attempt_id=? AND purpose='assignment' AND state='sending' AND generation=?",
      attemptId,
      generation,
    )
  )
    return;
  let state = "queued";
  try {
    await send(worker, promptFor(attemptId));
  } catch {
    state = "uncertain";
  }
  // A real claim can settle the receipt before the transport returns.
  db.run(
    "UPDATE desktop_sends SET state=?,updated_at=? WHERE attempt_id=? AND purpose='assignment' AND state='sending' AND generation=?",
    state,
    db.now(),
    attemptId,
    generation,
  );
}

export async function workerClient({ dir, path, clients, worker, root }) {
  const client = new Client({ name: "research-pilot", version: "1" });
  clients.push(client);
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve("dist/desktop.mjs"), "--stdio", "--worker"],
      cwd: dir,
      env: {
        NODE_ENV: "production",
        COORDINATOR_DB: path,
        CODEX_THREAD_ID: worker,
        ...(root ? { COORDINATOR_WORKSPACE_ROOT: root } : {}),
        SKYBRIDGE_TELEMETRY_DISABLED: "1",
      },
    }),
  );
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  return { client, call };
}
