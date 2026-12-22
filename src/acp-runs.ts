import { diagnostic, OperatorError } from "./failures.js";
import { preflight, requireReady, conflicts } from "./workspace-preflight.js";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { Store } from "./store.js";
import { adapter, defaultHarness } from "./acp-registry.js";
import { approveTurns, turnStatus, workspacePlan } from "./acp-grants.js";
import { efforts, type Effort } from "./reasoning.js";
import {
  Approvals,
  models,
  requireProfile,
  type Charge,
} from "./acp-provider.js";
export { models, requireProfile };
type Model = string;
type Harness = string;
type Scope = { base: string; paths: string[] };
type Launch = {
  harness?: Harness;
  requestId: string;
  taskId: number;
  model: Model;
  effort?: Effort;
  instructions?: string;
  workspace?: Scope;
};
type Run = {
  project: string | null;
  build: string | null;
  harness: Harness;
  id: string;
  reviewer: string;
  worker: string;
  attempt: number;
  model: Model;
  plan: string | null;
  approval: string | null;
  provider_error: string | null;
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
  last_tool_at: number | null;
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
  harness: Harness;
  runId: string;
  lease: string;
  attemptId: number;
  model: Model;
  effort: Effort | null;
  workspace?: Scope;
};
export type RunScope = { project: string; build: string };
type Runner = RunScope & {
  harness: Harness;
  token: string;
  expires: number;
  stopping: number;
  active: string | null;
};
const leaseMs = 15000;
const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");

// Create an isolated board for rehearsals. Reviewer enablement is separate.
export function initAcp() {
  const path = join(
    mkdtempSync(join(tmpdir(), "coordinator-acp-")),
    "pilot.sqlite",
  );
  const db = new Store(path);
  db.db.close();
  return path;
}
function scope(r: Run): Scope | undefined {
  if (!r.plan) return;
  const { base, paths }: Scope = JSON.parse(r.plan);
  return { base, paths };
}

