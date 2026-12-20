import { createHash, randomBytes } from "node:crypto";
import { Database } from "./database.js";
import type { WorkspaceRequest } from "./workspace-preflight.js";
import { Workspaces } from "./workspaces.js";
import {
  checkEffort,
  delivery,
  effortStatus,
  rank,
  type Effort,
  type EffortRange,
  type WorkerSettings,
} from "./reasoning.js";

export type Session = {
  id: string;
  role: "coordinator" | "orchestrator" | "worker";
  supervisor: string | null;
  owner: string;
  label: string;
  last_seen: number;
};
export type Task = {
  effort_min: Effort | null;
  effort_max: Effort | null;
  reviewer: string;
  objective_id: number | null;
  orchestrator: string | null;
  scope: string | null;
  id: number;
  title: string;
  criteria: string;
  state: string;
  owner: string;
  attempt_id: number | null;
  updated_at: number;
};
type Attempt = {
  requested_effort: Effort | null;
  observed_effort: Effort | null;
  observed_model: string | null;
  observed_turn: string | null;
  next_effort: Effort | null;
  id: number;
  task_id: number;
  worker: string;
  started_at: number | null;
  ended_at: number | null;
  outcome: string | null;
  progress: string | null;
  summary: string | null;
  evidence: string | null;
  inspected_event_id: number | null;
  side_effects: "none" | "reconciled" | "uncertain" | null;
  recovery_message_id: number | null;
};
type Recovery = {
  attemptId: number;
  observedEventId: number;
  workerStopped: boolean;
  inspection: string;
  partialWork: string;
  sideEffects: NonNullable<Attempt["side_effects"]>;
};

const recoveryLimit = 2;
const staleAfterMs = 15 * 60 * 1000;
// Remote callers resolve their identity under the same write lock as the action.
type WorkerIdentity = string | ((attemptId: number) => string);
function signal(
  task: Task,
  latest: History | undefined,
  now: number,
): "stale" | "stopped" | "interrupted" | "recovery_hold" | null {
  if (task.state === "blocked" && task.attempt_id === null)
    return "recovery_hold";
  if (task.orchestrator || !["assigned", "running"].includes(task.state))
    return null;
  if (latest?.kind === "stopped" || latest?.kind === "interrupted")
    return latest.kind;
  return now - task.updated_at >= staleAfterMs ? "stale" : null;
}
type Prerequisite = Pick<Task, "id" | "title" | "state">;
type Message = {
  id: number;
  recipient: string;
  sender: string;
  attempt_id: number | null;
  kind: string;
  body: string;
  created_at: number;
  acknowledged_at: number | null;
  decision: string | null;
  note: string | null;
};
type Delivery = {
  message_id: number;
  state: string;
  tries: number;
  last_error: string | null;
  next_at: number;
};
type History = {
  id: number;
  task_id: number | null;
  attempt_id: number | null;
  kind: string;
  detail: string;
  created_at: number;
};
const publicSession = "id,role,owner,supervisor,label,last_seen";
const hash = (code: string) => createHash("sha256").update(code).digest("hex");
const terminal = (kind: string) => kind === "completed" || kind === "failed";
export function requireValue<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

export class Store extends Database {
  readonly workspaces: Workspaces;
  constructor(
    path?: string,
    now = Date.now,
    workspaceRoot = process.env.COORDINATOR_WORKSPACE_ROOT,
    mode: "migrate" | "existing" = "migrate",
  ) {
    super(path, now, mode);
    this.workspaces = new Workspaces(this, workspaceRoot);
  }
  cloudAttempt(id: number) {
    return Boolean(
      this.one(
        "SELECT 1 FROM events WHERE attempt_id=? AND kind='cloud_approved'",
        id,
      ),
    );
  }
  isLocalWorker(id: string) {
    return Boolean(this.one("SELECT 1 FROM acp_runs WHERE worker=?", id));
  }
  session(id: string) {
    return this.one<Session>(
      `SELECT ${publicSession} FROM sessions WHERE id=?`,
      id,
    );
  }
  coordinator(id: string) {
    const actor = this.session(id);
    if (actor?.role !== "coordinator")
      throw new Error("Coordinator role required.");
    return actor;
  }
  reviewer(id: string) {
    const actor = this.session(id);
    if (!actor || actor.role === "worker")
      throw new Error("Coordinator role or Orchestrator role required.");
    return actor;
  }
  private activeObjective(actor: Session) {
    if (actor.role === "coordinator") return null;
    return requireValue(
      this.one<Task>(
        "SELECT * FROM tasks WHERE owner=? AND orchestrator=? AND state IN ('running','blocked')",
        actor.owner,
        actor.id,
      ),
      "Claim an open objective first.",
    );
  }
  private task(owner: string, id: number) {
    return requireValue(
      this.one<Task>("SELECT * FROM tasks WHERE owner=? AND id=?", owner, id),
      "Task not found.",
    );
  }

