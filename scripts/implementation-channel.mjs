// Experiment 12 only. One trusted operator, one grant and one request per
// disposable board. No server imports this adapter or installs its triggers.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { Store } from "../dist/store.js";
import {
  checkDestination,
  digest,
  readOwned,
  source,
  validatePaths,
} from "../dist/workspace-files.js";

const scope = z.strictObject({
  repository: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  base: z.string().regex(/^[a-f0-9]{40}$/),
  paths: z.array(z.string().max(400)).min(1).max(2),
  check: z.tuple([
    z.literal("node"),
    z.literal("--test"),
    z
      .string()
      .max(400)
      .regex(/\.test\.mjs$/),
  ]),
  application: z.literal("source"),
});
const envelope = {
  version: z.literal(1),
  kind: z.literal("implementation"),
  id: z.uuid(),
};
const submission = scope.extend({
  ...envelope,
  op: z.literal("submit"),
  objective: z.string().min(1).max(1200).regex(/\S/),
});
const message = z.discriminatedUnion("op", [
  submission,
  z.strictObject({ ...envelope, op: z.literal("status") }),
]);
const denied = { state: "unavailable" };
const attention = { state: "needs_attention" };

export function requireScope(ok) {
  if (!ok) throw Error("Implementation request requires inspection.");
}

// Only the fixture operator can install or revoke a grant. The application
// switch is separate from permission to submit, assign and verify.
export function grant(db, reviewer, key, allowed) {
  const policy = scope.parse(allowed);
  const { root, base, tree } = source(db.workspaces.root, false);
  const files = [...policy.paths, policy.check[2]];
  validatePaths(files);
  requireScope(base === policy.base && !policy.check[2].startsWith("-"));
  const before = checkDestination(
    { root, base, tree },
    files.map((path) => ({ path })),
  );
  requireScope(before.every((file) => file.content !== null));
  db.transaction(() => {
    db.coordinator(reviewer);
    requireScope(!db.one("SELECT 1 FROM tasks"));
    db.db.exec(`CREATE TABLE implementation_grant(
      singleton INTEGER PRIMARY KEY CHECK(singleton=1),
      requester TEXT NOT NULL, reviewer TEXT NOT NULL REFERENCES sessions(id),
      board TEXT NOT NULL, root TEXT NOT NULL, tree TEXT NOT NULL, scope TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0, allow_apply INTEGER NOT NULL DEFAULT 0,
      request TEXT, payload TEXT, worker TEXT,
      supervisor TEXT, scheduled INTEGER NOT NULL DEFAULT 0, allocating INTEGER NOT NULL DEFAULT 0,
      task INTEGER REFERENCES tasks(id), attempt INTEGER REFERENCES attempts(id),
      publishing INTEGER REFERENCES integrations(id), approved_digest TEXT,
      permit INTEGER NOT NULL DEFAULT 0, receipt INTEGER REFERENCES events(id)
    );
    CREATE TRIGGER implementation_apply BEFORE UPDATE OF applied ON integrations
      WHEN NOT EXISTS(SELECT 1 FROM implementation_grant WHERE permit=1 AND revoked=0
        AND allow_apply=1 AND publishing=NEW.id AND approved_digest=NEW.digest
        AND reviewer=NEW.reviewer AND receipt IS NULL)
      BEGIN SELECT RAISE(ABORT,'Missing implementation application permit'); END;`);
    for (const [name, action, attempt] of [
      ["delivery", "INSERT ON desktop_sends", "NEW.attempt_id"],
      ["claim", "UPDATE OF started_at ON attempts", "NEW.id"],
      ["submission", "INSERT ON submissions", "NEW.attempt_id"],
    ]) {
      db.db.exec(`CREATE TRIGGER implementation_${name} BEFORE ${action}
        WHEN NOT EXISTS(SELECT 1 FROM implementation_grant WHERE attempt=${attempt} AND revoked=0)
        BEGIN SELECT RAISE(ABORT,'Inactive implementation grant'); END;`);
    }
    db.run(
      `INSERT INTO implementation_grant(singleton,requester,reviewer,board,root,tree,scope)
      VALUES(1,?,?,?,?,?,?)`,
      digest(z.uuid().parse(key)),
      reviewer,
      db.db.location(),
      root,
      tree,
      JSON.stringify(policy),
    );
  });
}