// A run ID is the reviewer's stable launch request ID. It grants no access.
export class AcpRuns {
  constructor(
    readonly db: Store,
    readonly scope?: RunScope,
    readonly harness: Harness = defaultHarness,
  ) {
    adapter(harness);
    this.approvals = new Approvals(db, scope, harness);
  }
  private readonly approvals: Approvals;
  private runnerToken?: string;
  private runner(actor: string) {
    if (!this.scope)
      throw Error("An installed runner requires a release scope.");
    this.db.reviewer(actor);
    return this.db.one<Runner>(
      "SELECT * FROM acp_runners WHERE reviewer=?",
      actor,
    );
  }
  runnerStatus(actor: string) {
    const row = this.runner(actor);
    const enabled = !!this.db.one(
      "SELECT 1 FROM acp_reviewers WHERE reviewer=?",
      actor,
    );
    const queued = this.db.one<{ n: number }>(
      "SELECT count(*) n FROM acp_runs WHERE reviewer=? AND project=? AND build=? AND harness=? AND state='queued'",
      actor,
      this.scope?.project ?? null,
      this.scope?.build ?? null,
      this.harness,
    )?.n;
    const state = !row
      ? "stopped"
      : row.expires <= this.db.now()
        ? "expired"
        : row.project !== this.scope?.project || row.build !== this.scope.build
          ? "different_scope"
          : row.stopping
            ? "stopping"
            : row.active
              ? "working"
              : "idle";
    return {
      reviewer: actor,
      ...this.scope,
      enabled,
      harness: this.harness,
      runnerHarness: row?.harness ?? null,
      ...(!enabled
        ? { failure: diagnostic("PERMISSION_REQUIRED") }
        : state === "different_scope"
          ? { failure: diagnostic("STALE_BUILD") }
          : state === "expired" || state === "stopped"
            ? { failure: diagnostic("RUNNER_MISSING") }
            : {}),
      provider:
        adapter(this.harness).policy.unit === "requests"
          ? this.approvals.get(actor)
          : null,
      queued,
      state,
      active: state === "different_scope" ? null : (row?.active ?? null),
    };
  }
  startRunner(actor: string) {
    const scope = this.scope;
    if (!scope) throw Error("Missing release scope.");
    const token = randomUUID();
    this.db.transaction(() => {
      this.requireEnabled(actor);
      const current = this.runner(actor);
      const now = this.db.now();
      if (current && current.expires > now)
        throw Error("Another runner owns this reviewer queue.");
      this.db.run("DELETE FROM acp_runners WHERE reviewer=?", actor);
      this.db.run(
        "INSERT INTO acp_runners(reviewer,project,build,token,expires,stopping,harness) VALUES(?,?,?,?,?,0,?)",
        actor,
        scope.project,
        scope.build,
        token,
        now + leaseMs,
        this.harness,
      );
    });
    this.runnerToken = token;
  }
  // Hints only. take() checks the lease, permissions and queue again under BEGIN IMMEDIATE.
  ownsRunner(actor: string) {
    return !!this.db.one(
      "SELECT 1 FROM acp_runners JOIN acp_reviewers USING(reviewer) WHERE reviewer=? AND token=? AND stopping=0 AND expires>?",
      actor,
      this.runnerToken ?? null,
      this.db.now(),
    );
  }
  private queued(actor: string) {
    return this.db.one<{ id: string }>(
      "SELECT id FROM acp_runs WHERE reviewer=? AND project IS ? AND build IS ? AND harness=? AND state='queued' ORDER BY rowid LIMIT 1",
      actor,
      this.scope?.project ?? null,
      this.scope?.build ?? null,
      this.harness,
    );
  }
  hasQueued(actor: string) {
    return !!this.queued(actor);
  }
  pulseRunner(actor: string) {
    const now = this.db.now();
    return !!this.db.run(
      "UPDATE acp_runners SET expires=? WHERE reviewer=? AND token=? AND stopping=0 AND expires>? AND reviewer IN (SELECT reviewer FROM acp_reviewers)",
      now + leaseMs,
      actor,
      this.runnerToken ?? null,
      now,
    ).changes;
  }
  stopRunner(actor: string) {
    return this.db.transaction(() => {
      const current = this.runner(actor);
      if (current && current.expires > this.db.now()) {
        if (
          current.project !== this.scope?.project ||
          current.build !== this.scope.build
        )
          throw Error("Runner belongs to another project or build.");
        this.db.run(
          "UPDATE acp_runners SET stopping=1 WHERE reviewer=?",
          actor,
        );
        if (current.active) this.stopInTransaction(actor, current.active);
      }
      return this.runnerStatus(actor);
    });
  }
  releaseRunner(actor: string) {
    this.db.run(
      "DELETE FROM acp_runners WHERE reviewer=? AND token=?",
      actor,
      this.runnerToken ?? null,
    );
    this.runnerToken = undefined;
  }