  // Only a hash is kept in SQLite. Each new code invalidates the previous code.
  private enroll(
    id: string,
    owner: string,
    label: string,
    role: Session["role"],
    supervisor: string | null,
  ) {
    if (this.isLocalWorker(id))
      throw Error("Local Worker identity is reserved.");
    const old = this.session(id);
    if (
      old &&
      (old.role !== role ||
        old.owner !== owner ||
        old.supervisor !== supervisor)
    )
      throw new Error(
        "This thread already belongs to another role or board team.",
      );
    const code = randomBytes(24).toString("base64url");
    this.run(
      `INSERT INTO sessions(id,owner,role,label,last_seen,pairing_hash,supervisor) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET label=excluded.label,pairing_hash=excluded.pairing_hash`,
      id,
      owner,
      role,
      label,
      this.now(),
      hash(code),
      supervisor,
    );
    return { threadId: id, pairingCode: code };
  }
  issuePairingCode(id: string, label: string) {
    return this.transaction(() => {
      const existing = this.session(id);
      return this.enroll(
        id,
        existing?.owner ?? id,
        existing?.label ?? label,
        existing?.role ?? "coordinator",
        existing?.supervisor ?? null,
      );
    });
  }
  register(
    id: string | undefined,
    code: string | undefined,
    label: string,
    workerOnly = false,
  ) {
    return this.transaction(() => {
      if (code) {
        const match = this.one<{ id: string }>(
          "SELECT id FROM sessions WHERE pairing_hash=?",
          hash(code),
        );
        if (!match || (id && match.id !== id))
          throw new Error("Invalid, consumed or mismatched pairing code.");
        id = match.id;
      }
      if (!id)
        throw new Error(
          "No verified desktop identity. Supply a one-time pairing code from the local operator.",
        );
      if (workerOnly && this.session(id)?.role !== "worker")
        throw Error("Expected an assigned Desktop Worker identity.");
      if (this.isLocalWorker(id))
        throw Error("Local Worker identity is reserved.");
      if (!this.session(id)) this.enroll(id, id, label, "coordinator", null);
      this.run(
        "UPDATE sessions SET pairing_hash=NULL,last_seen=? WHERE id=?",
        this.now(),
        id,
      );
      return requireValue(this.session(id), "Registration failed.");
    });
  }

  create(
    actorId: string,
    title: string,
    criteria: string,
    prerequisiteIds: number[] = [],
  ) {
    return this.transaction(() => {
      const actor = this.reviewer(actorId);
      const objective = this.activeObjective(actor);
      const taskId = Number(
        this.run(
          "INSERT INTO tasks(owner,reviewer,objective_id,title,criteria,state,updated_at) VALUES(?,?,?,?,?,'queued',?)",
          actor.owner,
          actor.id,
          objective?.id ?? null,
          title,
          criteria,
          this.now(),
        ).lastInsertRowid,
      );
      this.event(actor.owner, taskId, null, "created", title);
      if (prerequisiteIds.length)
        this.replaceDependencies(actor.owner, taskId, prerequisiteIds);
      return { taskId };
    });
  }

  setDependencies(actorId: string, taskId: number, prerequisiteIds: number[]) {
    return this.transaction(() => {
      const task = this.managedTask(actorId, taskId);
      if (task.state !== "queued" || task.orchestrator)
        throw Error("Only queued worker tasks can change prerequisites.");
      return this.replaceDependencies(task.owner, taskId, prerequisiteIds);
    });
  }

  private replaceDependencies(owner: string, taskId: number, ids: number[]) {
    const prerequisiteIds = [...new Set(ids)].sort((a, b) => a - b);
    const previous = this.all<{ prerequisite_id: number }>(
      "SELECT prerequisite_id FROM task_dependencies WHERE task_id=? ORDER BY prerequisite_id",
      taskId,
    );
    if (
      previous.length !== prerequisiteIds.length ||
      previous.some((row, i) => row.prerequisite_id !== prerequisiteIds[i])
    ) {
      this.run("DELETE FROM task_dependencies WHERE task_id=?", taskId);
      // A rejected edge rolls back the entire replacement, including the delete.
      for (const id of prerequisiteIds)
        this.run(
          "INSERT INTO task_dependencies(task_id,prerequisite_id) VALUES(?,?)",
          taskId,
          id,
        );
      this.run("UPDATE tasks SET updated_at=? WHERE id=?", this.now(), taskId);
      this.event(
        owner,
        taskId,
        null,
        "prerequisites",
        prerequisiteIds.map((id) => `#${id}`).join(", ") || "Cleared",
      );
    }
    return { taskId, prerequisiteIds };
  }

  delegate(
    owner: string,
    title: string,
    scope: string,
    criteria: string,
    orchestratorId: string,
    label: string,
    workerEffortRange?: EffortRange,
  ) {
    return this.transaction(() => {
      this.coordinator(owner);
      if (
        workerEffortRange &&
        rank(workerEffortRange.min) > rank(workerEffortRange.max)
      )
        throw Error("Invalid Worker effort range.");
      if (this.session(orchestratorId))
        throw Error("Use a fresh Orchestrator thread for this objective.");
      const identity = this.enroll(
        orchestratorId,
        owner,
        label,
        "orchestrator",
        owner,
      );
      const taskId = Number(
        this.run(
          "INSERT INTO tasks(owner,reviewer,orchestrator,scope,title,criteria,state,updated_at,effort_min,effort_max) VALUES(?,?,?,?,?,?,'queued',?,?,?)",
          owner,
          owner,
          orchestratorId,
          scope,
          title,
          criteria,
          this.now(),
          workerEffortRange?.min ?? null,
          workerEffortRange?.max ?? null,
        ).lastInsertRowid,
      );
      this.event(owner, taskId, null, "delegated", title);
      return this.startAttempt(owner, taskId, identity, label);
    });
  }

  private managedTask(actorId: string, taskId: number) {
    const actor = this.reviewer(actorId);
    const task = this.task(actor.owner, taskId);
    if (
      task.reviewer !== actor.id ||
      task.objective_id !== (this.activeObjective(actor)?.id ?? null)
    )
      throw Error("Task outside your review scope.");
    return task;
  }

  private range(task: Task) {
    const policy =
      task.objective_id === null
        ? task
        : this.task(task.owner, task.objective_id);
    return policy.effort_min && policy.effort_max
      ? { min: policy.effort_min, max: policy.effort_max }
      : undefined;
  }

