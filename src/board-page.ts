import { z } from "zod";
import { recoveryLimit, staleAfterMs } from "./task-state.js";
import type { Store, Session, Task, Board } from "./store.js";
import { runtimeInfo } from "./runtime.js";

export const boardQuery = {
  section: z
    .enum([
      "summary",
      "tasks",
      "people",
      "attempts",
      "evidence",
      "events",
      "deliveries",
      "inbox",
      "workspaces",
      "integrations",
      "prerequisites",
    ])
    .optional(),
  filter: z
    .enum([
      "all",
      "open",
      "active",
      "ready",
      "waiting",
      "blocked",
      "review",
      "inspect",
      "attention",
      "closed",
      "failed",
      "objectives",
      "inactive",
      "available",
      "exhausted",
    ])
    .optional(),
  taskId: z.number().int().positive().optional(),
  limit: z.number().int().min(1).max(25).optional(),
  cursor: z.string().min(1).max(1024).optional(),
};
export const boardInput = z.strictObject(boardQuery);
export type BoardQuery = z.infer<typeof boardInput>;
type Attempt = Board["attempts"][number];
type Delivery = Board["deliveries"][number];
type Event = Board["events"][number];
type Dependency = Board["tasks"][number]["prerequisites"][number];
type Person = Session & { inactive: number; available: number };
type InboxItem = {
  id: number;
  sender: string;
  kind: string;
  attempt_id: number | null;
  task_id: number | null;
  created_at: number;
  title: string | null;
  body: string | null;
  evidence: string | null;
};
type Workspace = Board["workspaces"][number];
const verificationReceipt = z.object({
  backend: z.string(),
  profile: z.string(),
  result: z.string(),
  durationMs: z.number(),
  cleanup: z.string(),
});
type Integration = Board["integrations"][number] & {
  backend: string | null;
  profile: string | null;
  result: string | null;
  durationMs: number | null;
  cleanup: string | null;
};
type TaskRow = Task & {
  ready: number;
  recoverySignal: Board["tasks"][number]["recoverySignal"];
  recoveriesRemaining: number;
  worker: string | null;
  workerLabel: string | null;
  reviewerLabel: string;
  objectiveTitle: string | null;
  prerequisiteCount: number;
  attemptCount: number;
  attentionDetail?: string | null;
};
type Key = number | string;
type Counts = Record<
  | "tasks"
  | "done"
  | "open"
  | "closed"
  | "objectives"
  | "failed"
  | "active"
  | "running"
  | "ready"
  | "waiting"
  | "blocked"
  | "review"
  | "inspect"
  | "attention"
  | "people"
  | "workers"
  | "orchestrators"
  | "inactive"
  | "available"
  | "inbox"
  | "exhausted",
  number
>;

const inspect =
  "recoverySignal IS NOT NULL AND (CASE WHEN recoverySignal='recovery_hold' THEN owner ELSE reviewer END)=who";
const taskFilters = {
  all: "1",
  open: "state NOT IN ('done','cancelled','failed')",
  closed: "state IN ('done','cancelled','failed')",
  objectives:
    "orchestrator IS NOT NULL AND state IN ('done','cancelled','failed')",
  active: "state IN ('assigned','running')",
  ready: "ready AND reviewer=who",
  waiting: "state='queued' AND NOT ready",
  blocked: "state='blocked'",
  review: "state='review'",
  failed: "state='failed'",
  inspect,
  // A recovery hold has no current attempt. Only its owner can resolve it.
  attention: `(${inspect}) OR (reviewer=who AND attempt_id IS NOT NULL AND (
    state IN ('blocked','review') OR (state='failed' AND attempt_id IN (
      SELECT m.attempt_id FROM messages m JOIN access ON m.recipient=access.who
      WHERE m.kind='failed' AND m.acknowledged_at IS NULL
    ))
  ))`,
};
const attentionDetail = `CASE
  WHEN p.recoverySignal='recovery_hold' THEN (
    SELECT m.body FROM attempts h JOIN messages m ON m.id=h.recovery_message_id
    WHERE h.task_id=t.id AND m.recipient=p.who AND m.acknowledged_at IS NULL
    ORDER BY h.id DESC LIMIT 1
  )
  WHEN t.state IN ('review','failed') THEN a.summary
  ELSE a.progress
END AS attentionDetail,`;
const personFilters = {
  all: "1",
  available: "available",
  inactive: "inactive",
};
const reminderFilters = {
  all: "1",
  exhausted: "d.state='needs_attention' AND m.recipient=who",
};
const visible =
  "t.owner=boardOwner AND (who=boardOwner OR t.reviewer=who OR t.orchestrator=who)";
