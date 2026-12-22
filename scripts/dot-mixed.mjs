// Stage 15B.4 and 15B.6. No installed release, CLI or live board imports this fixture.
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { z } from "zod";
import { cloudCatalog } from "../dist/cloud-catalog.js";
import { installedGrants } from "../dist/cloud-grants.js";
import { workerServer } from "../dist/cloud-tools.js";
import { handoff } from "./dot-handoff.mjs";

function check(ok) {
  if (!ok) throw Error("Mixed trial unavailable");
}

// Forward the unmodified private Worker definitions and calls. The private
// listener takes the session from the host request, never from tool input.
export async function connectTrialWorker({ pilot, auth }) {
  const { id, tools } = await cloudCatalog("private");
  const server = workerServer(pilot.db, auth, id, "private");
  const client = new Client({ name: "mixed-trial", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  return {
    tools,
    call(session, name, args) {
      check(tools.some((t) => t.name === name));
      return client.callTool({
        name,
        arguments: args,
        _meta: { "openai/session": session },
      });
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

export function mixedTrial(revision, now = Date.now, localReviewer) {
  check(/^[a-f0-9]{40}$/.test(revision));
  // The installed dispatcher addresses the reviewer by its Desktop thread ID.
  // Hosted trials keep a fresh synthetic identity on each disposable board.
  const pilot = handoff(now, "mixed", z.uuid().optional().parse(localReviewer));
  const { db, reviewer, requestId, mixedScope } = pilot;
  // Use the gateway's connection-local table on the disposable connection so
  // that approval and assignment share one transaction and rollback together.
  db.db.exec(`CREATE TEMP TABLE cloud_grants(
    challenge TEXT PRIMARY KEY, session_hash TEXT NOT NULL, proof_hash TEXT NOT NULL,
    expires INTEGER NOT NULL, attempt INTEGER UNIQUE, generation INTEGER)`);
  const grants = installedGrants(db, reviewer, () => true);
  const pending = new Map();
  const seen = new Set();
  let workerSession;

  // Defense in addition to the gateway's session, proof and current-attempt
  // checks. Registration alone cannot select a role, reviewer or assignment.
  const auth = {
    register(sid) {
      const taskId = pilot.requireCloudSession(sid);
      check(!workerSession || sid === workerSession);
      check(
        db.one("SELECT 1 FROM tasks WHERE id=? AND state='queued'", taskId),
      );
      const pair = grants.register(sid);
      pending.set(pair.challenge, sid);
      return pair;
    },
    identity(sid, proof) {
      const identify = grants.identity(sid, proof);
      return (id) => {
        pilot.requireCloudSession(sid);
        check(sid === workerSession);
        return identify(id);
      };
    },
  };

  function reports() {
    const objective = pilot.mixedObjective(requestId);
    return db.all(
      `SELECT m.id, t.title AS label, a.id AS attempt, m.body AS answer,
       a.evidence AS expression, m.decision, m.note
       FROM messages m JOIN attempts a ON a.id=m.attempt_id
       JOIN tasks t ON t.id=a.task_id
       WHERE t.objective_id=? AND t.reviewer=? AND t.id IN (?,?)
       AND m.recipient=? AND m.sender=a.worker AND m.kind='completed'
       ORDER BY t.id, a.id`,
      objective.taskId,
      reviewer,
      objective.child,
      objective.cloud,
      reviewer,
    );
  }

  const dot = {
    pair: pilot.dot.pair,
    authorize(sid, input) {
      const { challenge, threadId, commit } = input;
      const session = pending.get(challenge);
      const receipt = db.transaction(() => {
        const job = mixedScope(sid, input);
        check(commit === revision && z.uuid().safeParse(threadId).success);
        check(session && pilot.requireCloudSession(session) === job.cloud);
        const prior = db.all(
          "SELECT worker FROM attempts WHERE task_id=?",
          job.cloud,
        );
        if (prior.length) {
          check(
            prior.length === 1 &&
              prior[0].worker === threadId &&
              workerSession === session,
          );
          const rows = reports();
          check(rows.some((r) => r.label === "B" && r.decision === "requeue"));
          check(rows.some((r) => r.label === "A" && r.decision === "accept"));
        }
        const { attemptId } = db.assign(
          reviewer,
          job.cloud,
          threadId,
          "Cloud B",
        );
        grants.approve(threadId, attemptId, challenge);
        if (!prior.length) pilot.dot.launch(sid, input);
        return { attemptId, round: prior.length + 1 };
      });
      workerSession = session;
      pending.clear();
      return receipt;
    },
    read(sid, input) {
      return db.transaction(() => {
        mixedScope(sid, input);
        const run = pilot.runs.status(reviewer, requestId);
        check(
          run.state === "finished" &&
            run.receipt?.kind === "completed" &&
            run.provider.unconfirmed === 0,
        );
        const rows = reports();
        check(
          rows.some((r) => r.label === "A") &&
            rows.some((r) => r.label === "B"),
        );
        for (const row of rows) seen.add(row.id);
        return { reports: rows };
      }, true);
    },
    decide(sid, input) {
      return db.transaction(() => {
        mixedScope(sid, input);
        const { messageId, decision, reason } = input;
        const rows = reports();
        const row = rows.find((r) => r.id === messageId);
        check(row && seen.has(messageId) && !row.decision);
        check(
          decision === "accept" ||
            (decision === "requeue" && row.label === "B" && rows.length === 2),
        );
        check(
          typeof reason === "string" &&
            reason.trim() &&
            reason.length <= 250 &&
            !/[a-f0-9]{48}/i.test(reason),
        );
        if (row.label === "B") grants.revoke(row.attempt);
        return db.acknowledge(reviewer, messageId, decision, reason);
      });
    },
    finish(sid, input) {
      return db.transaction(() => {
        const objective = mixedScope(sid, input);
        const rows = reports();
        const accepted = rows.filter((r) => r.decision === "accept");
        check(
          rows.length === 3 &&
            accepted.length === 2 &&
            Number.isSafeInteger(input.total) &&
            accepted.every((r) => /^\d{1,3}$/.test(r.answer)) &&
            accepted.reduce((n, r) => n + Number(r.answer), 0) === input.total,
        );
        return db.finish(
          reviewer,
          objective.attemptId,
          "completed",
          String(input.total),
          JSON.stringify(accepted.map((r) => r.id)),
        );
      });
    },
  };
  return {
    pilot,
    auth,
    dot,
    inspect(id) {
      const objective = pilot.mixedObjective(id);
      const receipt = db.one(
        `SELECT m.id,m.body,a.evidence FROM messages m JOIN attempts a ON a.id=m.attempt_id
         WHERE m.attempt_id=? AND m.kind='completed' AND m.sender=?`,
        objective.attemptId,
        reviewer,
      );
      const final = receipt && {
        id: receipt.id,
        body: receipt.body,
        accepted: z
          .array(z.int().positive())
          .length(2)
          .parse(JSON.parse(receipt.evidence)),
      };
      return { final: final ?? null, reports: reports() };
    },
  };
}