export function allowApplication(db) {
  requireScope(
    db.run(
      "UPDATE implementation_grant SET allow_apply=1 WHERE revoked=0 AND publishing IS NULL",
    ).changes === 1,
  );
}
export function revoke(db) {
  db.run("UPDATE implementation_grant SET revoked=1,allow_apply=0");
}

export function current(db, row) {
  requireScope(row && !row.revoked && db.db.location() === row.board);
  db.coordinator(row.reviewer);
  const policy = scope.parse(JSON.parse(row.scope));
  const base = { root: row.root, base: policy.base, tree: row.tree };
  const paths = [policy.check[2]];
  if (!row.publishing) paths.push(...policy.paths);
  checkDestination(
    base,
    paths.map((path) => ({ path })),
  );
  return policy;
}

export function criteria(row, policy) {
  // Free-form text is a proposal. Only operator-owned fields select files
  // or a command. The Worker sees both through the ordinary claim.
  return JSON.stringify({
    objective: submission.parse(JSON.parse(row.payload)).objective,
    paths: policy.paths,
    check: policy.check,
  });
}

// Join the actual review and managed workspace. Never infer an assignment
// from its title, a report body or the number of attempts on the board.
export function assignment(db, row, policy) {
  const item = db.one(
    `SELECT t.state, a.outcome, m.decision, m.acknowledged_at,
      w.retired, s.digest, s.patch, d.state AS delivery
    FROM tasks t JOIN attempts a ON t.attempt_id=a.id AND a.task_id=t.id
    JOIN workspaces w ON w.attempt_id=a.id AND w.kind='local_worktree'
    LEFT JOIN submissions s ON s.attempt_id=a.id AND s.final=1
    LEFT JOIN messages m ON m.attempt_id=a.id AND m.kind='completed'
      AND m.recipient=t.reviewer AND m.sender=a.worker
    LEFT JOIN desktop_sends d ON d.attempt_id=a.id AND d.purpose='assignment'
    WHERE t.id=? AND a.id=? AND a.worker=? AND t.owner=? AND t.reviewer=t.owner
      AND t.objective_id IS NULL AND t.criteria=? AND w.root=? AND w.base=? AND w.tree=? AND w.paths=?`,
    row.task,
    row.attempt,
    row.worker,
    row.reviewer,
    criteria(row, policy),
    row.root,
    policy.base,
    row.tree,
    JSON.stringify(policy.paths),
  );
  requireScope(item);
  return item;
}

export function reviewed(db, row, integrationId, hash, policy, item) {
  requireScope(
    item.state === "done" &&
      item.outcome === "completed" &&
      item.decision === "accept" &&
      item.acknowledged_at !== null &&
      item.digest === hash &&
      digest(item.patch) === hash,
  );
  const candidate = db.one(
    `SELECT verification,applied,retired FROM integrations
    WHERE id=? AND reviewer=? AND inputs=? AND digest=? AND patch=?`,
    integrationId,
    row.reviewer,
    JSON.stringify([row.attempt]),
    hash,
    item.patch,
  );
  requireScope(candidate && db.workspaces.verified(integrationId));
  const proof = z
    .object({
      version: z.literal(1),
      commandDigest: z.string(),
      backend: z.literal("host"),
      profile: z.literal("node-test"),
      result: z.literal("passed"),
      exitCode: z.literal(0),
      cleanup: z.literal("confirmed"),
    })
    .parse(JSON.parse(candidate.verification));
  const command = digest(
    JSON.stringify({
      backend: "host",
      name: "node-test",
      tests: [policy.check[2]],
    }),
  );
  requireScope(proof.commandDigest === command);
  const changes = z
    .array(z.strictObject({ path: z.string(), content: z.string() }))
    .parse(JSON.parse(item.patch));
  requireScope(
    changes.length === policy.paths.length &&
      policy.paths.every((path) =>
        changes.some((change) => change.path === path),
      ),
  );
  return { candidate, proof, changes };
}

