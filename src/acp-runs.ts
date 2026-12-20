import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { Store } from "./store.js";
import { validatePaths } from "./workspace-files.js";
import { efforts, type Effort } from "./reasoning.js";

export const models = [
  "minimax/MiniMax-M3",
  "minimax/MiniMax-M3.1-Flash",
] as const;
type Model = (typeof models)[number];
type Scope = { base: string; paths: string[] };
type Launch = {
  requestId: string;
  taskId: number;
  model: Model;
  effort?: Effort;
  instructions?: string;
  workspace?: Scope;
};
type Run = {
  id: string;
  reviewer: string;
  worker: string;
  attempt: number;
  model: Model;
  plan: string | null;
  state:
    | "queued"
    | "starting"
    | "busy"
    | "idle"
    | "stopping"
    | "stopped"
    | "finished"
    | "failed";
  lease: string | null;
  expires: number | null;
  session: string | null;
  activity: string | null;
  closed_reason: string | null;
  updated: number;
  requested_effort: Effort | null;
  observed_model: string | null;
  observed_effort: Effort | null;
  title: string;
  criteria: string;
  task_id: number;
  taskState: string;
  current: number;
  outcome: string | null;
};
export type Job = {
  runId: string;
  lease: string;
  attemptId: number;
  model: Model;
  effort: Effort | null;
  workspace?: Scope;
};
const leaseMs = 15000;
const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");

// Only a newly initialized disposable board has these tables. No release migration.
export function initAcp() {
  const path = join(
    mkdtempSync(join(tmpdir(), "coordinator-acp-")),
    "pilot.sqlite",
  );
  const db = new Store(path);
  try {
    db.db.exec(`
 CREATE TABLE acp_runs (
 id TEXT PRIMARY KEY, reviewer TEXT NOT NULL REFERENCES sessions(id), worker TEXT UNIQUE NOT NULL REFERENCES sessions(id),
 attempt INTEGER UNIQUE NOT NULL REFERENCES attempts(id),model TEXT NOT NULL,plan TEXT,
 state TEXT NOT NULL CHECK(state IN ('queued','starting','busy','idle','stopping','stopped','finished','failed')),
 lease TEXT, expires INTEGER, session TEXT UNIQUE, activity TEXT, closed_reason TEXT, updated INTEGER NOT NULL,
 CHECK ((lease IS NULL)=(expires IS NULL)));
 CREATE TABLE acp_turns (
 request TEXT PRIMARY KEY, run TEXT NOT NULL REFERENCES acp_runs(id), fingerprint TEXT NOT NULL,
 body TEXT, started INTEGER, reason TEXT, tokens INTEGER);
 CREATE UNIQUE INDEX one_pending_turn ON acp_turns(run) WHERE reason IS NULL;
 CREATE TRIGGER acp_scope BEFORE INSERT ON workspaces
 WHEN EXISTS (SELECT 1 FROM acp_runs WHERE attempt=NEW.attempt_id AND
  (plan IS NULL OR state<>'starting' OR NEW.kind<>'local_worktree' OR NEW.restored_from IS NOT NULL
  OR NEW.root IS NOT json_extract(plan,'$.root') OR NEW.base IS NOT json_extract(plan,'$.base')
  OR NEW.paths IS NOT json_extract(plan,'$.paths')))
 BEGIN SELECT RAISE(ABORT,'Workspace outside ACP launch scope.'); END;
 `);
    return path;
  } finally {
    db.db.close();
  }
}
export function requireProfile(model: Model, effort?: Effort | null) {
  if (
    !models.includes(model) ||
    (effort &&
      !(model === models[0]
        ? effort === "none"
        : ["low", "medium", "high", "xhigh", "max"].includes(effort)))
  )
    throw Error("Unsupported MiniMax model or reasoning level.");
}

function scope(r: Run): Scope | undefined {
  if (!r.plan) return;
  const { base, paths }: Scope = JSON.parse(r.plan);
  return { base, paths };
}