  assign(
    actorId: string,
    taskId: number,
    workerId: string,
    label: string,
    effort?: Effort,
    workspace?: WorkspaceRequest,
  ) {
    const assign = () =>
      this.assignInTransaction(actorId, taskId, workerId, label, effort);
    if (!workspace) return this.transaction(assign);
    const task = this.managedTask(actorId, taskId);
    if (task.orchestrator || task.state !== "queued")
      throw Error("Choose a queued Worker task for managed assignment.");
    return this.workspaces.allocate(actorId, workspace, assign);
  }

  // ACP reserves the assignment and its delivery request under the same lock.
  assignInTransaction(
    actorId: string,
    taskId: number,
    workerId: string,
    label: string,
    effort?: Effort,
  ) {
    if (!this.db.isTransaction)
      throw Error("Assignment requires a transaction.");
    const task = this.managedTask(actorId, taskId);
    if (workerId === actorId || task.state !== "queued")
      throw new Error("Assign a queued task to a different thread.");
    if (task.orchestrator && task.orchestrator !== workerId)
      throw Error("Reassign this objective to its original Orchestrator.");
    if (task.orchestrator && effort !== undefined)
      throw Error("Reasoning selection applies only to Workers.");
    const prior = this.one<Attempt>(
      "SELECT * FROM attempts WHERE task_id=? ORDER BY id DESC LIMIT 1",
      taskId,
    );
    const expected = prior?.next_effort ?? prior?.requested_effort;
    if (prior && effort !== undefined && effort !== expected)
      throw Error("Use the effort selected by the previous review.");
    const selected = effort ?? expected ?? undefined;
    if (!task.orchestrator) checkEffort(selected, this.range(task));
    const waiting = this.all<Prerequisite>(
      `SELECT p.id,p.title,p.state FROM task_dependencies d JOIN tasks p ON p.id=d.prerequisite_id
         WHERE d.task_id=? AND p.state<>'done' ORDER BY p.id`,
      taskId,
    );
    if (waiting.length)
      throw Error(
        "Waiting for acceptance of " +
          waiting.map((p) => `#${p.id} ${p.title} (${p.state})`).join(", "),
      );
    if (
      this.one(
        "SELECT id FROM attempts WHERE worker=? AND ended_at IS NULL",
        workerId,
      )
    )
      throw new Error("Worker already has an open assignment.");
    const worker = this.enroll(
      workerId,
      task.owner,
      label,
      task.orchestrator ? "orchestrator" : "worker",
      actorId,
    );
    return this.startAttempt(task.owner, taskId, worker, label, selected);
  }

  private startAttempt(
    owner: string,
    taskId: number,
    worker: { threadId: string; pairingCode: string },
    label: string,
    effort?: Effort,
  ) {
    const attemptId = Number(
      this.run(
        "INSERT INTO attempts(task_id,worker,requested_effort) VALUES(?,?,?)",
        taskId,
        worker.threadId,
        effort ?? null,
      ).lastInsertRowid,
    );
    this.run(
      "UPDATE tasks SET state='assigned',attempt_id=?,updated_at=? WHERE id=?",
      attemptId,
      this.now(),
      taskId,
    );
    this.event(
      owner,
      taskId,
      attemptId,
      "assigned",
      effort ? `${label} · requested ${effort}` : label,
    );
    return {
      taskId,
      attemptId,
      ...worker,
      ...(effort
        ? { effort, delivery: delivery(worker.threadId, effort) }
        : {}),
    };
  }

  recordWorkerSettings(actor: string, id: number, input: WorkerSettings) {
    return this.transaction(() => {
      this.reviewer(actor);
      const { task, attempt } = this.work(input.workerId, id, true);
      if (task.reviewer !== actor || task.orchestrator)
        throw Error("Only the assigned Worker reviewer may record settings.");
      if (!input.model.trim() || !input.turnId.trim())
        throw Error("Model and turn required.");
      if (input.effort !== null) rank(input.effort);
      if (attempt.observed_turn) {
        if (
          attempt.observed_turn !== input.turnId ||
          attempt.observed_model !== input.model ||
          attempt.observed_effort !== input.effort
        )
          throw Error("Conflicting Worker settings for this attempt.");
      } else {
        if (
          !["assigned", "running", "blocked", "review", "failed"].includes(
            task.state,
          ) ||
          this.one(
            "SELECT 1 FROM messages WHERE attempt_id=? AND kind IN ('completed','failed') AND acknowledged_at IS NOT NULL",
            id,
          )
        )
          throw Error("Attempt is closed.");
        this.run(
          "UPDATE attempts SET observed_turn=?,observed_model=?,observed_effort=? WHERE id=?",
          input.turnId,
          input.model,
          input.effort,
          id,
        );
      }
      return {
        attemptId: id,
        requestedEffort: attempt.requested_effort,
        ...input,
        status: effortStatus({ ...attempt, observed_effort: input.effort }),
      };
    });
  }

  private work(
    identity: WorkerIdentity,
    attemptId: number,
    recordingSettings = false,
  ) {
    if (
      typeof identity === "string" &&
      !recordingSettings &&
      this.cloudAttempt(attemptId)
    )
      throw Error("Use the scoped cloud connection.");
    const worker =
      typeof identity === "string" ? identity : identity(attemptId);
    if (typeof identity === "string" && this.isLocalWorker(worker))
      throw Error("Use the scoped ACP connection.");
    const attempt = requireValue(
      this.one<Attempt>(
        "SELECT * FROM attempts WHERE id=? AND worker=?",
        attemptId,
        worker,
      ),
      "Assignment not found for this worker.",
    );
    const session = requireValue(this.session(worker), "Unknown session.");
    const task = this.task(session.owner, attempt.task_id);
    if (task.attempt_id !== attemptId) throw new Error("Superseded attempt.");
    return { task, attempt, session };
  }

