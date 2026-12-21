// Experiment 8. Disposable boards only. This is a test adapter, not a
// migration or a general authorization layer. The broker owns both secrets.

import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { join } from "node:path";
import { Store } from "../dist/store.js";

const secret = () => randomBytes(32).toString("hex");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const executions = new WeakMap();
export const executionDigest = (handle) => digest(executions.get(handle));

// An opaque handle stands for a trusted runner's decision to continue the
// same execution. Two turns of the same Worker get different handles.
export function newExecution() {
  const handle = Object.freeze({});
  executions.set(handle, secret());
  return handle;
}

export function installPilot(db, { bearer = false } = {}) {
  db.transaction(() => {
    db.db.exec(`
    CREATE TABLE pilot_claims(
      attempt INTEGER PRIMARY KEY REFERENCES attempts(id),
      token_hash TEXT, holder_hash TEXT, bound INTEGER NOT NULL,
      permitted INTEGER NOT NULL DEFAULT 0
    );
    CREATE TRIGGER pilot_arm AFTER INSERT ON attempts BEGIN
      INSERT INTO pilot_claims(attempt,bound) VALUES(NEW.id,${bearer ? 0 : 1});
    END;
    CREATE TRIGGER pilot_revoke AFTER UPDATE OF ended_at ON attempts
    WHEN NEW.ended_at IS NOT NULL BEGIN
      UPDATE pilot_claims SET token_hash=NULL,holder_hash=NULL,permitted=0 WHERE attempt=NEW.id;
    END;`);
    // Cover unmodified Store/MCP connections too. Only the transaction
    // doing the authorized write can see its uncommitted permit.
    for (const [name, change, id, condition] of [
      ["claim", "UPDATE OF started_at ON attempts", "NEW.id", "1"],
      ["progress", "UPDATE OF progress ON attempts", "NEW.id", "1"],
      [
        "report",
        "UPDATE OF outcome ON attempts",
        "NEW.id",
        "NEW.outcome IN ('completed','failed')",
      ],
      // Reviewer preparation copies the exact prior submission as a nonfinal
      // seed, before the replacement can claim. Workspaces.prepare validates
      // the reviewer, base and owned paths. Never exempt a later write.
      [
        "submit",
        "INSERT ON submissions",
        "NEW.attempt_id",
        `NOT (
        NEW.final=0 AND NOT EXISTS (SELECT 1 FROM submissions WHERE attempt_id=NEW.attempt_id)
        AND EXISTS (
          SELECT 1 FROM workspaces w JOIN attempts a ON a.id=w.attempt_id
          JOIN tasks t ON t.id=a.task_id AND t.attempt_id=a.id
          JOIN attempts prior ON prior.id=w.restored_from AND prior.task_id=t.id
          JOIN submissions saved ON saved.attempt_id=prior.id
          WHERE w.attempt_id=NEW.attempt_id AND t.state='assigned' AND a.started_at IS NULL
            AND prior.outcome='abandoned' AND saved.digest=NEW.digest AND saved.patch=NEW.patch
            AND saved.rowid=(SELECT rowid FROM submissions WHERE attempt_id=prior.id
              ORDER BY final DESC,rowid DESC LIMIT 1)
        )
      )`,
      ],
    ]) {
      db.db.exec(`CREATE TRIGGER pilot_${name} BEFORE ${change}
      WHEN ${condition} AND NOT EXISTS(
        SELECT 1 FROM pilot_claims WHERE attempt=${id} AND permitted=1
      ) BEGIN SELECT RAISE(ABORT,'Protected pilot attempt'); END;`);
    }
  });
}