// A run ID is the reviewer's stable launch request ID. It grants no access.
export class AcpRuns {
  constructor(readonly db: Store) {
    if (!db.acpPilot)
      throw Error("Local Workers require a disposable ACP pilot board.");
  }
  private read(id: string) {
    const run = this.db.one<Run>(
      `SELECT r.*, a.requested_effort,a.observed_model,a.observed_effort,a.outcome,a.task_id,t.title,t.criteria,t.state AS taskState,t.attempt_id=r.attempt AS current
 FROM acp_runs r JOIN attempts a ON a.id=r.attempt JOIN tasks t ON t.id=a.task_id WHERE r.id=?`,
      id,
    );
    if (!run) throw Error("Unknown local run.");
    return run;
  }
  private owned(actor: string, id: string) {
    this.db.reviewer(actor);
    const r = this.read(id);
    if (r.reviewer !== actor)
      throw Error("Only the assigned reviewer may control this run.");
    return r;
  }
  private expired(r: Run) {
    return r.expires !== null && r.expires <= this.db.now();
  }
  private snapshot(r: Run) {
    const receipt = this.db.one<{
      messageId: number;
      kind: string;
      decision: string | null;
    }>(
      `SELECT id as messageId,kind,decision FROM messages WHERE attempt_id=? AND kind IN ('completed','failed')`,
      r.attempt,
    );
    const turns = this.db.all<{
      requestId: string;
      started: number | null;
      reason: string | null;
      tokens: number | null;
    }>(
      "SELECT request AS requestId,started,reason,tokens FROM acp_turns WHERE run=? ORDER BY rowid",
      r.id,
    );
    return {
      runId: r.id,
      taskId: r.task_id,
      attemptId: r.attempt,
      workerId: r.worker,
      workspace: scope(r),
      sessionId: r.session,
      state: this.expired(r) ? "interrupted" : r.state,
      taskState: r.current ? r.taskState : null,
      outcome: r.outcome,
      model: r.model,
      effort: r.requested_effort,
      observedModel: r.observed_model,
      observedEffort: r.observed_effort,
      lastActivity: r.activity,
      closeReason: r.closed_reason,
      updatedAt: r.updated,
      turns,
      receipt: receipt ?? null,
    };
  }
  status(actor: string, id: string) {
    return this.db.transaction(
      () => this.snapshot(this.owned(actor, id)),
      true,
    );
  }
  private replay(
    actor: string,
    id: string,
    request: string,
    fingerprint: string,
  ) {
    const t = this.db.one<{ run: string; fingerprint: string }>(
      "SELECT run,fingerprint FROM acp_turns WHERE request=?",
      request,
    );
    if (!t) return;
    if (t.run !== id || t.fingerprint !== fingerprint)
      throw Error("Conflicting local request.");
    return this.snapshot(this.owned(actor, id));
  }
  launch(actor: string, input: Launch) {
    return this.db.transaction(() => {
      const { requestId: id, taskId, model, effort } = input;
      const workspace = input.workspace;
      let plan: string | null = null;
      if (workspace) {
        validatePaths(workspace.paths);
        const root = this.db.workspaces.root;
        if (
          !root ||
          !isAbsolute(root) ||
          !/^[a-f0-9]{40}$/.test(workspace.base)
        )
          throw Error("ACP requires an explicit workspace root and full base.");
        plan = JSON.stringify({
          root: realpathSync(root),
          base: workspace.base,
          paths: [...workspace.paths].sort(),
        });
      }
      const fingerprint = digest([
        "launch",
        actor,
        taskId,
        model,
        effort,
        plan,
        ...(input.instructions === undefined ? [] : [input.instructions]),
      ]);
      const existing = this.replay(actor, id, id, fingerprint);
      if (existing) return existing;
      const worker = randomUUID();
      const assignment = this.db.assignInTransaction(
        actor,
        taskId,
        worker,
        "OpenCode",
        effort,
      );
      requireProfile(model, assignment.effort);
      this.db.run("UPDATE sessions SET pairing_hash=NULL WHERE id=?", worker);
      this.db.run(
        "INSERT INTO acp_runs(id,reviewer,worker,attempt,model,plan,state,updated) VALUES(?,?,?,?,?,?,'queued',?)",
        id,
        actor,
        worker,
        assignment.attemptId,
        model,
        plan,
        this.db.now(),
      );
      this.db.run(
        "INSERT INTO acp_turns(request,run,fingerprint,body) VALUES(?,?,?,?)",
        id,
        id,
        fingerprint,
        input.instructions ?? null,
      );
      return this.snapshot(this.read(id));
    });
  }
  message(actor: string, id: string, request: string, body: string) {
    return this.db.transaction(() => {
      const r = this.owned(actor, id);
      const fingerprint = digest(["message", actor, id, body]);
      const existing = this.replay(actor, id, request, fingerprint);
      if (existing) return existing;
      if (
        !r.current ||
        r.outcome ||
        r.state !== "idle" ||
        this.expired(r) ||
        this.db.one(
          "SELECT 1 FROM acp_turns WHERE run=? AND reason IS NULL",
          id,
        )
      )
        throw Error(
          "Expected a live idle Worker without a pending turn or terminal report.",
        );
      this.db.run(
        "INSERT INTO acp_turns(request,run,fingerprint,body) VALUES(?,?,?,?)",
        request,
        id,
        fingerprint,
        body,
      );
      return this.snapshot(r);
    });
  }
  stop(actor: string, id: string) {
    return this.db.transaction(() => {
      const r = this.owned(actor, id);
      if (
        !this.expired(r) &&
        r.state !== "stopping" &&
        (r.state === "queued" || r.lease)
      ) {
        this.db.run(
          "UPDATE acp_runs SET state=?,updated=? WHERE id=?",
          r.lease ? "stopping" : "stopped",
          this.db.now(),
          id,
        );
        this.db.run(
          "UPDATE acp_turns SET reason='cancelled',body=NULL WHERE run=? AND started IS NULL AND reason IS NULL",
          id,
        );
      }
      return this.snapshot(this.read(id));
    });
  }