  private lastActivity(id: number) {
    return this.one<History>(
      "SELECT * FROM events WHERE attempt_id=? AND task_id IS NOT NULL ORDER BY id DESC LIMIT 1",
      id,
    );
  }

  inspectAttempt(actor: string, id: number) {
    return this.transaction(() => {
      const attempt = requireValue(
        this.one<Attempt>("SELECT * FROM attempts WHERE id=?", id),
        "Attempt not found.",
      );
      const task = this.task(
        requireValue(this.session(actor), "Unknown session.").owner,
        attempt.task_id,
      );
      if (
        actor !== attempt.worker &&
        actor !== task.reviewer &&
        actor !== task.owner
      )
        throw Error("Attempt outside your scope.");
      const latest = this.lastActivity(id);
      const current = task.attempt_id === id;
      const receipt = this.one<{
        messageId: number;
        kind: string;
        acknowledged_at: number | null;
        decision: string | null;
      }>(
        "SELECT id AS messageId,kind,acknowledged_at,decision FROM messages WHERE attempt_id=? AND kind IN ('completed','failed')",
        id,
      );
      return {
        attempt,
        ...(attempt.next_effort && receipt && actor !== attempt.worker
          ? {
              retryReason: this.one<{ note: string }>(
                "SELECT note FROM messages WHERE id=?",
                receipt.messageId,
              )?.note,
            }
          : {}),
        reasoningStatus: task.orchestrator ? null : effortStatus(attempt),
        ...(actor === task.reviewer
          ? this.one<{ runId: string }>(
              "SELECT id AS runId FROM acp_runs WHERE attempt=?",
              id,
            )
          : {}),
        ...(current &&
        actor === task.reviewer &&
        !task.orchestrator &&
        !attempt.ended_at &&
        !this.isLocalWorker(attempt.worker) &&
        attempt.requested_effort
          ? { delivery: delivery(attempt.worker, attempt.requested_effort) }
          : {}),
        workerEffortRange: this.range(task),
        current,
        taskState: current ? task.state : null,
        observedEventId: latest?.id,
        lastActivityAt: latest?.created_at,
        lastActivity: latest?.kind,
        signal: current ? signal(task, latest, this.now()) : null,
        receipt: receipt ?? null,
      };
    }, true);
  }

  private requireStoppedRun(id: number) {
    if (
      this.one(
        "SELECT 1 FROM acp_runs WHERE attempt=? AND (state='queued' OR expires>?)",
        id,
        this.now(),
      )
    )
      throw Error("Stop the local Worker and verify its exit first.");
  }

  recoverAttempt(actor: string, input: Recovery) {
    return this.transaction(() => {
      const {
        attemptId,
        observedEventId,
        inspection,
        partialWork,
        workerStopped,
        sideEffects,
      } = input;
      if (
        workerStopped !== true ||
        !inspection.trim() ||
        !partialWork.trim() ||
        !["none", "reconciled", "uncertain"].includes(sideEffects)
      )
        throw Error(
          "Confirm the worker has stopped and document inspection, partial work and side effects.",
        );
      const attempt = requireValue(
        this.one<Attempt>("SELECT * FROM attempts WHERE id=?", attemptId),
        "Attempt not found.",
      );
      const reviewer = this.reviewer(actor);
      const task = this.task(reviewer.owner, attempt.task_id);
      if (task.reviewer !== actor || task.orchestrator)
        throw Error("Only the assigned reviewer can recover a worker attempt.");
      const result = (messageId: number | null) => ({
        taskId: task.id,
        attemptId,
        disposition: messageId === null ? "requeued" : "escalated",
        messageId,
      });
      // A lost response can be replayed even after another worker claims the task.
      if (attempt.outcome === "abandoned") {
        if (
          attempt.inspected_event_id === observedEventId &&
          attempt.summary === inspection &&
          attempt.evidence === partialWork &&
          attempt.side_effects === sideEffects
        )
          return result(attempt.recovery_message_id);
        throw Error("Conflicting recovery. Inspect the recorded attempt.");
      }
      this.managedTask(actor, task.id);
      if (
        task.attempt_id !== attemptId ||
        attempt.ended_at !== null ||
        !["assigned", "running"].includes(task.state)
      )
        throw Error(
          "Only current assigned or running worker attempts can be recovered. Check reports and blockers.",
        );
      this.requireStoppedRun(attemptId);
      if (this.lastActivity(attemptId)?.id !== observedEventId)
        throw Error("Attempt changed. Inspect again before recovery.");

      const prior = requireValue(
        this.one<{ n: number }>(
          "SELECT count(*) n FROM attempts WHERE task_id=? AND outcome='abandoned'",
          task.id,
        ),
        "Missing recovery count.",
      ).n;
      const reason =
        sideEffects === "uncertain"
          ? "Uncertain side effects"
          : prior >= recoveryLimit
            ? "Recovery limit reached"
            : null;
      const messageId = reason
        ? this.post(
            actor,
            task.owner,
            "recovery",
            `${reason} on task #${task.id}, attempt #${attemptId}. ${inspection}`,
            attemptId,
          ).messageId
        : null;
      this.run(
        `UPDATE attempts SET ended_at=?, outcome='abandoned',summary=?,evidence=?,
        inspected_event_id=?,side_effects=?,recovery_message_id=? WHERE id=?`,
        this.now(),
        inspection,
        partialWork,
        observedEventId,
        sideEffects,
        messageId,
        attemptId,
      );
      this.run(
        "UPDATE sessions SET pairing_hash=NULL WHERE id=?",
        attempt.worker,
      );
      // Retire only the turn notices for this exact assignment.
      for (const notice of this.all<{ id: number }>(
        "SELECT id FROM messages WHERE attempt_id=? AND recipient=? AND kind IN ('stopped','interrupted') AND acknowledged_at IS NULL",
        attemptId,
        actor,
      ))
        this.recordDecision(notice.id, "ack", "Inspected during recovery");
      this.transition(
        task,
        reason ? "blocked" : "queued",
        reason ? "recovery_hold" : "recovered",
        `Attempt #${attemptId} · ${reason ?? "Requeued"} · ${inspection}`,
      );
      this.run("UPDATE tasks SET attempt_id=NULL WHERE id=?", task.id);
      return result(messageId);
    });
  }