const tasks = `, scoped AS (
  SELECT t.id,t.state,t.attempt_id,t.orchestrator,t.reviewer,t.owner,who,
  t.state='queued' AND NOT EXISTS(
    SELECT 1 FROM task_dependencies d JOIN tasks p ON p.id=d.prerequisite_id WHERE d.task_id=t.id AND p.state<>'done'
  ) AS ready,
  CASE WHEN t.state='blocked' AND t.attempt_id IS NULL THEN 'recovery_hold'
    WHEN t.orchestrator IS NULL AND t.state IN ('assigned','running') THEN
    coalesce((SELECT CASE WHEN kind IN ('stopped','interrupted') THEN kind END FROM attempt_activity WHERE attempt_id=t.attempt_id),
       CASE WHEN t.updated_at<=clock-${staleAfterMs} THEN 'stale' END)
  END AS recoverySignal
  FROM tasks t CROSS JOIN access WHERE ${visible}
)`;
const people = `, roster AS (
  SELECT s.id,s.role,s.supervisor,s.label,s.last_seen,s.owner,
    s.role='worker' AND s.supervisor=who AND NOT EXISTS(SELECT 1 FROM acp_runs r WHERE r.worker=s.id) AND
    NOT EXISTS(SELECT 1 FROM attempts a WHERE a.worker=s.id AND a.ended_at IS NULL) AS available,
    s.id NOT IN (
      SELECT worker FROM attempts WHERE ended_at IS NULL
      UNION SELECT recipient FROM messages WHERE acknowledged_at IS NULL
      UNION SELECT sender FROM messages WHERE acknowledged_at IS NULL
      UNION SELECT reviewer FROM tasks WHERE state NOT IN ('done','cancelled','failed') AND reviewer IS NOT NULL
      UNION SELECT orchestrator FROM tasks WHERE state NOT IN ('done','cancelled','failed') AND orchestrator IS NOT NULL
    )
    AS inactive
  FROM sessions s CROSS JOIN access WHERE s.owner=boardOwner AND s.role<>'coordinator'
  AND (who=boardOwner OR s.id=who OR s.supervisor=who)
)`;

function where(filters: Record<string, string>, key: string) {
  if (!Object.hasOwn(filters, key))
    throw Error("Filter does not apply to this section.");
  return filters[key];
}
function aggregate(filters: Record<string, string>) {
  return Object.entries(filters)
    .filter(([k]) => k !== "all")
    .map(([k, test]) => `count(*) FILTER (WHERE ${test}) AS "${k}"`)
    .join(",");
}

// The cursor selects an exclusive boundary. Authorization always comes from the current session.
function boundary(binding: string, cursor: string | undefined, text: boolean) {
  if (!cursor) return null;
  try {
    const [scope, key] = z
      .tuple([z.string(), z.union([z.string(), z.number().int().positive()])])
      .parse(JSON.parse(Buffer.from(cursor, "base64url").toString()));
    if (scope === binding && (typeof key === "string") === text) return key;
  } catch {}
  throw Error("Invalid board cursor. Restart this section.");
}