export function project(db, row) {
  const policy = current(db, row);
  if (!row.task && !row.attempt)
    return row.allocating ? attention : { state: "submitted" };
  const item = assignment(db, row, policy);
  if (!row.publishing) {
    if (item.retired !== null) return attention;
    if (
      item.state === "assigned" &&
      ["uncertain", "sending"].includes(item.delivery)
    )
      return attention;
    if (["assigned", "running"].includes(item.state))
      return { state: "in_progress" };
    if (item.state === "review" && item.outcome === "completed")
      return { state: "awaiting_review" };
    if (item.state === "done") {
      const pending = db.one(
        `SELECT id FROM integrations WHERE reviewer=? AND inputs=? AND digest=?
        AND retired IS NULL AND applied IS NULL`,
        row.reviewer,
        JSON.stringify([row.attempt]),
        item.digest,
      );
      requireScope(pending);
      reviewed(db, row, pending.id, item.digest, policy, item);
      return {
        state: row.allow_apply
          ? "awaiting_application"
          : "awaiting_authorization",
      };
    }
    return attention;
  }
  const { publishing: id, approved_digest: hash } = row;
  const { candidate, proof, changes } = reviewed(
    db,
    row,
    id,
    hash,
    policy,
    item,
  );
  requireScope(
    row.allow_apply &&
      candidate.applied !== null &&
      db.one(
        "SELECT 1 FROM events WHERE id=? AND owner=? AND kind='applied' AND detail=?",
        row.receipt,
        row.reviewer,
        `${id} ${hash}`,
      ),
  );
  requireScope(
    changes.every(
      (change) =>
        readOwned(row.root, change.path, policy.paths) === change.content,
    ),
  );
  const files = changes.map(({ path, content }) => ({
    path,
    sha256: digest(content),
  }));
  return {
    state: "applied",
    evidence: {
      base: policy.base,
      attemptId: row.attempt,
      integrationId: id,
      digest: hash,
      check: policy.check,
      result: proof.result,
      receipt: row.receipt,
      ...(files.length === 1 ? { file: files[0] } : { files }),
    },
  };
}

export function handle(db, key, input) {
  const parsed = message.safeParse(input);
  if (!parsed.success) return denied;
  const msg = parsed.data;
  const requester = digest(key);
  const payload = JSON.stringify(msg);
  if (msg.op === "submit") {
    const { repository, base, paths, check, application } = msg;
    // Compare and reserve in one statement. Never keep a write lock while
    // reading Git or checking evidence on reconnect.
    db.run(
      `UPDATE implementation_grant SET request=?,payload=?
      WHERE requester=? AND board=? AND revoked=0 AND request IS NULL AND scope=?`,
      msg.id,
      payload,
      requester,
      db.db.location(),
      JSON.stringify({ repository, base, paths, check, application }),
    );
  }
  return db.transaction(() => {
    const row = db.one(
      "SELECT * FROM implementation_grant WHERE requester=? AND request=? AND board=?",
      requester,
      msg.id,
      db.db.location(),
    );
    if (!row || (msg.op === "submit" && row.payload !== payload)) return denied;
    try {
      return project(db, row);
    } catch {
      return attention;
    }
  }, true);
}

// A trusted launcher binds a private one-shot stdio connection. Drop stdout
// to simulate a disconnect after writing stdin. A retry opens a fresh Store.
export function request(path, key, input, disconnect = false) {
  const output = execFileSync(
    process.execPath,
    [fileURLToPath(import.meta.url)],
    {
      env: { PATH: process.env.PATH, COORDINATOR_DB: path, PILOT_KEY: key },
      input: JSON.stringify(input),
      stdio: ["pipe", disconnect ? "ignore" : "pipe", "pipe"],
      encoding: "utf8",
    },
  );
  if (!disconnect) return JSON.parse(output);
}
if (import.meta.main) {
  const { COORDINATOR_DB: path, PILOT_KEY: key } = process.env;
  requireScope(path && key);
  delete process.env.PILOT_KEY;
  const db = new Store(path, Date.now, "", "existing");
  try {
    console.log(
      JSON.stringify(handle(db, key, JSON.parse(readFileSync(0, "utf8")))),
    );
  } finally {
    db.db.close();
  }
}
