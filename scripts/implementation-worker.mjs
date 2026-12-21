// Stage 9.6. One disposable assignment, one synthetic provider request.
// The trusted controller keeps both the grant key and the execution handles.
import { once } from "node:events";
import { requireScope } from "./implementation-channel.mjs";
import { approved } from "./implementation-supervisor.mjs";
import {
  channel,
  executionDigest,
  installPilot,
  newExecution,
} from "./research-claims.mjs";

export function installWorkers(db) {
  installPilot(db);
  db.db.exec(`
    CREATE TABLE pilot_worker(
      attempt INTEGER PRIMARY KEY REFERENCES attempts(id),
      initial_holder TEXT NOT NULL, expires INTEGER NOT NULL,
      reserved INTEGER, stopped INTEGER, responded INTEGER
    );
    CREATE VIEW live_worker AS
      SELECT w.* FROM pilot_worker w
      JOIN implementation_grant g USING(attempt)
      JOIN attempts a ON a.id=w.attempt AND a.worker=g.worker
      JOIN tasks t ON t.id=g.task AND t.attempt_id=a.id AND t.reviewer=g.reviewer
      WHERE g.revoked=0 AND a.ended_at IS NULL
        AND w.expires>unixepoch('subsec')*1000;
    CREATE TRIGGER worker_fence BEFORE UPDATE OF permitted ON pilot_claims
      WHEN NEW.permitted=1 AND NOT EXISTS(
        SELECT 1 FROM live_worker w WHERE w.attempt=NEW.attempt
        AND (OLD.token_hash IS NOT NULL OR NEW.holder_hash=w.initial_holder)
      ) BEGIN SELECT RAISE(ABORT,'Inactive Worker lease'); END;
  `);
}

export function startWorker(db, key, reviewer, worker, attempt) {
  let holder = newExecution();
  const grant = db.transaction(() => {
    const row = approved(db, key, reviewer);
    requireScope(
      row.scheduled &&
        row.worker === worker &&
        row.attempt === attempt &&
        db.one(
          "SELECT 1 FROM desktop_sends WHERE attempt_id=? AND purpose='assignment' AND state='sending'",
          attempt,
        ),
    );
    db.run(
      "INSERT INTO pilot_worker(attempt,initial_holder,expires) VALUES(?,?,?)",
      attempt,
      executionDigest(holder),
      db.now() + 60000,
    );
    return row;
  });
  const open = (execution) =>
    channel(grant.board, grant.root, worker, execution);
  let connection = open(holder);
  let claim;
  try {
    claim = connection.acquire(attempt);
  } catch (error) {
    connection.close();
    throw error;
  }
  let closed = false;
  let token = claim.token;
  const live = () =>
    !closed && db.one("SELECT * FROM live_worker WHERE attempt=?", attempt);
  // Each caller gets a fixed connection and proof. A late callback cannot
  // borrow the successor's authority by closing over mutable state.
  function turn(conn, proof) {
    return (op, args) => {
      if (closed || conn !== connection) throw Error("Inactive execution");
      return conn.write(attempt, proof, op, args);
    };
  }
  return {
    write: turn(connection, token),
    handover() {
      const row = live();
      requireScope(row && (row.reserved === null || row.stopped !== null));
      const next = newExecution();
      const follow = open(next);
      try {
        token = follow.rotate(attempt, token, holder);
      } catch (error) {
        follow.close();
        throw error;
      }
      connection.close();
      connection = follow;
      holder = next;
      return turn(connection, token);
    },
    // Only the controller can launch a fixed child. Reserve before spawn.
    // A crash, kill or missing reply never refunds the synthetic request.
    async run(launch) {
      requireScope(!closed);
      requireScope(
        db.run(
          `UPDATE pilot_worker SET reserved=?
        WHERE attempt=? AND reserved IS NULL AND attempt IN (SELECT attempt FROM live_worker)`,
          db.now(),
          attempt,
        ).changes === 1,
      );
      const child = launch(claim.assignment.workspace.directory);
      // Process exit alone says nothing about the provider reply.
      let responded = null;
      child.on("message", (message) => {
        if (message === "response") responded ??= db.now();
      });
      const monitor = setInterval(() => {
        try {
          if (live()) return;
        } catch {
          /* Stop if the board is unavailable. */
        }
        child.kill("SIGKILL");
      }, 50);
      try {
        const [code, signal] = await once(child, "close");
        const now = db.now();
        db.run(
          "UPDATE pilot_worker SET stopped=?,responded=? WHERE attempt=?",
          now,
          responded,
          attempt,
        );
        return { code, signal };
      } finally {
        clearInterval(monitor);
      }
    },
    close() {
      if (closed) return;
      closed = true;
      connection.close();
    },
  };
}
