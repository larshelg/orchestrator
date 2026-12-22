// Stage 15B. Private, disposable experiment. No installed server imports this.
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AcpRuns, models } from "../dist/acp-runs.js";
import { Store } from "../dist/store.js";
import { fixtureApproval } from "./acp-fixture.mjs";

function requireScope(ok) {
  if (!ok) throw Error("Unavailable");
}

// Join Store writes to the pilot's synchronous scope check, as in Experiment 12.
class Pilot extends Store {
  transaction(fn, readOnly = false) {
    if (this.db.isTransaction) return fn();
    return super.transaction(fn, readOnly);
  }
}

export function handoff(
  now = Date.now,
  mode = "reports",
  reviewer = randomUUID(),
) {
  requireScope(["reports", "single", "local", "mixed"].includes(mode));
  const mixed = mode === "mixed";
  const local = mode === "local" || mixed;
  const dir = mkdtempSync(join(tmpdir(), "coordinator-dot-"));
  const path = join(dir, "board.sqlite");
  const db = new Pilot(path, now, "");
  const owner = randomUUID(),
    requestId = randomUUID();
  db.register(owner, undefined, "Fixture owner");
  const queue = `trial${randomBytes(6).toString("hex")}`;
  const runs = local ? new AcpRuns(db) : undefined;
  const launchRef = randomUUID();
  const brief = mixed
    ? "Check both addition reports independently. Keep verified work. Permit one correction from the same cloud task. Return one total."
    : local
      ? "Request the approved addition once. Check the subtotal independently. Stop on uncertainty."
      : "Recompute each subtotal. Accept correct reports and requeue incorrect ones. No launches. Stop and ask the operator about anything else.";
  const reports = [
    ["A", "4+6+8", "18"],
    ["B", "3+5+7+9+11", "34"],
  ];
  if (mode === "single") reports.pop();
  let pairing,
    approved = false,
    closed = false,
    objective,
    jobs,
    reference;
  function active() {
    return !closed && approved && now() < pairing.expires;
  }
  function current() {
    return Boolean(
      active() &&
        objective &&
        db.one(
          "SELECT 1 FROM tasks WHERE id=? AND owner=? AND orchestrator=? AND state='running' AND attempt_id=?",
          objective.taskId,
          owner,
          reviewer,
          objective.attemptId,
        ),
    );
  }
  function bound() {
    requireScope(current());
  }
  function submit(id) {
    requireScope(active());
    requireScope(id === requestId);
    if (objective) return objective.taskId;
    const created = db.transaction(() => {
      requireScope(active());
      const scope = JSON.stringify({
        requestId,
        queue,
        deadline: pairing.expires,
        limit: mode === "local" ? 1 : reports.length,
        ...(mixed && { cloudAttempts: 2 }),
      });
      const { taskId, attemptId } = db.delegate(
        owner,
        "Check subtotals",
        scope,
        brief,
        reviewer,
        "Dot",
      );
      db.claim(reviewer, attemptId);
      if (local) {
        const child = db.create(
          reviewer,
          "A",
          "Sum 4, 6 and 8. Report the subtotal and its expression.",
        );
        runs.setEnabled(reviewer, true);
        runs.approve(
          reviewer,
          fixtureApproval([child.taskId], {
            model: models[1],
            efforts: ["medium"],
            requests: 2,
            expiresAt: pairing.expires,
          }),
        );
        const cloud = mixed
          ? db.create(
              reviewer,
              "B",
              "Sum 3, 5, 7, 9 and 11. Report the subtotal and its expression.",
            ).taskId
          : undefined;
        return { taskId, attemptId, child: child.taskId, cloud, work: [] };
      }
      const work = reports.map(([label, expression, answer]) => {
        const worker = randomUUID();
        const task = db.create(reviewer, label, expression);
        const assignment = db.assign(reviewer, task.taskId, worker, label);
        db.claim(worker, assignment.attemptId);
        return { worker, attemptId: assignment.attemptId, expression, answer };
      });
      return { taskId, attemptId, work };
    });
    objective = created;
    if (!local) jobs = created.work;
    return created.taskId;
  }
  // The trusted writer signals once after both commits. 15B.5 also checks
  // outstanding deliveries on reconnect and when the next lease is due.
  function writeReports() {
    bound();
    requireScope(jobs);
    const batch = jobs;
    jobs = undefined;
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import {Store} from ${JSON.stringify(new URL("../dist/store.js", import.meta.url).href)};
      import {readFileSync} from "node:fs";
      const db=new Store(process.env.COORDINATOR_DB,Date.now,"","existing");
      try {
        for(const job of JSON.parse(readFileSync(0,"utf8")))
          db.finish(job.worker,job.attemptId,"completed",job.answer,job.expression);
      } finally {db.db.close()}
    `,
      ],
      { env: { COORDINATOR_DB: path }, input: JSON.stringify(batch) },
    );
  }
  function rows() {
    if (!objective.work.length) return [];
    return db.all(
      `SELECT m.id,t.title AS label,m.body AS answer,a.evidence AS expression,m.decision
      FROM tasks t JOIN attempts a ON a.task_id=t.id JOIN messages m ON m.attempt_id=a.id
      WHERE t.objective_id=? AND t.owner=? AND t.reviewer=? AND m.recipient=?
      AND a.id IN (?,?) AND m.kind='completed' AND m.sender=a.worker ORDER BY t.id`,
      objective.taskId,
      owner,
      reviewer,
      reviewer,
      objective.work[0].attemptId,
      objective.work[1]?.attemptId ?? null,
    );
  }
  function reconcile() {
    if (!objective || reference) return;
    bound();
    if (local) {
      if (!objective.work.length) return;
      const run = runs.status(reviewer, requestId);
      if (
        run.state !== "finished" ||
        !run.receipt ||
        run.provider.unconfirmed !== 0
      )
        return;
    }
    const pending = rows().filter((r) => !r.decision);
    if (pending.length !== (local ? 1 : reports.length)) return;
    reference = randomUUID();
    return { reference };
  }
  function access(session, input, expected = reference) {
    bound();
    requireScope(
      session === pairing.session &&
        input.proof === pairing.proof &&
        input.queue === queue &&
        expected &&
        input.reference === expected,
    );
  }
  // The remote caller never supplies provider options, task text or a board ID.
  const dot = {
    pair(session, target) {
      requireScope(
        !closed &&
          !pairing &&
          target === queue &&
          typeof session === "string" &&
          session.trim() &&
          session.length <= 1024,
      );
      const challenge = randomUUID(),
        proof = randomBytes(24).toString("hex");
      pairing = { session, challenge, proof, expires: now() + 300000 };
      return { challenge, proof };
    },
    read(session, input) {
      return db.transaction(() => {
        access(session, input);
        return {
          brief,
          deadline: pairing.expires,
          reports: rows().filter((r) => !r.decision),
        };
      }, true);
    },
    decide(session, input) {
      return db.transaction(() => {
        access(session, input);
        const { messageId, decision } = input;
        requireScope(
          ["accept", "requeue"].includes(decision) &&
            rows().some((r) => r.id === messageId),
        );
        return db.acknowledge(
          reviewer,
          messageId,
          decision,
          decision === "accept"
            ? "Subtotal verified"
            : "Incorrect subtotal. Recompute all terms.",
        );
      });
    },
  };
  if (local) {
    dot.launch = (session, input) => {
      const run = db.transaction(() => {
        access(session, input, launchRef);
        return runs.launch(reviewer, {
          requestId,
          taskId: objective.child,
          model: models[1],
          effort: "medium",
        });
      });
      objective.work = [{ attemptId: run.attemptId }];
      return { state: run.state };
    };
  }
  return {
    queue,
    requestId,
    dot,
    approve(challenge) {
      requireScope(
        !closed &&
          !approved &&
          pairing &&
          pairing.challenge === challenge &&
          now() < pairing.expires,
      );
      pairing.expires = now() + 15 * 60000;
      approved = true;
    },
    submit,
    launchEvent() {
      bound();
      requireScope(local && !objective.work.length);
      return { reference: launchRef };
    },
    writeReports,
    reconcile,
    current,
    // The private gateway outlives the delivery process. A restarted
    // publisher may request a wake, but cannot create a new objective.
    reviewNotice() {
      bound();
      if (!reference) return reconcile();
      if (rows().some((row) => !row.decision)) return { reference };
    },
    inspect(id) {
      requireScope(id === requestId && objective);
      return rows().map(({ label, answer, expression, decision }) => ({
        label,
        answer,
        expression,
        decision,
      }));
    },
    revoke() {
      if (!closed && local && objective) runs.setEnabled(reviewer, false);
      closed = true;
      pairing = undefined;
    },
    close() {
      this.revoke();
      db.db.close();
      rmSync(dir, { recursive: true, force: true });
    },
    // Trusted fixture diagnostics only. Never expose these over MCP.
    mixedScope(session, input) {
      requireScope(mixed);
      access(session, input, launchRef);
      return objective;
    },
    mixedObjective(id) {
      requireScope(mixed && id === requestId && objective);
      return objective;
    },
    requireCloudSession(session) {
      bound();
      requireScope(mixed && session && session !== pairing.session);
      return objective.cloud;
    },
    db,
    runs,
    reviewer,
  };
}