  resolveRecovery(
    actor: string,
    messageId: number,
    decision: "requeue" | "cancel",
    note: string,
    safeToRetry = false,
  ) {
    return this.transaction(() => {
      this.coordinator(actor);
      if (decision === "requeue" && safeToRetry !== true)
        throw Error("Reconcile the effects and confirm it is safe to retry.");
      if (!note.trim() || !["requeue", "cancel"].includes(decision))
        throw Error("Record the reconciliation or cancellation decision.");
      const message = requireValue(
        this.one<Message>(
          "SELECT * FROM messages WHERE id=? AND kind='recovery' AND recipient=?",
          messageId,
          actor,
        ),
        "Recovery decision not found.",
      );
      const attempt = requireValue(
        this.one<Attempt>(
          "SELECT * FROM attempts WHERE id=? AND recovery_message_id=?",
          message.attempt_id,
          messageId,
        ),
        "Recovery attempt not found.",
      );
      const task = this.task(actor, attempt.task_id);
      const result = { taskId: task.id, messageId, decision };
      if (message.acknowledged_at !== null) {
        if (message.decision === decision && message.note === note)
          return result;
        throw Error("Recovery already resolved with a different decision.");
      }
      if (task.state !== "blocked" || task.attempt_id !== null)
        throw Error("Recovery hold is no longer current.");
      this.recordDecision(messageId, decision, note);
      this.transition(
        { ...task, attempt_id: attempt.id },
        decision === "cancel" ? "cancelled" : "queued",
        `recovery_${decision}`,
        note,
      );
      return result;
    });
  }

  claim(worker: WorkerIdentity, id: number) {
    return this.transaction(() => {
      const { task, session, attempt } = this.work(worker, id);
      if (task.state !== "assigned")
        throw new Error("Attempt is no longer available to claim.");
      this.run("UPDATE attempts SET started_at=? WHERE id=?", this.now(), id);
      this.run(
        "UPDATE desktop_sends SET state='received',updated_at=? WHERE attempt_id=? AND purpose='assignment'",
        this.now(),
        id,
      );
      this.transition(task, "running", "claimed", session.label);
      return {
        ...this.workspaces.claim(
          id,
          typeof worker === "function" && !this.isLocalWorker(session.id),
        ),
        taskId: task.id,
        attemptId: id,
        title: task.title,
        criteria: task.criteria,
        scope: task.scope,
        objectiveId: task.objective_id,
        reviewer: task.reviewer,
        ...(attempt.requested_effort
          ? { effort: attempt.requested_effort }
          : {}),
        ...(task.orchestrator ? { workerEffortRange: this.range(task) } : {}),
      };
    });
  }

  private transition(task: Task, state: string, kind: string, detail: string) {
    this.run(
      "UPDATE tasks SET state=?,updated_at=? WHERE id=?",
      state,
      this.now(),
      task.id,
    );
    this.event(task.owner, task.id, task.attempt_id, kind, detail);
  }

  private post(
    sender: string,
    recipient: string,
    kind: string,
    body: string,
    attempt: number | null,
  ) {
    const messageId = Number(
      this.run(
        `INSERT INTO messages(sender,recipient,kind,body,attempt_id,created_at)
      VALUES(?,?,?,?,?,?)`,
        sender,
        recipient,
        kind,
        body,
        attempt,
        this.now(),
      ).lastInsertRowid,
    );
    if (this.session(recipient)?.role !== "worker") {
      this.run(
        "INSERT INTO deliveries(message_id,state,next_at) VALUES(?,'pending',?)",
        messageId,
        this.now(),
      );
    }
    return { messageId };
  }

  send(sender: string, recipient: string, body: string) {
    return this.transaction(() => {
      const from = this.session(sender),
        to = this.session(recipient);
      if (
        !from ||
        !to ||
        from.owner !== to.owner ||
        (from.supervisor !== to.id && to.supervisor !== from.id)
      )
        throw new Error(
          "Messages must stay between a session and its direct supervisor.",
        );
      // A reply can wake only the currently blocked Worker on this assignment.
      const blocked =
        to.role === "worker"
          ? this.one<{ id: number }>(
              `SELECT a.id FROM attempts a JOIN tasks t ON t.attempt_id=a.id
        WHERE t.reviewer=? AND a.worker=? AND t.state='blocked' AND a.ended_at IS NULL`,
              sender,
              recipient,
            )
          : undefined;
      const message = this.post(
        sender,
        recipient,
        "message",
        body,
        blocked?.id ?? null,
      );
      this.event(
        from.owner,
        null,
        null,
        "message",
        `${from.label} → ${to.label}`,
      );
      return message;
    });
  }

  progress(
    worker: WorkerIdentity,
    id: number,
    detail: string,
    blocked = false,
  ) {
    return this.transaction(() => {
      const { task, session } = this.work(worker, id);
      if (!["running", "blocked"].includes(task.state))
        throw new Error("Claim an open assignment first.");
      this.run("UPDATE attempts SET progress=? WHERE id=?", detail, id);
      this.transition(
        task,
        blocked ? "blocked" : "running",
        blocked ? "blocked" : "progress",
        detail,
      );
      return blocked
        ? this.post(
            session.id,
            task.reviewer,
            task.orchestrator ? "escalation" : "blocker",
            detail,
            id,
          )
        : { updated: true };
    });
  }