export function readBoard(
  db: Store,
  viewer: string,
  input: BoardQuery = {},
  observing = false,
) {
  const filters = observing
    ? {
        ...taskFilters,
        attention:
          "state IN ('blocked','review') OR recoverySignal IS NOT NULL",
      }
    : taskFilters;
  const query = boardInput.parse(input);
  const { section = "summary", filter = "all", cursor, taskId } = query;
  const summary = section === "summary";
  const taskList = summary || section === "tasks";
  if (
    taskId !== undefined &&
    ![
      "tasks",
      "attempts",
      "evidence",
      "workspaces",
      "events",
      "prerequisites",
    ].includes(section)
  )
    throw Error("Choose a task-specific section.");
  if (section === "prerequisites" && !taskId) throw Error("Select a task.");
  const condition = where(
    taskList
      ? filters
      : section === "people"
        ? personFilters
        : section === "deliveries"
          ? reminderFilters
          : { all: "1" },
    filter,
  );
  const binding = JSON.stringify([
    observing ? `observe:${viewer}` : viewer,
    section,
    filter,
    taskId ?? null,
  ]);
  const after = boundary(binding, cursor, section === "people");
  return db.transaction(() => {
    const self = db.reviewer(viewer);
    const coordinator = db.coordinator(self.owner);
    const asOf = db.now();
    const access = "WITH access(who,boardOwner,clock) AS (VALUES(?,?,?)) ";
    const prefix = (sql: string) => access + sql;
    const args = [viewer, self.owner, asOf];
    const one = <T>(sql: string) => db.one<T>(prefix(sql), ...args);
    if (
      taskId &&
      !db.one(
        prefix(
          `SELECT 1 FROM tasks t CROSS JOIN access WHERE ${visible} AND t.id=?`,
        ),
        ...args,
        taskId,
      )
    )
      throw Error("Task outside the visible board.");
    // Count every visible decision independently of the requested page.
    const counts = {
      ...one<Counts>(
        `${tasks} SELECT count(*) AS tasks,count(*) FILTER (WHERE state='done') AS done,
        count(*) FILTER (WHERE state='running') AS running,${aggregate(filters)} FROM scoped`,
      ),
      ...one<Counts>(`${people} SELECT count(*) AS people,count(*) FILTER (WHERE role='worker') AS workers,
      count(*) FILTER (WHERE role='orchestrator') AS orchestrators,${aggregate(personFilters)} FROM roster`),
      ...one<Counts>(`SELECT count(*) AS inbox,count(*) FILTER(WHERE d.state='needs_attention') AS exhausted
      FROM messages m JOIN access LEFT JOIN deliveries d ON d.message_id=m.id WHERE m.recipient=who AND m.acknowledged_at IS NULL`),
    } as Counts;
    function load(limit: number) {
      const more: string[] = [];
      let nextCursor: string | null = null;
      function page<T>(
        name: string,
        sql: string,
        order: string,
        key: (row: T) => Key,
        params: Key[] = [],
      ): T[] {
        // Summary continuation advances tasks only. Each other preview has its own section.
        const primary = section === name || (summary && name === "tasks");
        if (!primary && !summary) return [];
        const start = primary ? after : null;
        const rows = db.all<T>(
          prefix(sql) +
            (start === null ? "" : ` AND ${order}<?`) +
            ` ORDER BY ${order} DESC LIMIT ?`,
          ...args,
          ...params,
          ...(start === null ? [] : [start]),
          limit + 1,
        );
        if (rows.length > limit) {
          rows.pop();
          more.push(name);
          if (primary)
            nextCursor = Buffer.from(
              JSON.stringify([binding, key(rows[rows.length - 1])]),
            ).toString("base64url");
        }
        return rows;
      }
      const scoped = taskId ? " AND t.id=?" : "";
      const params = taskId ? [taskId] : [];
      const clip = (column: string, n = 80) =>
        summary ? `substr(${column},1,${n})` : column;
      const taskRows = page<TaskRow>(
        "tasks",
        `${tasks}, picked AS (SELECT * FROM scoped WHERE ${taskList ? condition : "1"})
      SELECT t.id,t.owner,t.reviewer,t.objective_id,t.orchestrator,t.state,t.attempt_id,t.updated_at,t.effort_min,t.effort_max,
      t.title,${clip("t.criteria")} AS criteria,${clip("t.scope")} AS scope,p.ready,p.recoverySignal,
      a.worker,w.label AS workerLabel,r.label AS reviewerLabel,o.title AS objectiveTitle,
      ${!observing && section === "tasks" && filter === "attention" ? attentionDetail : ""}
      (SELECT count(*) FROM task_dependencies WHERE task_id=t.id) AS prerequisiteCount,
      (SELECT count(*) FROM attempts WHERE task_id=t.id) AS attemptCount,
      max(0,${recoveryLimit}-(SELECT count(*) FROM attempts WHERE task_id=t.id AND outcome='abandoned')) AS recoveriesRemaining
      FROM picked p JOIN tasks t ON t.id=p.id JOIN sessions r ON r.id=t.reviewer
      LEFT JOIN attempts a ON a.id=t.attempt_id LEFT JOIN sessions w ON w.id=a.worker
      LEFT JOIN tasks o ON o.id=t.objective_id WHERE 1${scoped}`,
        "t.id",
        (t) => t.id,
        params,
      );
      const taskPage = taskRows.map((t) => ({
        ...t,
        ready: Boolean(t.ready),
        prerequisites: db.all<Dependency>(
          `SELECT p.id,p.title,p.state FROM task_dependencies d JOIN tasks p ON p.id=d.prerequisite_id WHERE d.task_id=? ORDER BY p.id LIMIT 4`,
          t.id,
        ),
      }));
      const roster = page<Person>(
        "people",
        `${people} SELECT * FROM roster WHERE ${section === "people" ? condition : "1"}`,
        "id",
        (s) => s.id,
      );
      const attempts = page<Attempt>(
        section === "evidence" ? "evidence" : "attempts",
        `SELECT a.id,a.task_id,a.worker,a.started_at,a.ended_at,a.outcome,a.recovery_message_id,a.side_effects,
      a.inspected_event_id,a.requested_effort,a.observed_effort,a.next_effort,${clip("a.observed_model")} AS observed_model,${clip("a.observed_turn")} AS observed_turn,
      ${clip("a.progress")} AS progress,${clip("a.summary")} AS summary,${clip("a.evidence")} AS evidence
      FROM attempts a JOIN tasks t ON t.id=a.task_id CROSS JOIN access WHERE ${visible}${scoped}`,
        "a.id",
        (a) => a.id,
        params,
      );
      const deliveries = page<Delivery>(
        "deliveries",
        `SELECT d.message_id,d.state,d.tries,d.next_at,d.lease,${clip("d.last_error")} AS last_error,
       m.attempt_id,m.kind,m.recipient FROM deliveries d JOIN messages m ON m.id=d.message_id JOIN sessions s ON s.id=m.recipient CROSS JOIN access
       WHERE s.owner=boardOwner AND (who=boardOwner OR m.recipient=who OR m.sender=who) AND ${section === "deliveries" ? condition : "1"}`,
        "d.message_id",
        (d) => d.message_id,
      );
      const events = page<Event>(
        "events",
        `SELECT e.id,e.task_id,e.attempt_id,e.created_at,e.kind,${clip("e.detail")} AS detail
      FROM events e LEFT JOIN attempts a ON e.attempt_id=a.id LEFT JOIN tasks t ON t.id=coalesce(e.task_id,a.task_id)
      CROSS JOIN access WHERE e.owner=boardOwner AND (who=boardOwner OR t.reviewer=who OR t.orchestrator=who)${scoped}`,
        "e.id",
        (e) => e.id,
        params,
      );
      const inbox = page<InboxItem>(
        "inbox",
        `SELECT m.id,m.kind,m.sender,m.created_at,m.attempt_id,a.task_id,t.title,
      ${summary ? "NULL" : "m.body"} AS body,${summary ? "NULL" : "a.evidence"} AS evidence
      FROM messages m JOIN access LEFT JOIN attempts a ON a.id=m.attempt_id LEFT JOIN tasks t ON t.id=a.task_id
      WHERE m.recipient=who AND m.acknowledged_at IS NULL`,
        "m.id",
        (m) => m.id,
      );
      const prerequisites =
        section === "prerequisites"
          ? page<Dependency>(
              "prerequisites",
              `SELECT t.id,t.title,t.state FROM task_dependencies d JOIN tasks t ON t.id=d.prerequisite_id CROSS JOIN access
      WHERE ${visible} AND d.task_id=?`,
              "t.id",
              (t) => t.id,
              params,
            )
          : [];
      const workspaces =
        section === "workspaces"
          ? page<Omit<Workspace, "paths"> & { paths: string }>(
              "workspaces",
              `SELECT w.attempt_id,w.kind,w.base,w.paths,w.retired,s.digest,s.final
      FROM workspaces w JOIN attempts a ON a.id=w.attempt_id JOIN tasks t ON t.id=a.task_id CROSS JOIN access
      LEFT JOIN submissions s ON s.rowid=(SELECT rowid FROM submissions WHERE attempt_id=w.attempt_id ORDER BY final DESC,rowid DESC LIMIT 1)
      WHERE ${visible}${scoped}`,
              "w.attempt_id",
              (w) => w.attempt_id,
              params,
            ).map((w) => ({ ...w, paths: JSON.parse(w.paths) as string[] }))
          : [];
      const integrations =
        section === "integrations"
          ? page<
              Omit<Integration, "attemptIds" | "verified"> & {
                inputs: string;
                verification: string | null;
              }
            >(
              "integrations",
              `SELECT i.id,i.reviewer,i.inputs,i.digest,i.verification,i.applied,i.retired
       FROM integrations i JOIN sessions s ON s.id=i.reviewer CROSS JOIN access WHERE s.owner=boardOwner AND (who=boardOwner OR i.reviewer=who)`,
              "i.id",
              (i) => i.id,
            ).map(({ inputs, verification, ...i }): Integration => {
              const verified = !!verification && db.workspaces.verified(i.id);
              const receipt = verified
                ? verificationReceipt.parse(JSON.parse(verification))
                : null;
              return {
                ...i,
                attemptIds: JSON.parse(inputs) as number[],
                verified: Number(verified),
                backend: receipt?.backend ?? null,
                profile: receipt?.profile ?? null,
                result: receipt?.result ?? null,
                durationMs: receipt?.durationMs ?? null,
                cleanup: receipt?.cleanup ?? null,
              };
            })
          : [];
      const ids = (test: string) =>
        db
          .all<{ id: number }>(
            prefix(
              `${tasks} SELECT id FROM scoped WHERE ${test} ORDER BY id DESC LIMIT ?`,
            ),
            ...args,
            limit,
          )
          .map((t) => t.id);
      const availableWorkerIds = db
        .all<{ id: string }>(
          prefix(
            `${people} SELECT id FROM roster WHERE available ORDER BY id DESC LIMIT ?`,
          ),
          ...args,
          limit,
        )
        .map((p) => p.id);
      if (summary) {
        for (const key of ["ready", "inspect", "available"] as const)
          if (counts[key] > limit) more.push(key);
      }
      return {
        viewer,
        self,
        coordinator,
        asOf,
        runtime: runtimeInfo(),
        counts,
        page: {
          section,
          filter,
          taskId,
          cursor,
          limit,
          nextCursor,
          more,
          preview: summary,
        },
        attentionTaskIds: ids(taskFilters.inspect),
        readyTaskIds: ids(taskFilters.ready),
        availableWorkerIds,
        tasks: taskPage,
        workers: roster.filter((s) => s.role === "worker"),
        orchestrators: roster.filter((s) => s.role === "orchestrator"),
        attempts,
        deliveries,
        inbox,
        prerequisites,
        workspaces,
        integrations,
        events,
      };
    }
    let size = query.limit ?? 8;
    let result = load(size);
    while (
      summary &&
      size > 1 &&
      Buffer.byteLength(JSON.stringify(result)) > 32000
    ) {
      size = Math.floor(size / 2);
      result = load(size);
    }
    return result;
  }, true);
}
export type BoardPage = ReturnType<typeof readBoard>;
