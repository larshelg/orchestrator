import { randomBytes, randomUUID } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { isAbsolute } from "node:path";
import { z } from "zod";
import { AcpRuns } from "./acp-runs.js";
import { mixedAssignment, type ReviewAccess } from "./dot-mixed.js";
import { Store } from "./store.js";
import { validatePaths } from "./workspace-files.js";

const text = z
  .string()
  .max(4000)
  .refine((s) => s.trim().length > 0);
const input = z.string().min(1).max(400);
const brief = z.strictObject({
  title: text,
  project: text,
  revision: z.string().regex(/^[0-9a-f]{40}$/),
  inputs: z.array(input).min(1).max(64),
  criteria: text,
  workers: z.int().min(1).max(2),
  corrections: z.int().min(0).max(1),
  expiresAt: z.int().positive(),
  stopWhen: text,
});
const approval = z.strictObject({
  id: z.uuid(),
  operator: z.uuid(),
  owner: z.uuid(),
  requester: z.uuid(),
  reviewer: z.uuid(),
  brief,
});
const request = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("submit"), id: z.uuid(), brief }),
  z.strictObject({ op: z.literal("status"), id: z.uuid() }),
]);
const evidence = z.strictObject({
  finding: text,
  sources: z
    .array(z.strictObject({ path: input, line: z.int().positive() }))
    .min(1)
    .max(32),
});

type Binding = Omit<z.infer<typeof approval>, "brief"> & {
  brief: string;
  task: number | null;
  attempt: number | null;
  generation: number;
};
type Report = {
  id: number;
  attempt: number;
  summary: string;
  evidence: string;
};
type Approved = Binding & { approved: z.infer<typeof brief> };

function requireAccess(ok: unknown): asserts ok {
  if (!ok) throw Error("Request unavailable.");
}