  private checkChildren(task: Task, success: boolean) {
    if (!task.orchestrator) return;
    const children = this.all<Task>(
      "SELECT * FROM tasks WHERE objective_id=?",
      task.id,
    );
    if (
      children.some(
        (t) => !["done", "cancelled", "failed"].includes(t.state),
      ) ||
      this.one(
        `SELECT 1 FROM messages m JOIN attempts a ON a.id=m.attempt_id
        JOIN tasks t ON t.id=a.task_id WHERE t.objective_id=? AND m.acknowledged_at IS NULL
        AND m.kind IN ('completed','failed')`,
        task.id,
      )
    )
      throw Error("Resolve open assignments and review worker reports first.");
    if (
      success &&
      (!children.some((t) => t.state === "done") ||
        children.some((t) => t.state === "failed"))
    )
      throw Error(
        "An integrated success requires accepted work and no failed tasks.",
      );
    if (success) {
      const ids = this.workspaces.managedChildren(task.id);
      if (
        ids.length &&
        !this.all<{ id: number }>(
          "SELECT id FROM integrations WHERE reviewer=? AND inputs=? AND verification IS NOT NULL AND (retired IS NULL OR applied IS NOT NULL)",
          task.orchestrator,
          JSON.stringify(ids),
        ).some((i) => this.workspaces.verified(i.id))
      )
        throw Error(
          "Verify the combined workspace changes before submitting this objective.",
        );
    }
  }

  finish(
    worker: WorkerIdentity,
    id: number,
    outcome: "completed" | "failed",
    summary: string,
    evidence: string,
  ) {
    return this.transaction(() =>
      this.finishInTransaction(worker, id, outcome, summary, evidence),
    );
  }

  // Also used when the scoped Worker submits its patch and report together.
  finishInTransaction(
    worker: WorkerIdentity,
    id: number,
    outcome: "completed" | "failed",
    summary: string,
    evidence: string,
  ) {
    if (!this.db.isTransaction)
      throw Error("Reporting requires a transaction.");
    const { task, attempt, session } = this.work(worker, id);
    if (attempt.ended_at !== null) {
      if (
        attempt.outcome === outcome &&
        attempt.summary === summary &&
        attempt.evidence === evidence
      ) {
        return requireValue(
          this.one<{ messageId: number }>(
            "SELECT id AS messageId FROM messages WHERE attempt_id=? AND kind=?",
            id,
            outcome,
          ),
          "Report receipt not found.",
        );
      }
      throw new Error("Conflicting or cancelled report.");
    }
    if (!["running", "blocked"].includes(task.state))
      throw new Error("Claim the task before reporting.");
    this.checkChildren(task, outcome === "completed");
    this.run(
      "UPDATE attempts SET outcome=?,summary=?,evidence=?,ended_at=? WHERE id=?",
      outcome,
      summary,
      evidence,
      this.now(),
      id,
    );
    this.transition(
      task,
      outcome === "completed" ? "review" : "failed",
      outcome,
      summary,
    );
    return this.post(session.id, task.reviewer, outcome, summary, id);
  }

  cancel(actorId: string, id: number) {
    return this.transaction(() => {
      const task = this.managedTask(actorId, id);
      if (task.state === "blocked" && task.attempt_id === null)
        throw Error("Use resolve_recovery for this decision.");
      if (!["queued", "assigned", "running", "blocked"].includes(task.state))
        throw new Error("Task is not cancellable.");
      if (task.attempt_id) this.requireStoppedRun(task.attempt_id);
      this.checkChildren(task, false);
      if (task.attempt_id)
        this.run(
          "UPDATE attempts SET ended_at=?,outcome='cancelled' WHERE id=? AND ended_at IS NULL",
          this.now(),
          task.attempt_id,
        );
      this.transition(task, "cancelled", "cancelled", task.title);
      return { cancelled: true };
    });
  }

  inbox(actor: string) {
    return this.all<
      Message & {
        task_id: number | null;
        evidence: string | null;
        title: string | null;
      }
    >(
      `
      SELECT m.*,a.task_id,a.evidence,t.title FROM messages m LEFT JOIN attempts a ON m.attempt_id=a.id
      LEFT JOIN tasks t ON a.task_id=t.id WHERE recipient=? AND acknowledged_at IS NULL ORDER BY m.id`,
      actor,
    );
  }

  private recordDecision(id: number, decision: string, note: string) {
    this.run(
      "UPDATE messages SET acknowledged_at=?,decision=?,note=? WHERE id=?",
      this.now(),
      decision,
      note,
      id,
    );
    this.run(
      "UPDATE deliveries SET state='acknowledged',lease=NULL WHERE message_id=?",
      id,
    );
  }

