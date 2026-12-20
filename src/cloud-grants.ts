import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { lstatSync } from "node:fs";
import { isAbsolute } from "node:path";
import { Store } from "./store.js";

const pendingMs = 5 * 60_000;
const grantMs = 15 * 60_000;
const denied = "Cloud Worker authorization required.";

// A private TEMP table is visible only to this connection. Never install the
// disposable pilot's persistent grant table on a normal board.
export function openCloud(path: string | undefined, reviewer: string) {
  if (!path || !isAbsolute(path) || !lstatSync(path).isFile())
    throw Error("Set COORDINATOR_DB to an existing absolute board file.");
  const store = new Store(path, Date.now, "", "existing");
  try {
    const owner = store.session(reviewer);
    if (
      !owner ||
      owner.role === "worker" ||
      store.one("SELECT 1 FROM sqlite_schema WHERE name='pilot_grants'")
    )
      throw Error("Expected a reviewer on an ordinary Coordinator board.");
    store.db.exec(`CREATE TEMP TABLE cloud_grants(
      challenge TEXT PRIMARY KEY, session_hash TEXT NOT NULL, proof_hash TEXT NOT NULL,
      expires INTEGER NOT NULL, attempt INTEGER UNIQUE, generation INTEGER
    )`);
    return store;
  } catch (error) {
    store.db.close();
    throw error;
  }
}

type Table = "pilot_grants" | "temp.cloud_grants";
const installed = "temp.cloud_grants";

// Invoked by the local reviewer only, after checking the challenge in the intended thread.
export function approve(
  store: Store,
  reviewer: string,
  worker: string,
  attempt: number,
  challenge: string,
  table: Table = "pilot_grants",
) {
  return store.transaction(() => {
    const target = store.one<{ owner: string; task_id: number; state: string }>(
      `SELECT t.owner,a.task_id,t.state FROM attempts a
      JOIN tasks t ON t.id=a.task_id AND t.attempt_id=a.id
      JOIN sessions s ON s.id=a.worker AND s.owner=t.owner AND s.supervisor=t.reviewer
      WHERE a.id=? AND t.reviewer=? AND s.id=? AND s.role='worker'
      AND a.ended_at IS NULL AND t.state IN ('assigned','running','blocked')`,
      attempt,
      reviewer,
      worker,
    );
    if (!target || store.isLocalWorker(worker)) throw Error(denied);
    if (table === installed) {
      if (target.state !== "assigned" && !store.cloudAttempt(attempt))
        throw Error(denied);
      if (
        store.one(
          "SELECT 1 FROM workspaces WHERE attempt_id=? AND (kind!='cloud_sandbox' OR retired IS NOT NULL)",
          attempt,
        )
      )
        throw Error(denied);
    }
    const now = store.now();
    const expires = now + grantMs;
    // A fresh challenge cannot give a second active assignment to the same chat.
    // Keep the existing grant intact if the reviewer selected the wrong thread.
    const conflict = store.one(
      `SELECT 1 FROM ${table} pending
       JOIN ${table} active ON active.session_hash=pending.session_hash
       JOIN attempts a ON a.id=active.attempt
       JOIN tasks t ON t.id=a.task_id AND t.attempt_id=a.id
       WHERE pending.challenge=? AND active.attempt<>?
         AND active.expires>? AND a.ended_at IS NULL`,
      challenge,
      attempt,
      now,
    );
    if (conflict) throw Error(denied);
    store.run(`DELETE FROM ${table} WHERE attempt=?`, attempt);
    const grant = store.run(
      `UPDATE ${table} SET attempt=?,expires=?
      WHERE challenge=? AND attempt IS NULL AND expires>?`,
      attempt,
      expires,
      challenge,
      now,
    );
    if (grant.changes !== 1) throw Error(denied);
    store.run("UPDATE sessions SET pairing_hash=NULL WHERE id=?", worker);
    if (table === installed) {
      store.event(
        target.owner,
        target.task_id,
        attempt,
        "cloud_approved",
        "Approved remote Worker",
      );
      store.run(
        "UPDATE temp.cloud_grants SET generation=last_insert_rowid() WHERE attempt=?",
        attempt,
      );
    }
    return { attemptId: attempt, expires };
  });
}

export function workerAuth(store: Store, table: Table = "pilot_grants") {
  // The key deliberately lives for one adapter process. A restart requires fresh approval.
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
        store.run(`DELETE FROM ${table} WHERE expires<=?`, now);
        const pending = store.one<{ n: number }>(
          `SELECT count(*) n FROM ${table} WHERE attempt IS NULL`,
        );
        if (!pending || pending.n >= 64) throw Error(denied);
        const challenge = randomUUID();
        const proof = randomBytes(24).toString("hex");
        store.run(
          `INSERT INTO ${table}(challenge,session_hash,proof_hash,expires) VALUES(?,?,?,?)`,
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
          `SELECT a.worker FROM ${table} g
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
        if (!row || store.isLocalWorker(row.worker)) throw Error(denied);
        return row.worker;
      };
    },
  };
}

export function installedGrants(
  store: Store,
  reviewer: string,
  current: () => boolean,
) {
  const grants = workerAuth(store, installed);
  function check() {
    if (!current()) throw Error("Cloud gateway unavailable.");
  }
  return {
    register(id: unknown) {
      check();
      return grants.register(id);
    },
    identity(id: unknown, proof: string) {
      const identity = grants.identity(id, proof);
      return (attempt: number) => {
        check();
        if (
          !store.db.isTransaction ||
          !store.one(
            `SELECT 1 FROM temp.cloud_grants WHERE attempt=?
          AND generation=(SELECT max(id) FROM events WHERE attempt_id=? AND kind IN ('cloud_approved','cloud_revoked'))`,
            attempt,
            attempt,
          )
        )
          throw Error(denied);
        return identity(attempt);
      };
    },
    approve(worker: string, attempt: number, challenge: string) {
      check();
      return approve(store, reviewer, worker, attempt, challenge, installed);
    },
    revoke(attempt: number) {
      return store.transaction(() => {
        const row = store.one<{ owner: string; task_id: number }>(
          `SELECT t.owner,a.task_id FROM attempts a
          JOIN tasks t ON t.id=a.task_id JOIN temp.cloud_grants g ON g.attempt=a.id
          WHERE a.id=? AND t.reviewer=? AND g.generation=(SELECT max(id) FROM events
          WHERE attempt_id=a.id AND kind IN ('cloud_approved','cloud_revoked'))`,
          attempt,
          reviewer,
        );
        if (!row) throw Error(denied);
        store.run("DELETE FROM temp.cloud_grants WHERE attempt=?", attempt);
        store.event(
          row.owner,
          row.task_id,
          attempt,
          "cloud_revoked",
          "Revoked remote Worker",
        );
        return { revoked: attempt };
      });
    },
  };
}