// Only explicit new trial files get the extra table. Reopen never installs
// it or upgrades an existing board. No credentials or report copies here.
export class RequestBoard extends Store {
  constructor(
    path: string,
    mode: "create" | "existing",
    now = Date.now,
    workspaceRoot = "",
  ) {
    requireAccess(isAbsolute(path));
    if (mode === "create") closeSync(openSync(path, "wx", 0o600));
    super(path, now, workspaceRoot, mode === "create" ? "open" : "existing");
    try {
      if (mode === "create")
        this.db.exec(`CREATE TABLE dot_requests(
          id TEXT PRIMARY KEY NOT NULL, operator TEXT NOT NULL, requester TEXT NOT NULL,
          owner TEXT NOT NULL REFERENCES sessions(id), reviewer TEXT UNIQUE NOT NULL,
          brief TEXT NOT NULL, task INTEGER UNIQUE REFERENCES tasks(id),
          attempt INTEGER UNIQUE REFERENCES attempts(id), generation INTEGER NOT NULL DEFAULT 0,
          wake TEXT NOT NULL DEFAULT (lower(hex(randomblob(32)))),
          revoked INTEGER, CHECK((task IS NULL)=(attempt IS NULL))
        );
        -- The dispatcher commits a successful delivery with awaiting_ack.
        -- Close an uncertain occurrence too if all its reports were decided.
        CREATE TRIGGER next_wake AFTER UPDATE OF state ON deliveries
        WHEN NEW.state IN ('awaiting_ack','acknowledged')
        BEGIN
          UPDATE dot_requests SET wake=lower(hex(randomblob(32)))
          WHERE reviewer=(SELECT recipient FROM messages WHERE id=NEW.message_id)
            AND (NEW.state='awaiting_ack' OR NOT EXISTS (
              SELECT 1 FROM deliveries d JOIN messages m ON m.id=d.message_id
              WHERE m.recipient=dot_requests.reviewer AND m.acknowledged_at IS NULL AND d.tries>0));
        END`);
      else
        requireAccess(
          this.one(
            "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='dot_requests'",
          ),
        );
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  // As in the 15B fixture, synchronous Store operations join the outer
  // approval check. An exception rolls back the complete command.
  override transaction<T>(fn: () => T, readOnly = false): T {
    return this.db.isTransaction ? fn() : super.transaction(fn, readOnly);
  }

  // Only the trusted local host holds the board and can grant access.
  approveRequest(value: unknown) {
    const { id, operator, owner, reviewer, requester, brief } =
      approval.parse(value);
    validatePaths(brief.inputs);
    this.transaction(() => {
      this.coordinator(owner);
      requireAccess(
        brief.expiresAt > this.now() &&
          requester !== reviewer &&
          !this.session(requester) &&
          !this.session(reviewer),
      );
      this.run(
        `INSERT INTO dot_requests(id,operator,owner,requester,reviewer,brief)
        VALUES (?,?,?,?,?,?)`,
        id,
        operator,
        owner,
        requester,
        reviewer,
        JSON.stringify(brief),
      );
    });
  }

  revokeRequest(operator: string, id: string) {
    requireAccess(
      this.run(
        "UPDATE dot_requests SET revoked=? WHERE operator=? AND id=? AND revoked IS NULL",
        this.now(),
        operator,
        id,
      ).changes === 1,
    );
  }

  private binding(id: string) {
    const row = this.one<Binding>(
      "SELECT * FROM dot_requests WHERE id=? AND revoked IS NULL",
      id,
    );
    requireAccess(row);
    const approved = brief.parse(JSON.parse(row.brief));
    requireAccess(approved.expiresAt > this.now());
    return { ...row, approved };
  }

  // Identities come from the local channel, never from a request body.
  requester(operator: string, thread: string) {
    return (value: unknown) => {
      const parsed = request.safeParse(value);
      requireAccess(parsed.success);
      const msg = parsed.data;
      // A caller must never receive a receipt for an uncommitted change.
      return super.transaction(() => {
        const row = this.binding(msg.id);
        requireAccess(
          row.operator === operator &&
            row.requester === thread &&
            !this.session(thread),
        );
        if (msg.op === "submit") {
          requireAccess(JSON.stringify(msg.brief) === row.brief);
          if (row.task !== null) return { objective: row.task };
          requireAccess(
            !this.one(`SELECT 1 FROM dot_requests r JOIN tasks t ON t.id=r.task
            WHERE t.state NOT IN ('done','cancelled','failed')`),
          );
          const { taskId, attemptId } = this.delegate(
            row.owner,
            msg.brief.title,
            row.brief,
            msg.brief.criteria,
            row.reviewer,
            "Hosted reviewer",
          );
          this.run(
            "UPDATE sessions SET pairing_hash=NULL WHERE id=?",
            row.reviewer,
          );
          requireAccess(
            this.run(
              "UPDATE dot_requests SET task=?,attempt=? WHERE id=? AND task IS NULL",
              taskId,
              attemptId,
              row.id,
            ).changes === 1,
          );
          return { objective: taskId };
        }
        return this.status(row);
      }, msg.op === "status");
    };
  }

  private status(row: Approved) {
    if (row.task === null) return { state: "approved" };
    // Requeue clears the active attempt. Keep its owner's decision but
    // never follow this task to a different attempt or its evidence.
    const receipt = this.one<{
      state: string;
      decision: string | null;
      evidence: string | null;
    }>(
      `SELECT CASE WHEN t.attempt_id=a.id THEN t.state ELSE 'needs_attention' END AS state,
             m.decision,a.evidence FROM tasks t
           JOIN attempts a ON a.task_id=t.id AND a.worker=t.orchestrator
           LEFT JOIN messages m ON m.attempt_id=a.id AND m.sender=a.worker
             AND m.recipient=t.owner AND m.kind IN ('completed','failed') AND m.acknowledged_at IS NOT NULL
           WHERE t.id=? AND t.owner=? AND t.orchestrator=? AND a.id=?`,
      row.task,
      row.owner,
      row.reviewer,
      row.attempt,
    );
    if (!receipt) return { state: "needs_attention" };
    const { state, decision } = receipt;
    if (state !== "done" || decision !== "accept") return { state, decision };
    try {
      const saved = z
        .record(z.string(), z.unknown())
        .parse(JSON.parse(receipt.evidence ?? ""));
      if (row.approved.workers === 2) {
        const accepted = this.mixedEvidence(row, saved.finding);
        requireAccess(JSON.stringify(accepted) === receipt.evidence);
        return { state, decision, evidence: accepted };
      }
      const accepted = evidence.parse(saved);
      if (accepted.sources.every((s) => row.approved.inputs.includes(s.path)))
        return { state, decision, evidence: accepted };
    } catch {
      /* Withhold unstructured output. */
    }
    return { state: "needs_attention", decision };
  }

  private citations(row: Approved, raw: string) {
    // Reserve half of the final citation budget for each report.
    const sources = evidence.shape.sources.max(16).parse(JSON.parse(raw));
    requireAccess(sources.every((s) => row.approved.inputs.includes(s.path)));
    return sources;
  }

  private accepted(row: Approved) {
    return this.all<Report>(
      `SELECT m.id,m.body AS summary,a.id AS attempt,a.evidence FROM tasks t
       JOIN attempts a ON a.id=t.attempt_id AND a.task_id=t.id
       JOIN messages m ON m.attempt_id=a.id AND m.sender=a.worker AND m.recipient=t.reviewer
       WHERE t.objective_id=? AND t.owner=? AND t.reviewer=? AND t.state='done'
         AND m.kind='completed' AND m.decision='accept' AND m.acknowledged_at IS NOT NULL ORDER BY t.id`,
      row.task,
      row.owner,
      row.reviewer,
    );
  }

  // Derive both links from current accepted attempts under the same lock
  // as submission. Recheck the saved receipt on the requester channel.
  private mixedEvidence(row: Approved, finding: unknown) {
    const accepted = this.accepted(row);
    requireAccess(
      typeof finding === "string" && !/[a-f0-9]{48}/i.test(finding),
    );
    const run = new AcpRuns(this).status(row.reviewer, row.id);
    const local = accepted.find((r) => r.attempt === run.attemptId);
    const cloud = accepted.find((r) => this.cloudAttempt(r.attempt));
    requireAccess(
      accepted.length === 2 &&
        local &&
        cloud &&
        local !== cloud &&
        run.receipt?.messageId === local.id &&
        run.state === "finished" &&
        run.provider?.unconfirmed === 0,
    );
    const sources = [local, cloud].flatMap((r) =>
      this.citations(row, r.evidence),
    );
    return {
      ...evidence.parse({ finding, sources }),
      reports: [local.id, cloud.id],
    };
  }

  private reviewObjective(row: Binding) {
    const task = this.one<{ state: string }>(
      `SELECT state FROM tasks WHERE id=? AND owner=? AND orchestrator=? AND attempt_id=?
        AND state IN ('assigned','running')`,
      row.task,
      row.owner,
      row.reviewer,
      row.attempt,
    );
    requireAccess(task);
    return task.state;
  }

  // The trusted host checks the public challenge with the intended session.
  // A confirmed replacement invalidates old connections across processes.
  pairReviewer(id: string, session: string) {
    const row = this.binding(id);
    const { reviewer, attempt, approved } = row;
    requireAccess(session === reviewer && attempt);
    this.reviewObjective(row);
    const challenge = randomUUID();
    const proof = randomBytes(24).toString("hex");
    const deadline = this.now() + 300_000;
    return {
      challenge,
      proof,
      confirm: (operator: string, answer: string) => {
        requireAccess(operator === row.operator && answer === challenge);
        super.transaction(() => {
          requireAccess(
            this.now() < deadline && this.now() < approved.expiresAt,
          );
          requireAccess(
            this.run(
              `UPDATE dot_requests SET generation=generation+1
            WHERE id=? AND generation=? AND revoked IS NULL`,
              id,
              row.generation,
            ).changes === 1,
          );
          // Replacement invalidates the old TEMP grants even if the old
          // connection is gone. Preserve the remote route and its receipts.
          if (row.generation)
            for (const { task, attempt } of this.all<{
              task: number;
              attempt: number;
            }>(
              `SELECT t.id task,t.attempt_id attempt FROM tasks t
               JOIN cloud_routes c ON c.attempt_id=t.attempt_id AND c.approved=1
               WHERE t.objective_id=? AND t.reviewer=?`,
              row.task,
              reviewer,
            ))
              this.event(
                row.owner,
                task,
                attempt,
                "cloud_revoked",
                "Reviewer replaced",
              );
          if (this.reviewObjective(row) === "assigned")
            this.claim(reviewer, attempt);
        });
        return this.reviewGrant(row, proof);
      },
    };
  }

  private reviewGrant(row: Approved, proof: string) {
    const { id, reviewer, task, approved } = row;
    const expires = Math.min(this.now() + 900_000, approved.expiresAt);
    const queue = randomUUID(),
      reference = randomUUID();
    let closed = false;
    const current = () =>
      !closed &&
      this.now() < expires &&
      Boolean(
        this.one(
          `SELECT 1 FROM dot_requests r JOIN tasks t ON t.id=r.task AND t.attempt_id=r.attempt
           JOIN sessions s ON s.id=r.reviewer AND s.owner=r.owner AND s.role='orchestrator'
           WHERE r.id=? AND r.generation=? AND r.revoked IS NULL
             AND t.owner=r.owner AND t.orchestrator=r.reviewer AND t.state='running'`,
          id,
          row.generation + 1,
        ),
      );
    const reviewItems = () => {
      requireAccess(current());
      const totals = this.one<{ workers: number; corrections: number }>(
        `SELECT count(DISTINCT t.id) AS workers, count(m.id) AS corrections
             FROM tasks t LEFT JOIN attempts a ON a.task_id=t.id
             LEFT JOIN messages m ON m.attempt_id=a.id AND m.decision='requeue'
             WHERE t.objective_id=?`,
        task,
      );
      requireAccess(
        totals &&
          totals.workers <= approved.workers &&
          totals.corrections <= approved.corrections,
      );
      const pending = this.all<Report>(
        `SELECT m.id,m.body AS summary,a.id AS attempt,a.evidence FROM tasks t
             JOIN attempts a ON a.task_id=t.id AND a.id=t.attempt_id
             JOIN messages m ON m.attempt_id=a.id AND m.sender=a.worker AND m.recipient=t.reviewer
             WHERE t.objective_id=? AND t.owner=? AND t.reviewer=? AND t.state='review'
               AND m.kind='completed' AND m.acknowledged_at IS NULL ORDER BY m.id`,
        task,
        row.owner,
        reviewer,
      );
      return { pending, corrections: totals.corrections };
    };
    // Only a claimed managed Desktop assignment can supply a question.
    // Only the latest blocker is current, even if it has since been answered.
    // Order by ID so resuming and blocking in the same millisecond is safe.
    // The reviewer cannot name a recipient or enable Desktop delivery.
    const questions = (replayId: number | null = null) =>
      this.all<{
        id: number;
        attempt: number;
        question: string;
        worker: string;
        note: string;
        acknowledged: number | null;
      }>(
        `SELECT m.id,a.id AS attempt,m.body AS question,a.worker,m.note,m.acknowledged_at acknowledged
         FROM tasks t JOIN attempts a ON a.id=t.attempt_id AND a.task_id=t.id
         JOIN messages m ON m.attempt_id=a.id AND m.sender=a.worker AND m.recipient=t.reviewer
         JOIN desktop_sends d ON d.attempt_id=a.id AND d.purpose='assignment' AND d.state='received'
         JOIN workspaces w ON w.attempt_id=a.id AND w.retired IS NULL AND w.kind<>'cloud_sandbox'
         WHERE t.objective_id=? AND t.owner=? AND t.reviewer=? AND t.state='blocked'
           AND a.ended_at IS NULL AND a.read_only_research=0
           AND m.id=(SELECT max(id) FROM messages WHERE attempt_id=a.id AND kind='blocker')
           AND (m.acknowledged_at IS NULL OR (m.id=? AND m.decision='ack')) ORDER BY m.id`,
        task,
        row.owner,
        reviewer,
        replayId,
      );
    const authorize = (
      caller: unknown,
      input: ReviewAccess,
      expected: string = reference,
    ) => {
      requireAccess(
        caller === reviewer &&
          input.proof === proof &&
          input.queue === queue &&
          input.reference === expected,
      );
      return reviewItems();
    };
    const actionable = () =>
      this.transaction(() => {
        const { pending } = reviewItems();
        return [...pending, ...questions()].map((m) => m.id);
      }, true);
    const team =
      approved.workers === 2
        ? mixedAssignment(
            this,
            reviewer,
            id,
            approved.revision,
            current,
            authorize,
          )
        : undefined;
    const describe = ({ attempt, ...report }: Report) =>
      team
        ? { ...report, worker: this.cloudAttempt(attempt) ? "cloud" : "local" }
        : report;
    return {
      team,
      reference,
      requestId: id,
      expires,
      occurrence: () => {
        const event = this.one<{ wake: string }>(
          "SELECT wake FROM dot_requests WHERE id=?",
          id,
        );
        requireAccess(event && current());
        return event.wake;
      },
      completed: () =>
        !this.db.isTransaction &&
        this.transaction(() => this.status(row).state === "done", true),
      db: this,
      reviewer,
      queue,
      current,
      revoke() {
        closed = true;
      },
      actionable,
      reviewNotice: () => (actionable().length ? { reference } : undefined),
      dot: {
        read: (caller: unknown, input: ReviewAccess) =>
          this.transaction(() => {
            const { pending } = authorize(caller, input);
            return {
              brief: structuredClone(approved),
              reports: pending.map(describe),
              blockers: questions().map(({ id, attempt, question }) => ({
                id,
                attempt,
                question,
              })),
              ...(team && { accepted: this.accepted(row).map(describe) }),
            };
          }, true),
        answer: (
          caller: unknown,
          input: ReviewAccess & { messageId: number; answer: string },
        ) =>
          this.transaction(() => {
            authorize(caller, input);
            const body = text.parse(input.answer).trim();
            requireAccess(!/[a-f0-9]{48}/i.test(body));
            const blocker = questions(input.messageId).find(
              (m) => m.id === input.messageId,
            );
            requireAccess(blocker);
            if (blocker.acknowledged !== null) {
              // A repeated answer must match the exact message linked by the
              // original acknowledgment, even after a new pairing.
              const saved = this.one<{ messageId: number }>(
                `SELECT id messageId FROM messages WHERE attempt_id=? AND sender=? AND recipient=?
                   AND kind='message' AND 'Reply #'||id=? AND body=?`,
                blocker.attempt,
                reviewer,
                blocker.worker,
                blocker.note,
                body,
              );
              requireAccess(saved);
              return { messageId: saved.messageId };
            }
            const reply = this.send(reviewer, blocker.worker, body);
            this.acknowledge(
              reviewer,
              blocker.id,
              "ack",
              `Reply #${reply.messageId}`,
            );
            return reply;
          }),
        decide: (
          caller: unknown,
          input: ReviewAccess & {
            messageId: number;
            decision: "accept" | "requeue";
            reason?: string;
          },
        ) =>
          this.transaction(() => {
            const { pending, corrections } = authorize(caller, input);
            const report = pending.find((r) => r.id === input.messageId);
            requireAccess(report);
            const reason = input.reason?.trim();
            if (reason !== undefined)
              requireAccess(
                reason && reason.length <= 250 && !/[a-f0-9]{48}/i.test(reason),
              );
            requireAccess(
              input.decision === "accept" ||
                (input.decision === "requeue" &&
                  reason &&
                  corrections < approved.corrections),
            );
            if (team) {
              if (input.decision === "accept")
                this.citations(row, report.evidence);
              if (this.cloudAttempt(report.attempt)) {
                if (
                  this.one(
                    "SELECT 1 FROM cloud_routes WHERE attempt_id=? AND approved=1",
                    report.attempt,
                  )
                )
                  team.revoke(report.attempt);
              } else requireAccess(input.decision === "accept");
            }
            return this.acknowledge(
              reviewer,
              input.messageId,
              input.decision,
              reason ?? "Scoped report review",
            );
          }),
        finish: (caller: unknown, input: ReviewAccess & { finding: string }) =>
          this.transaction(() => {
            authorize(caller, input);
            requireAccess(team && row.attempt);
            const receipt = this.mixedEvidence(row, input.finding);
            return this.finish(
              reviewer,
              row.attempt,
              "completed",
              receipt.finding,
              JSON.stringify(receipt),
            );
          }),
      },
    };
  }
}