  acknowledge(
    actor: string,
    id: number,
    decision: "accept" | "requeue" | "escalate" | "ack",
    note: string,
    nextEffort?: Effort,
  ) {
    return this.transaction(() => {
      const msg = requireValue(
        this.one<Message>(
          "SELECT * FROM messages WHERE id=? AND recipient=?",
          id,
          actor,
        ),
        "Inbox message not found.",
      );
      if (msg.kind === "recovery")
        throw Error("Use resolve_recovery for this decision.");
      if (
        nextEffort !== undefined &&
        (decision !== "requeue" || !terminal(msg.kind) || !note.trim())
      )
        throw Error(
          "A higher effort requires a reasoned requeue of a Worker report.",
        );
      const previous = terminal(msg.kind)
        ? this.one<Attempt>("SELECT * FROM attempts WHERE id=?", msg.attempt_id)
        : undefined;
      if (msg.acknowledged_at !== null) {
        if (
          msg.decision !== decision ||
          msg.note !== note ||
          (previous?.next_effort ?? undefined) !== nextEffort
        )
          throw new Error("Already acknowledged with a different decision.");
        return {
          messageId: id,
          decision,
          ...(nextEffort ? { nextEffort } : {}),
        };
      }
      const session = requireValue(this.session(actor), "Unknown session.");
      if (terminal(msg.kind)) {
        this.reviewer(actor);
        if (msg.sender === actor) throw Error("Cannot review your own report.");
        if (
          decision === "ack" ||
          (decision === "accept" && msg.kind !== "completed")
        )
          throw new Error(
            "Review the result. Only successful reports can be accepted.",
          );
        const task = requireValue(
          this.one<Task>(
            "SELECT * FROM tasks WHERE attempt_id=? AND reviewer=? AND owner=?",
            msg.attempt_id,
            actor,
            session.owner,
          ),
          "Stale report.",
        );
        const objective = this.activeObjective(session);
        if ((objective?.id ?? null) !== task.objective_id)
          throw Error("Task outside your review scope.");
        if (decision === "requeue" && task.attempt_id)
          this.requireStoppedRun(task.attempt_id);
        if (nextEffort !== undefined) {
          if (task.orchestrator || !previous)
            throw Error("Only Worker reports can raise effort.");
          checkEffort(nextEffort, this.range(task));
          const baseline =
            previous.requested_effort ?? previous.observed_effort;
          if (
            !baseline ||
            rank(nextEffort) <= rank(baseline) ||
            (previous.observed_effort &&
              rank(nextEffort) <= rank(previous.observed_effort))
          )
            throw Error(
              "Choose a higher effort than the previous Worker setting or escalate the unresolved gap.",
            );
          this.run(
            "UPDATE attempts SET next_effort=? WHERE id=?",
            nextEffort,
            previous.id,
          );
        }
        this.transition(
          task,
          decision === "accept"
            ? "done"
            : decision === "requeue"
              ? "queued"
              : "failed",
          decision,
          nextEffort ? `${note} · retry at ${nextEffort}` : note,
        );
        if (decision === "requeue")
          this.run("UPDATE tasks SET attempt_id=NULL WHERE id=?", task.id);
        if (decision === "escalate" && objective) {
          const detail = `Task #${task.id} · ${note}`;
          this.transition(objective, "blocked", "escalated", detail);
          this.run(
            "UPDATE attempts SET progress=? WHERE id=?",
            detail,
            objective.attempt_id,
          );
          this.post(
            actor,
            objective.reviewer,
            "escalation",
            detail,
            objective.attempt_id,
          );
        }
      } else {
        if (decision !== "ack")
          throw new Error("Use ack_message for nonterminal messages.");
        this.event(session.owner, null, msg.attempt_id, "ack", String(id));
      }
      this.recordDecision(id, decision, note);
      if (msg.kind === "message" && msg.attempt_id !== null)
        this.run(
          "UPDATE desktop_sends SET state='received',updated_at=? WHERE message_id=? AND purpose='reply'",
          this.now(),
          id,
        );
      return { messageId: id, decision, ...(nextEffort ? { nextEffort } : {}) };
    });
  }

  retry(owner: string, id: number) {
    return this.transaction(() => {
      this.reviewer(owner);
      const { changes } = this.run(
        `UPDATE deliveries SET state='pending',tries=0,next_at=?,last_error=NULL
        WHERE message_id=? AND state='needs_attention' AND message_id IN (SELECT id FROM messages WHERE recipient=? AND acknowledged_at IS NULL)`,
        this.now(),
        id,
        owner,
      );
      if (!changes) throw new Error("No failed delivery available to retry.");
      this.event(owner, null, null, "retry", String(id));
      return { messageId: id };
    });
  }

  hook(
    worker: string,
    turn: string,
    kind: "Stop" | "UserPromptSubmit" | "Interrupt",
  ) {
    return this.transaction(() => {
      const who = this.session(worker);
      if (!who) return;
      if (who.role !== "worker") {
        // Expire the hint automatically if the app exits without a Stop event.
        this.run(
          "UPDATE sessions SET busy_until=?,last_seen=? WHERE id=?",
          kind === "UserPromptSubmit" ? this.now() + 600_000 : null,
          this.now(),
          worker,
        );
        return;
      }
      if (kind === "UserPromptSubmit") return;
      const source = `${worker}/${turn}`;
      if (this.one("SELECT id FROM events WHERE source=?", source)) return;
      const a = this.one<Attempt>(
        "SELECT * FROM attempts WHERE worker=? AND ended_at IS NULL AND started_at IS NOT NULL",
        worker,
      );
      if (!a || this.task(who.owner, a.task_id).state !== "running") return;
      const notice = kind === "Interrupt" ? "interrupted" : "stopped";
      const detail =
        who.label +
        (notice === "interrupted" ? " was interrupted" : " stopped") +
        " without a terminal report. Check the thread.";
      this.event(who.owner, a.task_id, a.id, notice, detail, source);
      return this.post(
        worker,
        this.task(who.owner, a.task_id).reviewer,
        notice,
        detail,
        a.id,
      );
    });
  }

