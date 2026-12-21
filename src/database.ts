import { OperatorError } from "./failures.js";
import { hasBoardSchema } from "./board-schema.js";
import { operationalState } from "./operational-state.js";
import { createHash } from "node:crypto";
import { mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { efforts } from "./reasoning.js";

// Keep the original checkout key (including its trailing separator) across releases.
export const projectRoot = process.env.COORDINATOR_PROJECT_ROOT
  ? resolve(process.env.COORDINATOR_PROJECT_ROOT) + sep
  : fileURLToPath(new URL("../", import.meta.url));
const projectKey = createHash("sha256")
  .update(projectRoot)
  .digest("hex")
  .slice(0, 16);
export const defaultPath =
  process.env.COORDINATOR_DB ??
  join(homedir(), ".local", "share", "coordinator", projectKey, "board.sqlite");

export const schemaVersion = 16;
export type OpenMode =
  "open" | "existing" | "readonly" | { from: number; check: () => void };
const schema = `
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('coordinator','worker')),
  owner TEXT NOT NULL REFERENCES sessions(id),
  label TEXT NOT NULL,
  pairing_hash TEXT UNIQUE,
  last_seen INTEGER NOT NULL
);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES sessions(id),
  title TEXT NOT NULL,
  criteria TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','assigned','running','blocked','review','done','failed','cancelled')),
  attempt_id INTEGER REFERENCES attempts(id),
  updated_at INTEGER NOT NULL
);
CREATE TABLE attempts (
  id INTEGER PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  worker TEXT NOT NULL REFERENCES sessions(id),
  started_at INTEGER,
  ended_at INTEGER,
  progress TEXT,
  outcome TEXT CHECK(outcome IN ('completed','failed','cancelled')),
  evidence TEXT,
  summary TEXT
);
CREATE UNIQUE INDEX one_job_per_worker ON attempts(worker) WHERE ended_at IS NULL;
CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  sender TEXT NOT NULL REFERENCES sessions(id),
  recipient TEXT NOT NULL REFERENCES sessions(id),
  attempt_id INTEGER REFERENCES attempts(id),
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  acknowledged_at INTEGER,
  decision TEXT,
  note TEXT
);
CREATE UNIQUE INDEX terminal_report ON messages(attempt_id) WHERE kind IN ('completed','failed');
CREATE INDEX inbox ON messages(recipient, acknowledged_at, id);
CREATE TABLE deliveries (
  message_id INTEGER PRIMARY KEY REFERENCES messages(id),
  state TEXT NOT NULL CHECK(state IN ('pending','leased','awaiting_ack','acknowledged','needs_attention')),
  tries INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER NOT NULL,
  lease TEXT,
  last_error TEXT
);
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES sessions(id),
  task_id INTEGER REFERENCES tasks(id),
  attempt_id INTEGER REFERENCES attempts(id),
  kind TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  source TEXT UNIQUE
);
CREATE INDEX history ON events(owner, id);
PRAGMA user_version = 1;
`;

// SQLite cannot widen the role CHECK in place. Keep session IDs and credentials
// intact so every existing foreign key still points to the same thread.
const delegation = `
CREATE TABLE replacement_sessions (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('coordinator','orchestrator','worker')),
  owner TEXT NOT NULL REFERENCES sessions(id),
  label TEXT NOT NULL,
  pairing_hash TEXT UNIQUE,
  last_seen INTEGER NOT NULL,
  busy_until INTEGER,
  supervisor TEXT REFERENCES sessions(id),
  CHECK ((role='coordinator' AND owner=id AND supervisor IS NULL) OR
         (role!='coordinator' AND owner!=id AND supervisor IS NOT NULL AND supervisor!=id))
);
INSERT INTO replacement_sessions
  SELECT id,role,owner,label,pairing_hash,last_seen,busy_until,
    CASE WHEN role='worker' THEN owner END FROM sessions;
DROP TABLE sessions;
ALTER TABLE replacement_sessions RENAME TO sessions;
ALTER TABLE tasks ADD COLUMN reviewer TEXT REFERENCES sessions(id);
ALTER TABLE tasks ADD COLUMN objective_id INTEGER REFERENCES tasks(id);
ALTER TABLE tasks ADD COLUMN orchestrator TEXT REFERENCES sessions(id);
ALTER TABLE tasks ADD COLUMN scope TEXT;
UPDATE tasks SET reviewer=owner;
CREATE UNIQUE INDEX one_objective_per_orchestrator ON tasks(orchestrator);
CREATE INDEX objective_tasks ON tasks(objective_id);
CREATE TRIGGER require_reviewer BEFORE INSERT ON tasks WHEN NEW.reviewer IS NULL
BEGIN SELECT RAISE(ABORT,'Missing reviewer. Reconnect Coordinator.'); END;
PRAGMA user_version=3;
`;

const dependencies = `
CREATE TABLE task_dependencies (
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  prerequisite_id INTEGER NOT NULL REFERENCES tasks(id),
  PRIMARY KEY(task_id,prerequisite_id),
  CHECK(task_id <> prerequisite_id)
) WITHOUT ROWID;
CREATE INDEX dependent_tasks ON task_dependencies(prerequisite_id,task_id);

-- Walk the proposed prerequisite's ancestors. UNION visits a shared ancestor once.
CREATE TRIGGER validate_dependency BEFORE INSERT ON task_dependencies
BEGIN
  SELECT RAISE(ABORT,'A task cannot depend on itself.')
    WHERE NEW.task_id=NEW.prerequisite_id;
  SELECT RAISE(ABORT,'Prerequisite not found in this review scope.')
    WHERE NOT EXISTS (
      SELECT 1 FROM tasks t JOIN tasks p ON p.owner=t.owner
      WHERE t.id=NEW.task_id AND p.id=NEW.prerequisite_id
        AND t.state='queued' AND t.orchestrator IS NULL
        AND (t.reviewer=t.owner OR p.objective_id=t.objective_id)
    );
  SELECT RAISE(ABORT,'Dependency cycle detected.') WHERE EXISTS (
    WITH RECURSIVE ancestors(id) AS (
      SELECT NEW.prerequisite_id
      UNION
      SELECT d.prerequisite_id FROM task_dependencies d JOIN ancestors a ON d.task_id=a.id
    )
    SELECT 1 FROM ancestors WHERE id=NEW.task_id
  );
END;

-- Older, already-connected servers can still write to this file. Enforce the
-- same gate even when their assignment code predates the dependency check.
CREATE TRIGGER require_accepted_prerequisites BEFORE UPDATE OF state ON tasks
WHEN NEW.state='assigned' AND EXISTS (
  SELECT 1 FROM task_dependencies d JOIN tasks p ON p.id=d.prerequisite_id
  WHERE d.task_id=NEW.id AND p.state<>'done'
)
BEGIN SELECT RAISE(ABORT,'Waiting for prerequisite acceptance.'); END;
PRAGMA user_version=4;
`;

// Widen the outcome constraint without changing any historical attempt IDs.
const recovery = `
CREATE TABLE replacement_attempts (
  id INTEGER PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  worker TEXT NOT NULL REFERENCES sessions(id),
  started_at INTEGER,
  ended_at INTEGER,
  progress TEXT,
  outcome TEXT CHECK(outcome IN ('completed','failed','cancelled','abandoned')),
  evidence TEXT,
  summary TEXT,
  inspected_event_id INTEGER REFERENCES events(id),
  side_effects TEXT CHECK(side_effects IN ('none','reconciled','uncertain')),
  recovery_message_id INTEGER UNIQUE REFERENCES messages(id)
);
INSERT INTO replacement_attempts(id,task_id,worker,started_at,ended_at,progress,outcome,evidence,summary)
  SELECT id,task_id,worker,started_at,ended_at,progress,outcome,evidence,summary FROM attempts;
DROP TABLE attempts;
ALTER TABLE replacement_attempts RENAME TO attempts;
CREATE UNIQUE INDEX one_job_per_worker ON attempts(worker) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX one_attempt_per_task ON attempts(task_id) WHERE ended_at IS NULL;
CREATE INDEX task_attempts ON attempts(task_id,id);
CREATE INDEX attempt_history ON events(attempt_id,id);
CREATE TRIGGER protect_recovery BEFORE UPDATE ON tasks
WHEN OLD.state='blocked' AND OLD.attempt_id IS NULL AND EXISTS (
  SELECT 1 FROM attempts a JOIN messages m ON m.id=a.recovery_message_id
  WHERE a.task_id=OLD.id AND m.acknowledged_at IS NULL
)
BEGIN SELECT RAISE(ABORT,'Resolve the recovery hold first.'); END;
CREATE TRIGGER require_recovery_decision BEFORE UPDATE OF acknowledged_at ON messages
WHEN OLD.kind='recovery' AND NEW.acknowledged_at IS NOT NULL
  AND coalesce(NEW.decision,'') NOT IN ('requeue','cancel')
BEGIN SELECT RAISE(ABORT,'Use resolve_recovery for this decision.'); END;
PRAGMA user_version=5;
`;

const integrations = `
CREATE TABLE integrations (
  id INTEGER PRIMARY KEY,
  reviewer TEXT NOT NULL REFERENCES sessions(id),
  inputs TEXT NOT NULL,
  digest TEXT NOT NULL,
  patch TEXT NOT NULL,
  location TEXT UNIQUE NOT NULL,
  identity TEXT NOT NULL,
  verification TEXT,
  applied INTEGER,
  retired INTEGER
);
CREATE UNIQUE INDEX active_candidate ON integrations(reviewer,inputs,digest) WHERE retired IS NULL OR applied IS NOT NULL;
`;

const workspaces = `
CREATE TABLE workspaces (
  attempt_id INTEGER PRIMARY KEY REFERENCES attempts(id),
  kind TEXT NOT NULL CHECK(kind IN ('local_worktree','isolated_directory','cloud_sandbox')),
  root TEXT NOT NULL,
  base TEXT NOT NULL,
  tree TEXT NOT NULL,
  manifest TEXT,
  paths TEXT NOT NULL,
  location TEXT UNIQUE,
  identity TEXT,
  restored_from INTEGER REFERENCES workspaces(attempt_id),
  retired INTEGER,
  CHECK ((kind='cloud_sandbox')=(location IS NULL))
);
CREATE TABLE submissions (
  attempt_id INTEGER REFERENCES workspaces(attempt_id),
  digest TEXT NOT NULL,
  patch TEXT NOT NULL,
  final INTEGER NOT NULL CHECK(final IN (0,1)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(attempt_id,digest)
);
CREATE UNIQUE INDEX one_final_submission ON submissions(attempt_id) WHERE final=1;
${integrations}
CREATE TRIGGER require_submission BEFORE UPDATE OF outcome ON attempts
WHEN NEW.outcome='completed' AND EXISTS (SELECT 1 FROM workspaces WHERE attempt_id=NEW.id)
 AND NOT EXISTS (SELECT 1 FROM submissions WHERE attempt_id=NEW.id AND final=1)
BEGIN SELECT RAISE(ABORT,'Seal workspace changes before completion.'); END;
`;

// Two development builds used version 6. Older files lack the directory
// manifest and impose uniqueness even on retired, unapplied candidates.
function upgradeWorkspaces(db: DatabaseSync) {
  if (
    !db
      .prepare(
        "SELECT 1 FROM pragma_table_info('workspaces') WHERE name='manifest'",
      )
      .get()
  )
    db.exec("ALTER TABLE workspaces ADD COLUMN manifest TEXT");
  if (
    !db
      .prepare(
        "SELECT 1 FROM pragma_index_list('integrations') WHERE name='active_candidate' AND partial=1",
      )
      .get()
  ) {
    db.exec(`
      ALTER TABLE integrations RENAME TO previous_integrations;
      ${integrations}
      INSERT INTO integrations SELECT * FROM previous_integrations;
      DROP TABLE previous_integrations;
    `);
  }
}

const levels = efforts.map((level) => `'${level}'`).join(",");
const reasoning = `
ALTER TABLE tasks ADD COLUMN effort_min TEXT CHECK(effort_min IN (${levels}));
ALTER TABLE tasks ADD COLUMN effort_max TEXT CHECK(effort_max IN (${levels}));
ALTER TABLE attempts ADD COLUMN requested_effort TEXT CHECK(requested_effort IN (${levels}));
ALTER TABLE attempts ADD COLUMN observed_effort TEXT CHECK(observed_effort IN (${levels}));
ALTER TABLE attempts ADD COLUMN observed_model TEXT;
ALTER TABLE attempts ADD COLUMN observed_turn TEXT;
ALTER TABLE attempts ADD COLUMN next_effort TEXT CHECK(next_effort IN (${levels}));
CREATE UNIQUE INDEX one_worker_turn ON attempts(worker,observed_turn) WHERE observed_turn IS NOT NULL;

-- Already-connected legacy clients must not bypass a range or pending retry.
CREATE TRIGGER require_worker_effort BEFORE INSERT ON attempts
BEGIN
  SELECT RAISE(ABORT,'Worker effort outside delegated range.') WHERE EXISTS(
    SELECT 1 FROM tasks t JOIN tasks p ON p.id=t.objective_id
    WHERE t.id=NEW.task_id AND p.effort_min IS NOT NULL AND
    (NEW.requested_effort IS NULL OR
      instr(',${efforts.join(",")},', ','||NEW.requested_effort||',') NOT BETWEEN
      instr(',${efforts.join(",")},', ','||p.effort_min||',') AND
      instr(',${efforts.join(",")},', ','||p.effort_max||',')));
  SELECT RAISE(ABORT,'Worker effort conflicts with previous review.') WHERE EXISTS(
    SELECT 1 FROM attempts a WHERE a.id=(SELECT max(id) FROM attempts WHERE task_id=NEW.task_id)
    AND coalesce(a.next_effort,a.requested_effort) IS NOT NULL
    AND NEW.requested_effort IS NOT coalesce(a.next_effort,a.requested_effort));
END;
`;

// Schema support never enables a reviewer. Only the local operator grants access.
const localWorkers = `
 CREATE TABLE acp_reviewers (
 reviewer TEXT PRIMARY KEY NOT NULL REFERENCES sessions(id));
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
 CREATE TRIGGER acp_authorized_run BEFORE INSERT ON acp_runs
 WHEN NOT EXISTS (
   SELECT 1 FROM acp_reviewers r JOIN sessions s ON s.id=r.reviewer
   JOIN tasks t ON t.reviewer=r.reviewer JOIN attempts a ON a.task_id=t.id
   WHERE r.reviewer=NEW.reviewer AND s.role IN ('coordinator','orchestrator')
     AND a.id=NEW.attempt AND a.worker=NEW.worker AND t.attempt_id=a.id AND t.state='assigned')
 BEGIN SELECT RAISE(ABORT,'Unauthorized OpenCode assignment.'); END;
 CREATE TRIGGER acp_authorized_turn BEFORE INSERT ON acp_turns
 WHEN NOT EXISTS (SELECT 1 FROM acp_runs a JOIN acp_reviewers r ON r.reviewer=a.reviewer
   WHERE a.id=NEW.run AND a.state IN ('queued','idle'))
 BEGIN SELECT RAISE(ABORT,'Unauthorized OpenCode turn.'); END;
`;

// Existing development jobs have no release scope. An installed runner
// cannot accidentally deliver one of those jobs on first startup.
const managedRunners = `
 ALTER TABLE acp_runs ADD COLUMN project TEXT;
 ALTER TABLE acp_runs ADD COLUMN build TEXT;
 CREATE TABLE acp_runners (
   reviewer TEXT PRIMARY KEY NOT NULL REFERENCES sessions(id),
   project TEXT NOT NULL, build TEXT NOT NULL, token TEXT NOT NULL UNIQUE,
   expires INTEGER NOT NULL, stopping INTEGER NOT NULL CHECK(stopping IN (0,1)),
   active TEXT REFERENCES acp_runs(id)
 );
`;

// A migrated run has no provider authority. Never attach the next grant to it.
const providerBudgets = `
 CREATE TABLE acp_approvals (
   id TEXT PRIMARY KEY NOT NULL, reviewer TEXT NOT NULL REFERENCES sessions(id),
   project TEXT, build TEXT, policy TEXT NOT NULL CHECK(json_valid(policy)),
   created INTEGER NOT NULL, revoked INTEGER,
   CHECK((project IS NULL)=(build IS NULL)));
 CREATE UNIQUE INDEX one_provider_approval
   ON acp_approvals(reviewer,ifnull(project,''),ifnull(build,'')) WHERE revoked IS NULL;
 ALTER TABLE acp_runs ADD COLUMN approval TEXT REFERENCES acp_approvals(id);
 ALTER TABLE acp_runs ADD COLUMN provider_error TEXT;
 CREATE TABLE acp_sends (
   id INTEGER PRIMARY KEY, approval TEXT NOT NULL REFERENCES acp_approvals(id),
   turn TEXT NOT NULL REFERENCES acp_turns(request), reserved INTEGER NOT NULL,
   input_bytes INTEGER NOT NULL CHECK(input_bytes>0),
   output_tokens INTEGER NOT NULL CHECK(output_tokens BETWEEN 1 AND 4096),
   responded INTEGER
 ) STRICT;
 CREATE INDEX approval_sends ON acp_sends(approval);
 CREATE VIEW acp_balances AS
 SELECT a.*,
   json_extract(policy,'$.requests')-count(s.id) AS requests,
   json_extract(policy,'$.inputBytes')-coalesce(sum(s.input_bytes),0) AS inputBytes,
   json_extract(policy,'$.outputTokens')-coalesce(sum(s.output_tokens),0) AS outputTokens,
   count(s.id)-count(s.responded) AS unconfirmed
 FROM acp_approvals a LEFT JOIN acp_sends s ON s.approval=a.id GROUP BY a.id;
 CREATE TRIGGER acp_authorized_send BEFORE INSERT ON acp_sends
 WHEN NOT EXISTS (
   SELECT 1 FROM acp_balances b JOIN acp_runs r ON r.approval=b.id
   JOIN acp_turns t ON t.run=r.id JOIN acp_reviewers v ON v.reviewer=r.reviewer
   WHERE b.id=NEW.approval AND b.reviewer=r.reviewer
     AND b.project IS r.project AND b.build IS r.build AND b.revoked IS NULL
     AND json_extract(b.policy,'$.expiresAt')>NEW.reserved
     AND t.request=NEW.turn AND t.started IS NOT NULL AND t.reason IS NULL
     AND r.state='busy' AND r.expires>NEW.reserved
     AND b.requests>=1 AND b.inputBytes>=NEW.input_bytes AND b.outputTokens>=NEW.output_tokens)
 BEGIN SELECT RAISE(ABORT,'Unauthorized MiniMax reservation.'); END;
`;

// Each subscription grant buys no API requests. It permits a single launch
// and a bounded number of turns on one exact reviewer queue.
const gemini = `
 ALTER TABLE acp_runs ADD COLUMN harness TEXT NOT NULL DEFAULT 'opencode'
   CHECK(harness IN ('opencode','antigravity'));
 ALTER TABLE acp_runners ADD COLUMN harness TEXT NOT NULL DEFAULT 'opencode'
   CHECK(harness IN ('opencode','antigravity'));
 CREATE TABLE gemini_grants (
   id TEXT PRIMARY KEY NOT NULL, reviewer TEXT NOT NULL REFERENCES sessions(id),
   project TEXT, build TEXT, task INTEGER NOT NULL REFERENCES tasks(id),
   model TEXT NOT NULL, effort TEXT NOT NULL, plan TEXT,
   expires INTEGER NOT NULL, turns INTEGER NOT NULL CHECK(turns BETWEEN 1 AND 4),
   revoked INTEGER, CHECK((project IS NULL)=(build IS NULL))
 ) STRICT;
 CREATE TRIGGER gemini_launch BEFORE INSERT ON acp_runs
 WHEN NEW.harness='antigravity' AND (NEW.approval IS NOT NULL OR NOT EXISTS (
   SELECT 1 FROM gemini_grants g JOIN attempts a ON a.task_id=g.task
    WHERE g.id=NEW.id AND g.reviewer=NEW.reviewer AND g.project IS NEW.project
    AND g.build IS NEW.build AND g.task=a.task_id AND a.id=NEW.attempt
    AND g.plan IS NEW.plan AND g.model=NEW.model AND g.effort=a.requested_effort
    AND g.revoked IS NULL AND g.expires>NEW.updated))
 BEGIN SELECT RAISE(ABORT,'Missing Gemini launch grant.'); END;
 CREATE TRIGGER gemini_turn BEFORE INSERT ON acp_turns
 WHEN EXISTS(SELECT 1 FROM acp_runs WHERE id=NEW.run AND harness='antigravity')
 AND NOT EXISTS(SELECT 1 FROM gemini_grants g WHERE g.id=NEW.run AND g.revoked IS NULL
 AND g.turns>(SELECT count(*) FROM acp_turns WHERE run=NEW.run))
 BEGIN SELECT RAISE(ABORT,'Unauthorized Gemini turn.'); END;
`;

// Keep rowids (queue order) and all FK targets. Remove only the closed
// harness CHECK, then bind each new run to an explicitly scoped grant.
const adapters = `
ALTER TABLE acp_sends ADD COLUMN stream_stop INTEGER CHECK(stream_stop IN (0,1));
ALTER TABLE acp_runs ADD COLUMN last_tool_at INTEGER;
DROP TRIGGER gemini_launch;
DROP TRIGGER gemini_turn;
ALTER TABLE gemini_grants RENAME TO acp_turn_grants;
ALTER TABLE acp_turn_grants ADD COLUMN harness TEXT NOT NULL DEFAULT 'antigravity';
ALTER TABLE acp_approvals ADD COLUMN harness TEXT NOT NULL DEFAULT 'opencode';
DROP INDEX one_provider_approval;
CREATE UNIQUE INDEX one_provider_approval ON acp_approvals(reviewer,ifnull(project,''),ifnull(build,''),harness) WHERE revoked IS NULL;
${["acp_runs", "acp_runners"]
  .map(
    (table) => `
ALTER TABLE ${table} ADD COLUMN adapter TEXT NOT NULL DEFAULT 'opencode' CHECK(length(adapter) BETWEEN 1 AND 40);
UPDATE ${table} SET adapter=harness;
ALTER TABLE ${table} DROP COLUMN harness;
ALTER TABLE ${table} RENAME COLUMN adapter TO harness;
`,
  )
  .join("")}
CREATE TRIGGER acp_granted_launch BEFORE INSERT ON acp_runs
WHEN (NEW.approval IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM acp_approvals b WHERE b.id=NEW.approval AND b.harness=NEW.harness
 AND b.reviewer=NEW.reviewer AND b.project IS NEW.project AND b.build IS NEW.build AND b.revoked IS NULL
 AND json_extract(b.policy,'$.expiresAt')>NEW.updated))
OR (NEW.approval IS NULL AND NOT EXISTS (
 SELECT 1 FROM acp_turn_grants g JOIN attempts a ON a.task_id=g.task
 WHERE g.id=NEW.id AND g.harness=NEW.harness AND g.reviewer=NEW.reviewer AND g.project IS NEW.project
 AND g.build IS NEW.build AND a.id=NEW.attempt AND g.plan IS NEW.plan AND g.model=NEW.model
 AND g.effort=a.requested_effort AND g.revoked IS NULL AND g.expires>NEW.updated))
BEGIN SELECT RAISE(ABORT,'Unauthorized ACP launch grant.'); END;
CREATE TRIGGER acp_granted_turn BEFORE INSERT ON acp_turns
WHEN EXISTS(SELECT 1 FROM acp_runs WHERE id=NEW.run AND approval IS NULL)
 AND NOT EXISTS(SELECT 1 FROM acp_turn_grants g JOIN acp_runs r ON r.id=g.id AND r.harness=g.harness
 WHERE g.id=NEW.run AND g.revoked IS NULL AND g.turns>(SELECT count(*) FROM acp_turns WHERE run=NEW.run))
BEGIN SELECT RAISE(ABORT,'Unauthorized ACP turn.'); END;
CREATE TRIGGER acp_fixed_route BEFORE UPDATE OF harness,approval ON acp_runs
WHEN NEW.harness<>OLD.harness OR NEW.approval IS NOT OLD.approval
BEGIN SELECT RAISE(ABORT,'Immutable ACP route.'); END;
`;

// Two processes opening a new file can both try to change journal mode.
// SQLite may return SQLITE_BUSY immediately during that lock upgrade.
function enableWal(db: DatabaseSync) {
  for (let delay = 5; ; delay *= 2) {
    try {
      db.exec("PRAGMA journal_mode=WAL;");
      return;
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("errcode" in error) ||
        error.errcode !== 5 ||
        delay > 160
      )
        throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay);
    }
  }
}