  // Only a queued run can be acquired. An expired owner may already have sent work.
  take(actor: string): Job | undefined {
    return this.db.transaction(() => {
      this.db.reviewer(actor);
      const next = this.db.one<{ id: string }>(
        "SELECT id FROM acp_runs WHERE reviewer=? AND state='queued' ORDER BY rowid LIMIT 1",
        actor,
      );
      if (!next) return;
      const r = this.read(next.id);
      if (!r.current || r.outcome || r.taskState !== "assigned")
        throw Error("Inactive ACP assignment.");
      const lease = randomUUID();
      this.db.run(
        "UPDATE acp_runs SET lease=?,expires=?,state='starting',updated=? WHERE id=?",
        lease,
        this.db.now() + leaseMs,
        this.db.now(),
        r.id,
      );
      return {
        runId: r.id,
        lease,
        attemptId: r.attempt,
        model: r.model,
        effort: r.requested_effort,
        workspace: scope(r),
      };
    });
  }
  prepare(job: Job) {
    const r = this.held(job);
    const plan = scope(r);
    if (!plan) return;
    const root = this.db.workspaces.root;
    if (
      r.state !== "starting" ||
      !root ||
      !isAbsolute(root) ||
      r.plan !== JSON.stringify({ root: realpathSync(root), ...plan })
    )
      throw Error("ACP workspace source mismatch.");
    this.db.workspaces.prepare(r.reviewer, {
      kind: "local_worktree",
      attemptId: r.attempt,
      ...plan,
    });
  }
  private held(job: Pick<Job, "attemptId" | "lease" | "runId">) {
    const r = this.read(job.runId);
    if (r.lease !== job.lease || r.attempt !== job.attemptId || this.expired(r))
      throw Error("Lost local Worker lease.");
    return r;
  }
  renew(job: Job) {
    const now = this.db.now();
    return Boolean(
      this.db.run(
        "UPDATE acp_runs SET expires=? WHERE id=? AND lease=? AND expires>? AND state<>'stopping'",
        now + leaseMs,
        job.runId,
        job.lease,
        now,
      ).changes,
    );
  }
  // Invoked by Store inside the same transaction as the claim or report.
  identity(job: Pick<Job, "attemptId" | "lease" | "runId">, claim = false) {
    return (attempt: number) => {
      const r = this.held(job);
      if (
        attempt !== r.attempt ||
        !r.current ||
        r.state !== (claim ? "starting" : "busy") ||
        (claim &&
          r.plan &&
          !this.db.one(
            "SELECT 1 FROM workspaces WHERE attempt_id=? AND retired IS NULL",
            attempt,
          ))
      )
        throw Error("Local Worker access denied.");
      return r.worker;
    };
  }
  ready(job: Job, session: string, model: string, effort: Effort) {
    this.db.transaction(() => {
      const r = this.held(job);
      if (
        !r.current ||
        r.state !== "starting" ||
        r.taskState !== "running" ||
        model !== r.model ||
        !efforts.includes(effort) ||
        (r.requested_effort && r.requested_effort !== effort)
      )
        throw Error("Local Worker settings or state changed.");
      requireProfile(r.model, effort);
      this.db.run(
        "UPDATE acp_runs SET state='idle',session=?,updated=? WHERE id=?",
        session,
        this.db.now(),
        r.id,
      );
      this.db.run(
        "UPDATE attempts SET observed_model=?,observed_effort=?,observed_turn=? WHERE id=?",
        model,
        effort,
        r.id,
        r.attempt,
      );
    });
  }
  next(job: Job) {
    return this.db.transaction(() => {
      const r = this.held(job);
      if (!r.current || r.outcome || r.state !== "idle")
        throw Error("Local Worker cannot start another turn.");
      const t = this.db.one<{ request: string; body: string | null }>(
        "SELECT request,body FROM acp_turns WHERE run=? AND started IS NULL AND reason IS NULL",
        r.id,
      );
      if (!t) return;
      this.db.run(
        "UPDATE acp_turns SET started=?,body=NULL WHERE request=?",
        this.db.now(),
        t.request,
      );
      this.db.run(
        "UPDATE acp_runs SET state='busy',activity='prompt',updated=? WHERE id=?",
        this.db.now(),
        r.id,
      );
      return {
        request: t.request,
        text:
          t.request !== r.id && t.body
            ? t.body
            : [
                r.title,
                r.criteria,
                ...(t.body ? [`For this attempt: ${t.body}`] : []),
                r.plan
                  ? `Owned files: ${JSON.stringify(scope(r)?.paths)}. Use coordinator_read_file for assigned files. Submit one final patch with coordinator_submit_changes using full text. Include report with summary and evidence in that submission when ready. A messageId means your report has been sent. Only use coordinator_complete_task separately if you submitted without report. No shell or other files.`
                  : "Use only the assigned Coordinator tools.",
                "Submit your answer with evidence via coordinator_complete_task, or report a blocker or failure.",
              ].join("\n"),
      };
    });
  }
  canSend(job: Job) {
    return Boolean(
      this.db.one(
        "SELECT 1 FROM acp_runs WHERE id=? AND lease=? AND expires>? AND state='busy'",
        job.runId,
        job.lease,
        this.db.now(),
      ),
    );
  }
  // A committed terminal report can precede the final ACP response. Once the
  // grace period expires, release the runner even if that response never comes.
  reportOverdue(job: Job) {
    return Boolean(
      this.db.one(
        `SELECT 1 FROM attempts a JOIN messages m ON m.attempt_id=a.id
       WHERE a.id=? AND a.outcome IN ('completed','failed')
       AND m.kind=a.outcome AND m.created_at <= ?`,
        job.attemptId,
        this.db.now() - 5000,
      ),
    );
  }
  activity(job: Job, activity: string) {
    this.db.run(
      "UPDATE acp_runs SET activity=?,updated=? WHERE id=? AND lease=? AND expires>? AND state='busy'",
      activity,
      this.db.now(),
      job.runId,
      job.lease,
      this.db.now(),
    );
  }
  end(job: Job, request: string, reason: string, tokens: number | null) {
    return this.db.transaction(() => {
      const r = this.held(job);
      if (
        !this.db.run(
          "UPDATE acp_turns SET reason=?,tokens=? WHERE request=? AND run=? AND started IS NOT NULL AND reason IS NULL",
          reason,
          tokens,
          request,
          r.id,
        ).changes
      )
        throw Error("Unexpected local turn.");
      if (r.state === "stopping" || r.outcome || reason !== "end_turn")
        return false;
      this.db.run(
        "UPDATE acp_runs SET state='idle',updated=? WHERE id=?",
        this.db.now(),
        r.id,
      );
      return true;
    });
  }
  close(job: Job, reason: string) {
    this.db.transaction(() => {
      const r = this.read(job.runId);
      if (r.lease !== job.lease || this.expired(r)) return;
      const state =
        r.state === "stopping" ? "stopped" : r.outcome ? "finished" : "failed";
      this.db.run(
        "UPDATE acp_turns SET reason=?,body=NULL WHERE run=? AND reason IS NULL",
        reason,
        r.id,
      );
      this.db.run(
        "UPDATE acp_runs SET state=?,lease=NULL,expires=NULL,closed_reason=?,updated=? WHERE id=?",
        state,
        reason,
        this.db.now(),
        r.id,
      );
    });
  }
}