  board(viewer: string) {
    return this.transaction(() => {
      const { owner } = this.reviewer(viewer);
      const coordinator = this.coordinator(owner);
      const scope = viewer === owner ? null : viewer;
      const orchestrators = this.all<Session>(
        `SELECT ${publicSession} FROM sessions WHERE owner=? AND role='orchestrator' AND (? IS NULL OR id=?) ORDER BY label`,
        owner,
        scope,
        scope,
      );
      const workers = this.all<Session>(
        `SELECT ${publicSession} FROM sessions WHERE owner=? AND role='worker' AND (? IS NULL OR supervisor=?) ORDER BY label`,
        owner,
        scope,
        scope,
      );
      const visible =
        "t.owner=? AND (? IS NULL OR t.reviewer=? OR t.orchestrator=?)";
      const args = [owner, scope, scope, scope];
      const links = this.all<{ task_id: number; prerequisite_id: number }>(
        `SELECT d.* FROM task_dependencies d JOIN tasks t ON t.id=d.task_id
         WHERE ${visible} ORDER BY d.task_id,d.prerequisite_id`,
        ...args,
      );
      const rows = this.all<Task>(
        `SELECT t.* FROM tasks t WHERE ${visible} ORDER BY updated_at DESC,id DESC`,
        ...args,
      );
      const byId = new Map(rows.map((t) => [t.id, t]));
      const dependencies = new Map<number, Prerequisite[]>();
      for (const link of links) {
        const { id, title, state } = requireValue(
          byId.get(link.prerequisite_id),
          "Prerequisite outside the visible board.",
        );
        const list = dependencies.get(link.task_id) ?? [];
        list.push({ id, title, state });
        dependencies.set(link.task_id, list);
      }
      const attempts = this.all<Attempt>(
        `SELECT a.* FROM attempts a JOIN tasks t ON t.id=a.task_id WHERE ${visible} ORDER BY a.id DESC`,
        ...args,
      );
      const workspaces = this.all<{
        attempt_id: number;
        kind: string;
        base: string;
        paths: string;
        retired: number | null;
        digest: string | null;
        final: number | null;
      }>(
        `SELECT w.attempt_id,w.kind,w.base,w.paths,w.retired,s.digest,s.final
        FROM workspaces w JOIN attempts a ON a.id=w.attempt_id JOIN tasks t ON t.id=a.task_id
        LEFT JOIN submissions s ON s.rowid=(SELECT rowid FROM submissions WHERE attempt_id=w.attempt_id ORDER BY final DESC,rowid DESC LIMIT 1)
        WHERE ${visible} ORDER BY w.attempt_id`,
        ...args,
      );
      const integrations = this.all<{
        id: number;
        reviewer: string;
        inputs: string;
        digest: string;
        verified: number;
        applied: number | null;
        retired: number | null;
      }>(
        `SELECT i.id,i.reviewer,i.inputs,i.digest,i.verification IS NOT NULL AS verified,i.applied,i.retired
        FROM integrations i JOIN sessions s ON s.id=i.reviewer
        WHERE s.owner=? AND (? IS NULL OR i.reviewer=?) ORDER BY i.id DESC`,
        owner,
        scope,
        scope,
      );
      const occupied = new Set(
        attempts.filter((a) => a.ended_at === null).map((a) => a.worker),
      );
      const deliveries = this.all<
        Delivery & {
          attempt_id: number | null;
          kind: string;
          recipient: string;
        }
      >(
        `SELECT d.*,m.attempt_id,m.kind,m.recipient FROM deliveries d JOIN messages m ON d.message_id=m.id
        JOIN sessions s ON s.id=m.recipient WHERE s.owner=? AND (? IS NULL OR m.recipient=? OR m.sender=?) ORDER BY m.id DESC`,
        ...args,
      );
      const events = this.all<History>(
        `SELECT e.* FROM events e LEFT JOIN attempts a ON e.attempt_id=a.id
         LEFT JOIN tasks t ON t.id=coalesce(e.task_id,a.task_id)
         WHERE e.owner=? AND (? IS NULL OR t.reviewer=? OR t.orchestrator=?) ORDER BY e.id DESC`,
        ...args,
      );
      const asOf = this.now();
      const latest = new Map<number, History>();
      for (const e of events) {
        if (
          e.task_id !== null &&
          e.attempt_id !== null &&
          !latest.has(e.attempt_id)
        )
          latest.set(e.attempt_id, e);
      }
      const abandoned = new Map<number, number>();
      for (const a of attempts) {
        if (a.outcome === "abandoned")
          abandoned.set(a.task_id, (abandoned.get(a.task_id) ?? 0) + 1);
      }
      const tasks = rows.map((task) => {
        const prerequisites = dependencies.get(task.id) ?? [];
        const ready =
          task.state === "queued" &&
          prerequisites.every((p) => p.state === "done");
        const recoverySignal = signal(
          task,
          task.attempt_id === null ? undefined : latest.get(task.attempt_id),
          asOf,
        );
        const recoveriesRemaining = Math.max(
          0,
          recoveryLimit - (abandoned.get(task.id) ?? 0),
        );
        return {
          ...task,
          prerequisites,
          ready,
          recoverySignal,
          recoveriesRemaining,
        };
      });
      return {
        viewer,
        attentionTaskIds: tasks
          .filter(
            (t) =>
              t.recoverySignal &&
              (t.recoverySignal === "recovery_hold" ? t.owner : t.reviewer) ===
                viewer,
          )
          .map((t) => t.id),
        availableWorkerIds: workers
          .filter(
            (w) =>
              w.supervisor === viewer &&
              !occupied.has(w.id) &&
              !this.isLocalWorker(w.id),
          )
          .map((w) => w.id),
        readyTaskIds: tasks
          .filter((t) => t.ready && t.reviewer === viewer)
          .map((t) => t.id),
        coordinator,
        orchestrators,
        workers,
        workspaces: workspaces.map((w) => ({
          ...w,
          paths: JSON.parse(w.paths) as string[],
        })),
        integrations: integrations.map(({ inputs, ...row }) => ({
          ...row,
          verified: row.verified && Number(this.workspaces.verified(row.id)),
          attemptIds: JSON.parse(inputs) as number[],
        })),
        tasks,
        attempts,
        deliveries,
        events,
        asOf,
      };
    }, true);
  }
}
export type Board = ReturnType<Store["board"]>;
