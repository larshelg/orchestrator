import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AcpRuns } from "./acp-runs.js";
import { installedGrants } from "./cloud-grants.js";
import type { Effort } from "./reasoning.js";
import type { Store } from "./store.js";

export type ReviewAccess = { proof: string; queue: string; reference: string };

type Assignment = {
  local: number;
  cloud: number;
  thread: string;
  session: string;
  model: string;
  effort: Effort;
};

function check(ok: unknown): asserts ok {
  if (!ok) throw Error("Mixed assignment unavailable.");
}

// Same connection-local schema as the private gateway. Assign and approve
// inside one transaction on the disposable request board.
export function trialGrants(db: Store) {
  db.db.exec(`CREATE TEMP TABLE IF NOT EXISTS cloud_grants(
    challenge TEXT PRIMARY KEY, session_hash TEXT NOT NULL, proof_hash TEXT NOT NULL,
    expires INTEGER NOT NULL, attempt INTEGER UNIQUE, generation INTEGER)`);
}

// The local host selects both text tasks, the native task and its MCP
// session. Only the reviewer can match the checkout and public challenge.
export function mixedAssignment(
  db: Store,
  reviewer: string,
  request: string,
  revision: string,
  current: () => boolean,
  authorize: (
    caller: unknown,
    input: ReviewAccess,
    expected: string,
  ) => unknown,
) {
  const runs = new AcpRuns(db);
  const grants = installedGrants(db, reviewer, current);
  const launch = randomUUID();
  let assignment: Assignment | undefined;

  function queued() {
    check(assignment && current());
    check(
      db.one(
        "SELECT 1 FROM tasks WHERE id=? AND reviewer=? AND state='queued'",
        assignment.cloud,
        reviewer,
      ),
    );
    return assignment;
  }

  return {
    launch,
    bind(input: Assignment) {
      check(!assignment && current() && input.local !== input.cloud);
      check(
        z.uuid().safeParse(input.thread).success &&
          input.session.trim() &&
          input.session !== reviewer,
      );
      check(
        db.one<{ n: number }>(
          `SELECT count(*) n FROM tasks WHERE reviewer=? AND
           ((id=? AND state='queued') OR (id=? AND (state='queued' OR
             attempt_id=(SELECT attempt FROM acp_runs WHERE id=? AND reviewer=?))))`,
          reviewer,
          input.cloud,
          input.local,
          request,
          reviewer,
        )?.n === 2,
      );
      trialGrants(db);
      // A new reviewer pairing cannot adopt a pending challenge.
      db.run("DELETE FROM temp.cloud_grants WHERE attempt IS NULL");
      assignment = { ...input };
    },
    auth: {
      register(session: unknown) {
        return db.transaction(() => {
          check(queued().session === session);
          return grants.register(session);
        });
      },
      identity: grants.identity,
    },
    approve(
      caller: unknown,
      input: ReviewAccess & {
        thread: string;
        revision: string;
        challenge: string;
      },
    ) {
      return db.transaction(() => {
        authorize(caller, input, launch);
        const job = queued();
        check(input.thread === job.thread && input.revision === revision);
        const prior = db.all<{
          worker: string;
          decision: string;
          note: string;
        }>(
          `SELECT a.worker,m.decision,m.note FROM attempts a LEFT JOIN messages m
           ON m.attempt_id=a.id AND m.kind='completed' WHERE a.task_id=?`,
          job.cloud,
        );
        if (prior.length) {
          const run = runs.status(reviewer, request);
          check(run.taskId === job.local && run.provider?.unconfirmed === 0);
          check(
            prior.length === 1 &&
              prior[0].worker === job.thread &&
              prior[0].decision === "requeue" &&
              prior[0].note?.trim(),
          );
        }
        const { attemptId } = db.assign(
          reviewer,
          job.cloud,
          job.thread,
          "Cloud Worker",
        );
        grants.approve(job.thread, attemptId, input.challenge);
        // Discard sibling challenges. A correction requires a new registration.
        db.run("DELETE FROM temp.cloud_grants WHERE attempt IS NULL");
        if (!prior.length)
          runs.launch(reviewer, {
            taskId: job.local,
            requestId: request,
            model: job.model,
            effort: job.effort,
          });
        return prior.length
          ? { attemptId, reason: prior[0].note }
          : { attemptId };
      });
    },
    revoke: grants.revoke,
  };
}
