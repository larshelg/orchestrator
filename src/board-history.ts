import type {
  Store,
  Task,
  Session,
  Prerequisite,
  Attempt,
  History,
  Delivery,
} from "./store.js";
import { signal, recoveryLimit, type Activity } from "./task-state.js";
export const publicSession = "id,role,owner,supervisor,label,last_seen";

// Explicit legacy export. Routine and panel reads use board-page.
export function fullBoard(db: Store, viewer: string) {
  return db.transaction(() => {
    const { owner } = db.reviewer(viewer);
    const coordinator = db.coordinator(owner);
    const scope = viewer === owner ? null : viewer;
    const orchestrators = db.all<Session>(
      `SELECT ${publicSession} FROM sessions WHERE owner=? AND role='orchestrator' AND (? IS NULL OR id=?) ORDER BY label`,
      owner,
      scope,
      scope,
    );
    const workers = db.all<Session>(
      `SELECT ${publicSession} FROM sessions WHERE owner=? AND role='worker' AND (? IS NULL OR supervisor=?) ORDER BY label`,
      owner,
      scope,
      scope,
    );
    const visible =
      "t.owner=? AND (? IS NULL OR t.reviewer=? OR t.orchestrator=?)";
    const args = [owner, scope, scope, scope];
    const links = db.all<{ task_id: number; prerequisite_id: number }>(
      `SELECT d.* FROM task_dependencies d JOIN tasks t ON t.id=d.task_id
         WHERE ${visible} ORDER BY d.task_id,d.prerequisite_id`,
      ...args,
    );
    const rows = db.all<Task>(
      `SELECT t.* FROM tasks t WHERE ${visible} ORDER BY updated_at DESC,id DESC`,
      ...args,
    );
    const byId = new Map(rows.map((t) => [t.id, t]));
    const dependencies = new Map<number, Prerequisite[]>();
    for (const link of links) {
      const prerequisite = byId.get(link.prerequisite_id);
      if (!prerequisite) throw Error("Prerequisite outside the visible board.");
      const { id, title, state } = prerequisite;
      const list = dependencies.get(link.task_id) ?? [];
      list.push({ id, title, state });
      dependencies.set(link.task_id, list);
    }
    const attempts = db.all<Attempt>(
      `SELECT a.* FROM attempts a JOIN tasks t ON t.id=a.task_id WHERE ${visible} ORDER BY a.id DESC`,
      ...args,
    );
    const workspaces = db.all<{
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
    const integrations = db.all<{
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
    const deliveries = db.all<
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
    const events = db.all<History>(
      `SELECT e.* FROM events e LEFT JOIN attempts a ON e.attempt_id=a.id
         LEFT JOIN tasks t ON t.id=coalesce(e.task_id,a.task_id)
         WHERE e.owner=? AND (? IS NULL OR t.reviewer=? OR t.orchestrator=?) ORDER BY e.id DESC`,
      ...args,
    );
    const asOf = db.now();
    const latest = new Map(
      db
        .all<Activity & { attempt_id: number }>(
          `SELECT v.* FROM attempt_activity v JOIN attempts a ON a.id=v.attempt_id JOIN tasks t ON t.id=a.task_id WHERE ${visible}`,
          ...args,
        )
        .map((row) => [row.attempt_id, row]),
    );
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
            !db.isLocalWorker(w.id),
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
        verified: row.verified && Number(db.workspaces.verified(row.id)),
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