// Wrap the actual Store write transaction, including the transaction inside
// workspace capture. File collection stays outside the lock. The token is
// checked after collection before any submission can commit.
class PilotConnection extends Store {
  #worker;
  #holder;
  #request;
  constructor(path, root, worker, execution) {
    super(path, Date.now, root, "existing");
    this.#worker = worker;
    this.#holder = executionDigest(execution);
  }
  transaction(fn, readOnly = false) {
    const request = this.#request;
    if (!request || readOnly) return super.transaction(fn, readOnly);
    return super.transaction(() => {
      const { attemptId, issue, token, holder } = request;
      const where = `attempt=? AND permitted=0 AND EXISTS(
       SELECT 1 FROM attempts a JOIN tasks t ON t.attempt_id=a.id AND t.id=a.task_id
       WHERE a.id=pilot_claims.attempt AND a.worker=? AND a.ended_at IS NULL
     )`;
      const accepted = issue
        ? this.run(
            `UPDATE pilot_claims SET token_hash=?,holder_hash=CASE WHEN bound=1 THEN ? END,permitted=1
          WHERE ${where} AND token_hash IS NULL`,
            digest(token),
            this.#holder,
            attemptId,
            this.#worker,
          )
        : this.run(
            `UPDATE pilot_claims SET permitted=1 WHERE ${where}
          AND token_hash=? AND (bound=0 OR holder_hash=?)`,
            attemptId,
            this.#worker,
            digest(token),
            holder,
          );
      if (accepted.changes !== 1) throw Error("Inactive claim");
      const result = fn();
      this.run(
        "UPDATE pilot_claims SET permitted=0 WHERE attempt=?",
        attemptId,
      );
      return result;
    });
  }
  #protect(attemptId, token, issue, fn, holder = this.#holder) {
    if (this.#request || typeof token !== "string" || !token)
      throw Error("Inactive claim");
    this.#request = { attemptId, token, issue, holder };
    try {
      return fn();
    } finally {
      this.#request = undefined;
    }
  }
  acquire(attemptId) {
    const token = secret();
    const assignment = this.#protect(attemptId, token, true, () =>
      this.claim(this.#worker, attemptId),
    );
    return { assignment, token };
  }
  // Only the trusted broker can supply the previous execution handle.
  // Rebinding replaces the holder and token in the same transaction.
  rotate(attemptId, token, previous) {
    const holder =
      previous === undefined
        ? this.#holder
        : executions.has(previous)
          ? digest(executions.get(previous))
          : null;
    if (!holder) throw Error("Inactive claim");
    const next = secret();
    this.#protect(
      attemptId,
      token,
      false,
      () =>
        this.transaction(() => {
          this.run(
            "UPDATE pilot_claims SET token_hash=?,holder_hash=CASE WHEN bound=1 THEN ? END WHERE attempt=?",
            digest(next),
            this.#holder,
            attemptId,
          );
        }),
      holder,
    );
    return next;
  }
  write(attemptId, token, op, args = {}) {
    return this.#protect(attemptId, token, false, () => {
      switch (op) {
        case "update_progress":
        case "report_blocker":
          return this.progress(
            this.#worker,
            attemptId,
            args.detail,
            op === "report_blocker",
          );
        case "collect_changes":
          return this.workspaces.capture(this.#worker, attemptId, args.final);
        case "complete_task":
        case "fail_task":
          return this.finish(
            this.#worker,
            attemptId,
            op === "complete_task" ? "completed" : "failed",
            args.summary,
            args.evidence,
          );
        default:
          throw Error("Unknown pilot operation");
      }
    });
  }
}

export function channel(path, root, worker, execution) {
  if (!executions.has(execution)) throw Error("Unknown execution");
  const connection = new PilotConnection(path, root, worker, execution);
  return {
    acquire: (id) => connection.acquire(id),
    rotate: (id, token, previous) => connection.rotate(id, token, previous),
    write: (id, token, op, args) => connection.write(id, token, op, args),
    inspect: (id) => connection.inspectAttempt(worker, id),
    close: () => connection.db.close(),
  };
}

// Each process has its own trusted execution. Only synthetic IDs and results
// cross IPC. No token or execution secret goes to the parent or the model.
if (import.meta.main && process.send) {
  const { WORKER: worker, ATTEMPT } = process.env;
  const id = Number(ATTEMPT);
  const conn = channel(
    join(process.cwd(), "board.sqlite"),
    "",
    worker,
    newExecution(),
  );
  try {
    const ready = once(process, "message");
    process.send(conn.inspect(id).taskState);
    await ready;
    let claim;
    try {
      claim = conn.acquire(id);
    } catch (error) {
      if (error.message !== "Inactive claim") throw error;
    }
    if (claim) {
      conn.write(id, claim.token, "update_progress", {
        detail: "Winning execution",
      });
      conn.write(id, claim.token, "complete_task", {
        summary: "Completed",
        evidence: "One claim",
      });
    }
    process.send(claim ? "won" : "denied");
  } finally {
    conn.close();
    process.disconnect();
  }
}

// Experiment 9. A trusted controller selects a turn from app-server events
// independently of the tool request. This correlates calls within one live
// selection only. No authentication, crash recovery or implicit claim transfer.
export function selectTurn(worker, approvedTurnId) {
  const valid = (value) => typeof value === "string" && value.trim().length > 0;
  if (!valid(worker) || !valid(approvedTurnId))
    throw Error("Missing selection");
  const execution = newExecution();
  const seen = new Set();
  let active = true;
  return {
    correlate(meta) {
      const turn = meta?.["x-codex-turn-metadata"];
      if (
        !active ||
        meta?.threadId !== worker ||
        meta.sessionId !== worker ||
        turn?.thread_id !== worker ||
        turn.session_id !== worker ||
        turn.turn_id !== approvedTurnId ||
        !valid(meta.callId) ||
        seen.has(meta.callId)
      )
        throw Error("Unmatched call");
      seen.add(meta.callId);
      return execution;
    },
    close() {
      active = false;
      seen.clear();
    },
  };
}