  // Operator entry point only. No MCP tool can change the allowlist.
  setEnabled(actor: string, enabled: boolean) {
    return this.db.transaction(() => {
      this.db.reviewer(actor);
      if (enabled) {
        this.db.run(
          "INSERT INTO acp_reviewers(reviewer) VALUES(?) ON CONFLICT DO NOTHING",
          actor,
        );
      } else {
        for (const { id } of this.db.all<{ id: string }>(
          "SELECT id FROM acp_runs WHERE reviewer=? AND (state='queued' OR lease IS NOT NULL)",
          actor,
        ))
          this.stopInTransaction(actor, id);
        this.db.run(
          "UPDATE acp_runners SET stopping=1 WHERE reviewer=?",
          actor,
        );
        this.db.run(
          "UPDATE acp_approvals SET revoked=? WHERE reviewer=? AND revoked IS NULL",
          this.db.now(),
          actor,
        );
        this.db.run(
          "UPDATE acp_turn_grants SET revoked=? WHERE reviewer=? AND revoked IS NULL",
          this.db.now(),
          actor,
        );
        this.db.run("DELETE FROM acp_reviewers WHERE reviewer=?", actor);
      }
      return { reviewer: actor, enabled };
    });
  }
  grantGemini(actor: string, input: unknown) {
    const { harness: _, ...grant } = this.grantTurns(
      actor,
      input,
      "antigravity",
    );
    return { ...grant, tier: "g1-pro-tier", useG1Credits: false };
  }
  grantTurns(actor: string, input: unknown, harness = this.harness) {
    return this.db.transaction(() => {
      this.requireEnabled(actor);
      return approveTurns(adapter(harness), this.db, this.scope, actor, input);
    });
  }
  revokeGemini(actor: string, id: string) {
    return this.revokeTurns(actor, id, "antigravity");
  }
  revokeTurns(actor: string, id: string, harness = this.harness) {
    return this.db.transaction(() => {
      this.db.reviewer(actor);
      if (
        !this.db.run(
          "UPDATE acp_turn_grants SET revoked=coalesce(revoked,?) WHERE id=? AND reviewer=? AND project IS ? AND build IS ? AND harness=?",
          this.db.now(),
          id,
          actor,
          this.scope?.project ?? null,
          this.scope?.build ?? null,
          harness,
        ).changes
      )
        throw Error("Unknown turn grant for this queue.");
      if (
        this.db.one(
          "SELECT 1 FROM acp_runs WHERE id=? AND harness=?",
          id,
          harness,
        )
      )
        this.deny(actor, id, "revoked");
      return turnStatus(this.db, id, harness);
    });
  }
  approve(actor: string, input: unknown) {
    return this.db.transaction(() => {
      this.requireEnabled(actor);
      if (adapter(this.harness).policy.unit !== "requests")
        throw Error("Expected request policy.");
      return this.approvals.create(actor, input);
    });
  }
  providerStatus(actor: string) {
    this.db.reviewer(actor);
    return this.approvals.get(actor);
  }
  revoke(actor: string, id: string) {
    return this.db.transaction(() => {
      this.db.reviewer(actor);
      if (!this.approvals.get(actor, id))
        throw Error("Unknown provider approval for this queue.");
      this.db.run(
        "UPDATE acp_approvals SET revoked=? WHERE id=? AND revoked IS NULL",
        this.db.now(),
        id,
      );
      for (const row of this.db.all<{ id: string }>(
        "SELECT id FROM acp_runs WHERE approval=? AND (state='queued' OR lease IS NOT NULL)",
        id,
      ))
        this.deny(actor, row.id, "revoked");
      return this.approvals.get(actor, id);
    });
  }
  private deny(actor: string, id: string, reason: string) {
    this.db.run(
      "UPDATE acp_runs SET provider_error=coalesce(provider_error,?) WHERE id=?",
      reason,
      id,
    );
    this.stopInTransaction(actor, id);
  }
  private requireEnabled(actor: string) {
    this.db.reviewer(actor);
    if (!this.db.one("SELECT 1 FROM acp_reviewers WHERE reviewer=?", actor))
      throw new OperatorError(
        "PERMISSION_REQUIRED",
        "Local ACP is disabled for this reviewer.",
      );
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
    const selected = adapter(r.harness);
    const grant = new Approvals(this.db, this.scope, r.harness).get(
      r.reviewer,
      r.approval,
    );
    return {
      route: {
        provider: selected.provider,
        unit: selected.policy.unit,
        billing:
          selected.policy.unit === "turns"
            ? selected.policy.billing
            : !grant
              ? null
              : grant.rules.subscription
                ? "subscription"
                : "metered",
      },
      harness: r.harness,
      subscription:
        selected.policy.unit === "turns"
          ? turnStatus(this.db, r.id, r.harness)
          : null,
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
      lastToolAt: r.last_tool_at,
      lastExchange:
        this.db.one<{
          reserved: number;
          responded: number | null;
          streamStop: 0 | 1 | null;
        }>(
          `SELECT s.reserved,s.responded,s.stream_stop AS streamStop FROM acp_sends s JOIN acp_turns t ON s.turn=t.request WHERE t.run=? ORDER BY s.id DESC LIMIT 1`,
          r.id,
        ) ?? null,
      closeReason: r.closed_reason,
      providerDenial: r.provider_error,
      provider: grant && {
        id: grant.id,
        state: grant.state,
        expiresAt: grant.rules.expiresAt,
        followUps: grant.rules.followUps,
        remaining: grant.remaining,
        unconfirmed: grant.unconfirmed,
      },
      updatedAt: r.updated,
      turns,
      receipt: receipt ?? null,
    };
  }
  status(actor: string, id: string, harness: Harness = defaultHarness) {
    return this.db.transaction(() => {
      const r = this.owned(actor, id);
      if (r.harness !== harness) throw Error("Wrong harness.");
      return this.snapshot(r);
    }, true);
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
    this.requireEnabled(actor);
    const { requestId: id, taskId, model, effort } = input;
    const harness = input.harness ?? defaultHarness;
    const selected = adapter(harness);
    const plan = workspacePlan(this.db, input.workspace);
    const fingerprint = digest([
      "launch",
      ...(harness !== defaultHarness ? [harness] : []),
      actor,
      taskId,
      model,
      effort,
      plan,
      ...(input.instructions === undefined ? [] : [input.instructions]),
      ...(this.scope ? [this.scope.project, this.scope.build] : []),
    ]);
    const existing = this.replay(actor, id, id, fingerprint);
    if (existing) return existing;
    const workspace = input.workspace
      ? {
          kind: "local_worktree" as const,
          base: input.workspace.base,
          paths: input.workspace.paths,
        }
      : undefined;
    const inspected = workspace
      ? preflight(this.db, actor, this.db.workspaces.root, workspace)
      : undefined;
    return this.db.transaction(() => {
      this.requireEnabled(actor);
      const concurrent = this.replay(actor, id, id, fingerprint);
      if (concurrent) return concurrent;
      if (workspace && inspected) {
        const base = requireReady(inspected);
        if (conflicts(this.db, actor, base, workspace).size)
          throw Error("Ownership changed. Repeat workspace preflight.");
      }
      const worker = randomUUID();
      const assignment = this.db.assignInTransaction(
        actor,
        taskId,
        worker,
        selected.label,
        effort,
      );
      let approval: string | null = null;
      selected.validate(model, assignment.effort);
      if (selected.policy.unit === "requests") {
        approval = new Approvals(this.db, this.scope, harness).authorize(
          actor,
          taskId,
          model,
          assignment.effort,
          plan,
        );
      } else if (turnStatus(this.db, id, harness)?.state !== "active")
        throw new OperatorError(
          "PERMISSION_REQUIRED",
          `Missing or inactive ${selected.label} grant.`,
        );
      this.db.run("UPDATE sessions SET pairing_hash=NULL WHERE id=?", worker);
      this.db.run(
        "INSERT INTO acp_runs(id,reviewer,worker,attempt,model,plan,state,updated,project,build,approval,harness) VALUES(?,?,?,?,?,?,'queued',?,?,?,?,?)",
        id,
        actor,
        worker,
        assignment.attemptId,
        model,
        plan,
        this.db.now(),
        this.scope?.project ?? null,
        this.scope?.build ?? null,
        approval,
        harness,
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
  message(
    actor: string,
    id: string,
    request: string,
    body: string,
    harness: Harness = defaultHarness,
  ) {
    return this.db.transaction(() => {
      const r = this.owned(actor, id);
      this.requireEnabled(actor);
      if (r.harness !== harness) throw Error("Wrong harness.");
      if (
        r.project !== (this.scope?.project ?? null) ||
        r.build !== (this.scope?.build ?? null)
      )
        throw Error(
          "ACP follow-up denied outside the original project and build.",
        );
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
      if (adapter(r.harness).policy.unit === "turns") {
        const grant = turnStatus(this.db, id, harness);
        if (
          grant?.state !== "active" ||
          grant.remainingTurns <= 0 ||
          !this.runnerHeld(r)
        )
          throw Error("ACP follow-up denied.");
      } else {
        const approval = new Approvals(this.db, this.scope, harness).get(
          actor,
          r.approval,
        );
        if (approval?.state !== "active" || !approval.rules.followUps)
          throw Error(
            `MiniMax follow-up denied. Check provider approval and budget (${approval?.state ?? "missing"}).`,
          );
      }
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
    return this.db.transaction(() => this.stopInTransaction(actor, id));
  }
  private stopInTransaction(actor: string, id: string) {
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
  }

  // Only a queued run can be acquired. An expired owner may already have sent work.
  take(actor: string, subscription = false): Job | undefined {
    return this.db.transaction(() => {
      this.requireEnabled(actor);
      const now = this.db.now();
      const policy = adapter(this.harness).policy;
      if (this.scope && !this.pulseRunner(actor))
        throw new OperatorError("RUNNER_MISSING", "Inactive runner.");
      if (
        policy.unit === "turns" &&
        policy.serial &&
        this.db.one(
          "SELECT 1 FROM acp_runs WHERE harness=? AND expires>?",
          this.harness,
          now,
        )
      )
        return;
      const next = this.queued(actor);
      if (!next) return;
      const r = this.read(next.id);
      const grant =
        policy.unit === "turns"
          ? turnStatus(this.db, r.id, r.harness)
          : this.approvals.get(actor, r.approval);
      if (grant?.state !== "active") {
        this.deny(actor, r.id, grant?.state ?? "missing");
        return;
      }
      if (
        policy.unit === "requests" &&
        subscription !== ("rules" in grant && !!grant.rules.subscription)
      )
        throw Error("MiniMax credential mode does not match the approval.");
      if (!r.current || r.outcome || r.taskState !== "assigned")
        throw Error("Inactive ACP assignment.");
      if (
        this.scope &&
        !this.db.run(
          "UPDATE acp_runners SET active=? WHERE reviewer=? AND token=? AND active IS NULL",
          r.id,
          actor,
          this.runnerToken ?? null,
        ).changes
      )
        throw Error("Runner has an active job.");
      const lease = randomUUID();
      this.db.run(
        "UPDATE acp_runs SET lease=?,expires=?,state='starting',updated=? WHERE id=?",
        lease,
        now + leaseMs,
        now,
        r.id,
      );
      return {
        harness: r.harness,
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
  private runnerHeld(r: Run) {
    return !!this.db.one(
      `SELECT 1 FROM acp_runs r LEFT JOIN acp_runners q ON r.reviewer=q.reviewer
   WHERE r.id=? AND (r.project IS NULL OR (q.active=r.id AND q.stopping=0 AND q.expires>? AND q.harness=r.harness AND q.project=r.project AND q.build=r.build))`,
      r.id,
      this.db.now(),
    );
  }
  private held(job: Pick<Job, "attemptId" | "lease" | "runId">) {
    const r = this.read(job.runId);
    if (
      r.lease !== job.lease ||
      r.attempt !== job.attemptId ||
      this.expired(r) ||
      !this.runnerHeld(r) ||
      (adapter(r.harness).policy.unit === "turns" &&
        turnStatus(this.db, r.id, r.harness)?.state !== "active")
    )
      throw Error("Lost local Worker lease. Access denied.");
    return r;
  }
  renew(job: Job) {
    // Never extend an installed job past its runner's lease.
    return this.db.transaction(() => {
      const now = this.db.now();
      if (adapter(job.harness).policy.unit === "turns") {
        const r = this.read(job.runId);
        if (r.lease !== job.lease || this.expired(r) || !this.runnerHeld(r))
          return false;
        const state = turnStatus(this.db, job.runId, job.harness)?.state;
        if (state !== "active") {
          this.deny(r.reviewer, r.id, state ?? "missing");
          return false;
        }
      }
      if (this.scope && !this.pulseRunner(this.read(job.runId).reviewer))
        return false;
      return Boolean(
        this.db.run(
          "UPDATE acp_runs SET expires=? WHERE id=? AND lease=? AND expires>? AND state<>'stopping'",
          now + leaseMs,
          job.runId,
          job.lease,
          now,
        ).changes,
      );
    });
  }
  // Invoked by Store inside the same transaction as the claim or report.
  identity(job: Pick<Job, "attemptId" | "lease" | "runId">, claim = false) {
    return (attempt: number) => {
      const r = this.held(job);
      if (
        attempt !== r.attempt ||
        (!claim && !this.liveTurn(r.id)) ||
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
      adapter(r.harness).validate(r.model, effort);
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
                `Coordinator tools are bound to attempt ${r.attempt}. Omit the optional attemptId argument.`,
                adapter(r.harness).instructions(scope(r)?.paths),
              ].join("\n"),
      };
    });
  }
  private liveTurn(id: string) {
    return this.db.one(
      "SELECT 1 FROM acp_turns WHERE run=? AND started IS NOT NULL AND reason IS NULL",
      id,
    );
  }
  // Disconnect and option drift can leave the MCP subprocess alive during
  // teardown. Close delivery authority before waiting for child exit.
  endDelivery(job: Job, reason: string) {
    this.db.run(
      `UPDATE acp_turns SET reason=? WHERE run=? AND started IS NOT NULL AND reason IS NULL
      AND EXISTS(SELECT 1 FROM acp_runs WHERE id=? AND lease=? AND expires>?)`,
      reason,
      job.runId,
      job.runId,
      job.lease,
      this.db.now(),
    );
  }
  canSend(job: Job) {
    if (!this.liveTurn(job.runId)) return false;
    if (adapter(job.harness).policy.unit === "turns") {
      const r = this.read(job.runId);
      if (
        !r.current ||
        r.outcome ||
        !this.runnerHeld(r) ||
        turnStatus(this.db, r.id, r.harness)?.state !== "active"
      )
        return false;
    }
    return Boolean(
      this.db.one(
        "SELECT 1 FROM acp_runs WHERE id=? AND lease=? AND expires>? AND state='busy' AND reviewer IN (SELECT reviewer FROM acp_reviewers)",
        job.runId,
        job.lease,
        this.db.now(),
      ),
    );
  }
  // Commit the full allowance before handing bytes to the transport. The
  // returned callback records a clean response, never a refund or a retry.
  reserve(job: Job, turn: string, charge: Charge) {
    const reservation = this.db.transaction(() => {
      const r = this.held(job);
      if (
        adapter(r.harness).policy.unit !== "requests" ||
        r.harness !== job.harness ||
        !this.canSend(job) ||
        !r.current ||
        r.model !== job.model ||
        !this.db.one(
          "SELECT 1 FROM acp_turns WHERE run=? AND request=? AND started IS NOT NULL AND reason IS NULL",
          r.id,
          turn,
        )
      )
        throw Error("Inactive provider turn.");
      if (this.scope) {
        const runner = this.runner(r.reviewer);
        if (
          !runner ||
          runner.token !== this.runnerToken ||
          runner.active !== r.id ||
          runner.stopping ||
          runner.expires <= this.db.now() ||
          runner.project !== this.scope.project ||
          runner.build !== this.scope.build
        )
          throw new OperatorError("RUNNER_MISSING", "Inactive runner.");
      }
      const reason = this.approvals.denial(r, turn, charge);
      if (reason) {
        this.deny(r.reviewer, r.id, reason);
        return;
      }
      return this.db.run(
        "INSERT INTO acp_sends(approval,turn,reserved,input_bytes,output_tokens) VALUES(?,?,?,?,?)",
        r.approval,
        turn,
        this.db.now(),
        charge.inputBytes,
        charge.outputTokens,
      ).lastInsertRowid;
    });
    if (reservation === undefined)
      throw Error("Provider request denied. Check Worker status.");
    return (streamStop?: boolean) => {
      this.db.run(
        "UPDATE acp_sends SET responded=?,stream_stop=? WHERE id=? AND responded IS NULL",
        this.db.now(),
        streamStop === undefined ? null : Number(streamStop),
        reservation,
      );
    };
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
    if (!["pending", "in_progress", "completed", "failed"].includes(activity))
      return;
    this.db.run(
      "UPDATE acp_runs SET activity=?,updated=? WHERE id=? AND lease=? AND expires>? AND state='busy' AND reviewer IN (SELECT reviewer FROM acp_reviewers)",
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
      if (this.scope)
        this.db.run(
          "UPDATE acp_runners SET active=NULL WHERE active=? AND token=?",
          r.id,
          this.runnerToken ?? null,
        );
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
