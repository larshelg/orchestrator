import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { lstatSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Store } from "./store.js";

const file = "pilot.sqlite";
const pendingMs = 5 * 60_000;
const grantMs = 15 * 60_000;
const denied = "Cloud Worker authorization required.";

// Only a new pilot board gets this table. Never migrate a Desktop board to run a trial.
export function initPilot() {
  const path = join(mkdtempSync(join(tmpdir(), "coordinator-pilot-")), file);
  const store = new Store(path);
  try {
    store.db.exec(`CREATE TABLE pilot_grants (
      challenge TEXT PRIMARY KEY,
      session_hash TEXT NOT NULL,
      proof_hash TEXT NOT NULL,
      expires INTEGER NOT NULL,
      attempt INTEGER UNIQUE REFERENCES attempts(id)
    )`);
    return path;
  } finally {
    store.db.close();
  }
}

export function openPilot(path: string | undefined) {
  if (
    !path ||
    !isAbsolute(path) ||
    basename(path) !== file ||
    !lstatSync(dirname(path)).isDirectory() ||
    !lstatSync(path).isFile()
  ) {
    throw Error("Set COORDINATOR_DB to a disposable cloud pilot database.");
  }
  const check = new DatabaseSync(path, { readOnly: true });
  try {
    if (
      !check
        .prepare(
          "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='pilot_grants'",
        )
        .get()
    )
      throw Error("Expected an initialized cloud pilot database.");
  } finally {
    check.close();
  }
  return new Store(path);
}

// Invoked by the local reviewer only, after checking the challenge in the intended thread.
export function approve(
  store: Store,
  reviewer: string,
  worker: string,
  attempt: number,
  challenge: string,
) {
  return store.transaction(() => {
    const target = store.one<{ id: number }>(
      `SELECT a.id FROM attempts a
      JOIN tasks t ON t.id=a.task_id AND t.attempt_id=a.id
      JOIN sessions s ON s.id=a.worker AND s.owner=t.owner AND s.supervisor=t.reviewer
      WHERE a.id=? AND t.reviewer=? AND s.id=? AND s.role='worker'
      AND a.ended_at IS NULL AND t.state IN ('assigned','running','blocked')`,
      attempt,
      reviewer,
      worker,
    );
    if (!target) throw Error(denied);
    const now = store.now();
    const expires = now + grantMs;
    // A fresh challenge cannot give a second active assignment to the same chat.
    // Keep the existing grant intact if the reviewer selected the wrong thread.
    const conflict = store.one(
      `SELECT 1 FROM pilot_grants pending
       JOIN pilot_grants active ON active.session_hash=pending.session_hash
       JOIN attempts a ON a.id=active.attempt
       JOIN tasks t ON t.id=a.task_id AND t.attempt_id=a.id
       WHERE pending.challenge=? AND active.attempt<>?
         AND active.expires>? AND a.ended_at IS NULL`,
      challenge,
      attempt,
      now,
    );
    if (conflict) throw Error(denied);
    store.run("DELETE FROM pilot_grants WHERE attempt=?", attempt);
    const grant = store.run(
      `UPDATE pilot_grants SET attempt=?,expires=?
      WHERE challenge=? AND attempt IS NULL AND expires>?`,
      attempt,
      expires,
      challenge,
      now,
    );
    if (grant.changes !== 1) throw Error(denied);
    store.run("UPDATE sessions SET pairing_hash=NULL WHERE id=?", worker);
    return { attemptId: attempt, expires };
  });
}

export function pilotAuth(store: Store) {
  // The key deliberately lives for one stdio process. A restart requires fresh approval.
  const key = randomBytes(32);
  function hash(kind: string, value: string) {
    return createHmac("sha256", key).update(kind).update(value).digest("hex");
  }
  function session(id: unknown) {
    if (typeof id !== "string" || !id.trim() || id.length > 1024)
      throw Error(denied);
    return hash("session:", id);
  }
  return {
    register(id: unknown) {
      const fingerprint = session(id);
      return store.transaction(() => {
        const now = store.now();
        store.run("DELETE FROM pilot_grants WHERE expires<=?", now);
        const pending = store.one<{ n: number }>(
          "SELECT count(*) n FROM pilot_grants WHERE attempt IS NULL",
        );
        if (!pending || pending.n >= 64) throw Error(denied);
        const challenge = randomUUID();
        const proof = randomBytes(24).toString("hex");
        store.run(
          "INSERT INTO pilot_grants(challenge,session_hash,proof_hash,expires) VALUES(?,?,?,?)",
          challenge,
          fingerprint,
          hash("proof:", proof),
          now + pendingMs,
        );
        return { challenge, proof };
      });
    },
    identity(id: unknown, proof: string) {
      const fingerprint = session(id);
      const digest = hash("proof:", proof);
      return (attempt: number) => {
        const row = store.one<{ worker: string }>(
          `SELECT a.worker FROM pilot_grants g
          JOIN attempts a ON a.id=g.attempt
          JOIN tasks t ON t.id=a.task_id AND t.attempt_id=a.id
          JOIN sessions s ON s.id=a.worker AND s.role='worker'
            AND s.owner=t.owner AND s.supervisor=t.reviewer
          WHERE g.attempt=? AND g.session_hash=? AND g.proof_hash=? AND g.expires>?
          AND t.state IN ('assigned','running','blocked','review','failed')`,
          attempt,
          fingerprint,
          digest,
          store.now(),
        );
        if (!row) throw Error(denied);
        return row.worker;
      };
    },
  };
}