export class Database {
  readonly db: DatabaseSync;
  constructor(
    path = defaultPath,
    readonly now = Date.now,
    mode: OpenMode = "open",
  ) {
    if (path !== ":memory:") {
      if (!isAbsolute(path))
        throw Error("Use an absolute COORDINATOR_DB path.");
      if (mode === "open")
        mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      else if (!statSync(path, { throwIfNoEntry: false })?.isFile())
        throw Error("Expected an existing board file.");
    }
    this.db = new DatabaseSync(path, { readOnly: mode === "readonly" });
    try {
      this.db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;");
      const version = this.version();
      if (typeof mode === "object") {
        if (
          mode.from < 1 ||
          mode.from >= schemaVersion ||
          version !== mode.from
        )
          throw Error("Unexpected upgrade source schema.");
        this.migrate(mode);
        return;
      }
      if (version === schemaVersion) {
        if (!hasBoardSchema(this.db, version))
          throw Error("Incomplete Coordinator schema.");
        return;
      }
      if (version > schemaVersion)
        throw new OperatorError(
          "SCHEMA_MISMATCH",
          "Unsupported Coordinator schema.",
        );
      if (
        mode === "open" &&
        version === 0 &&
        this.one("SELECT 1 FROM sqlite_schema LIMIT 1")
      ) {
        if (this.version() === schemaVersion) return;
        throw Error("Expected an empty database for initialization.");
      }
      if (mode !== "open" || version !== 0)
        throw new OperatorError(
          "SCHEMA_MISMATCH",
          "Upgrade the board explicitly with the pinned project release.",
        );
      // Only initialize a genuinely empty board. Recheck under the write lock
      // because two new Desktop connections can arrive together.
      enableWal(this.db);
      this.migrate({ from: 0, check: () => {} });
    } catch (error) {
      this.db.close();
      throw error;
    }
  }
  private version() {
    const version = this.one<{ user_version: number }>("PRAGMA user_version");
    if (!version) throw Error("Missing SQLite schema version.");
    return version.user_version;
  }
  private migrate(mode: { from: number; check: () => void }) {
    this.db.exec("PRAGMA foreign_keys=OFF");
    try {
      this.transaction(() => {
        const user_version = this.version();
        if (!mode.from && user_version === schemaVersion) return;
        if (
          mode.from !== user_version ||
          (!user_version && this.one("SELECT 1 FROM sqlite_schema LIMIT 1"))
        )
          throw Error("Board changed before initialization or upgrade.");
        mode.check();
        if (user_version === 0) this.db.exec(schema);
        if (user_version < 2)
          this.db.exec(
            "ALTER TABLE sessions ADD COLUMN busy_until INTEGER; PRAGMA user_version=2;",
          );
        if (user_version < 3) this.db.exec(delegation);
        if (user_version < 4) this.db.exec(dependencies);
        if (user_version < 5) this.db.exec(recovery);
        if (user_version < 6) this.db.exec(workspaces);
        else if (user_version === 6) upgradeWorkspaces(this.db);
        if (user_version < 8) this.db.exec(reasoning);
        if (user_version < 9) {
          if (this.one("SELECT 1 FROM sqlite_schema WHERE name='acp_runs'"))
            throw Error(
              "Legacy disposable ACP pilot. Initialize a fresh fixture.",
            );
          this.db.exec(localWorkers);
        }
        if (user_version < 10) this.db.exec(managedRunners);
        if (user_version < 11) this.db.exec(providerBudgets);
        if (user_version < 12) this.db.exec(gemini);
        if (user_version < 13) this.db.exec(adapters);
        // A send can outlive the process that initiated it. A missing queue
        // response must not reopen it when the dispatcher restarts.
        this.db.exec(`CREATE TABLE IF NOT EXISTS desktop_sends (
          attempt_id INTEGER NOT NULL REFERENCES attempts(id),
          purpose TEXT NOT NULL CHECK(purpose IN ('assignment','reply')),
          message_id INTEGER REFERENCES messages(id),
          state TEXT NOT NULL CHECK(state IN ('sending','queued','uncertain','received')),
          generation INTEGER NOT NULL CHECK(generation>0),
          updated_at INTEGER NOT NULL,
          CHECK((purpose='reply')=(message_id IS NOT NULL)),
          PRIMARY KEY(attempt_id,purpose)
        )`);
        if (user_version < 15) this.db.exec(operationalState);
        this.db.exec(`
          ALTER TABLE attempts ADD COLUMN read_only_research INTEGER NOT NULL DEFAULT 0 CHECK(read_only_research IN (0,1));
          CREATE TRIGGER immutable_research BEFORE UPDATE OF read_only_research ON attempts
          WHEN NEW.read_only_research != OLD.read_only_research
          BEGIN SELECT RAISE(ABORT,'Research scope is immutable.'); END;
          CREATE TRIGGER no_research_workspace BEFORE INSERT ON workspaces
          WHEN (SELECT read_only_research FROM attempts WHERE id=NEW.attempt_id)=1
          BEGIN SELECT RAISE(ABORT,'No workspace for read-only research.'); END;
          CREATE TRIGGER fixed_workspace_attempt BEFORE UPDATE OF attempt_id ON workspaces
          WHEN OLD.attempt_id != NEW.attempt_id
          BEGIN SELECT RAISE(ABORT,'Workspace attempt is immutable.'); END;
        `);
        if (this.one("PRAGMA foreign_key_check"))
          throw new Error("Invalid references during Coordinator upgrade.");
        this.db.exec(`PRAGMA user_version=${schemaVersion}`);
        if (
          mode.from &&
          this.one<{ integrity_check: string }>("PRAGMA integrity_check")
            ?.integrity_check !== "ok"
        )
          throw Error("Board integrity check failed.");
        mode.check();
      });
    } finally {
      this.db.exec("PRAGMA foreign_keys=ON");
    }
  }

  one<T>(query: string, ...args: SQLInputValue[]) {
    return this.db.prepare(query).get(...args) as T | undefined;
  }
  all<T>(query: string, ...args: SQLInputValue[]) {
    return this.db.prepare(query).all(...args) as T[];
  }
  run(query: string, ...args: SQLInputValue[]) {
    return this.db.prepare(query).run(...args);
  }
  // Callbacks are synchronous. Never hold a write lock across a CLI or network call.
  transaction<T>(fn: () => T, readOnly = false): T {
    this.db.exec(readOnly ? "BEGIN" : "BEGIN IMMEDIATE");
    try {
      const value = fn();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  event(
    owner: string,
    task: number | null,
    attempt: number | null,
    kind: string,
    detail: string,
    source: string | null = null,
  ) {
    this.run(
      "INSERT INTO events(owner,task_id,attempt_id,kind,detail,created_at,source) VALUES (?,?,?,?,?,?,?)",
      owner,
      task,
      attempt,
      kind,
      detail,
      this.now(),
      source,
    );
  }
}
