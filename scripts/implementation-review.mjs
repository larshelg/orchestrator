// Experiment 12. Trusted Coordinator side, on an already prepared pilot board.
// All task, workspace, verification and publication rules remain in the Store.
import { publicationHold, recovery } from "./implementation-recovery.mjs";
import { realpathSync, writeFileSync, unlinkSync } from "node:fs";
import { z } from "zod";
import { digest } from "../dist/workspace-files.js";
import { Store } from "../dist/store.js";
import {
  assignment,
  criteria,
  current,
  requireScope,
  reviewed,
} from "./implementation-channel.mjs";

export const supervisorProof = (key, row) =>
  digest(
    JSON.stringify([
      z.uuid().parse(key),
      row.board,
      row.root,
      row.tree,
      row.scope,
      row.reviewer,
      row.request,
      row.payload,
      row.worker,
    ]),
  );

export class ImplementationBoard extends Store {
  #creating = false;
  #publication;
  #reviewer;

  constructor(path, root, reviewer) {
    requireScope(path && root && reviewer);
    super(path, Date.now, root, "existing");
    this.#reviewer = reviewer;
  }

  #bound(id) {
    const row = this.one(
      "SELECT * FROM implementation_grant WHERE reviewer=? AND request IS NOT NULL",
      this.#reviewer,
    );
    requireScope(
      row &&
        !row.revoked &&
        row.board === this.db.location() &&
        row.root === realpathSync(this.workspaces.root) &&
        (id === undefined || row.request === id),
    );
    return row;
  }

  recovery() {
    return recovery(this, this.#reviewer);
  }

  pending() {
    const row = this.#bound();
    // After allocation, route this reviewer's poll to the durable outcome
    // instead of presenting the original submission as new work.
    if (row.allocating || row.attempt) return { recovery: this.recovery() };
    current(this, row);
    return JSON.parse(row.payload);
  }

  // Like Experiment 8, interpose only on synchronous Store transactions.
  // Join create() to the allocator's transaction. A publication permit is
  // visible only inside the product apply transaction and dies on rollback.
  transaction(fn, readOnly = false) {
    if (this.#creating) {
      requireScope(this.db.isTransaction && !readOnly);
      return fn();
    }
    if (!this.#publication || readOnly) return super.transaction(fn, readOnly);
    const { id, integrationId, hash, verification } = this.#publication;
    return super.transaction(() => {
      const row = this.#bound(id);
      requireScope(
        row.allow_apply &&
          row.publishing === integrationId &&
          row.approved_digest === hash &&
          !row.receipt &&
          this.one(
            "SELECT 1 FROM integrations WHERE id=? AND verification=?",
            integrationId,
            verification,
          ),
      );
      this.run("UPDATE implementation_grant SET permit=1");
      const result = fn();
      const event = this.one(
        "SELECT id FROM events WHERE owner=? AND kind='applied' AND detail=? ORDER BY id DESC LIMIT 1",
        row.reviewer,
        `${integrationId} ${hash}`,
      );
      requireScope(event);
      this.run("UPDATE implementation_grant SET permit=0,receipt=?", event.id);
      return result;
    });
  }

  assignRequest(id, worker, supervisorKey) {
    z.uuid().parse(worker);
    const row = this.#bound(z.uuid().parse(id));
    const policy = current(this, row);
    if (row.attempt) {
      const item = assignment(this, row, policy);
      requireScope(
        row.worker === worker &&
          item.state === "assigned" &&
          item.retired === null,
      );
      return { taskId: row.task, attemptId: row.attempt };
    }
    if (row.supervisor) {
      // Stage 9.3. Git provisioning precedes the allocation transaction.
      // Reserve it once, including against the original manual adapter.
      requireScope(
        supervisorKey &&
          row.worker === worker &&
          row.supervisor === supervisorProof(supervisorKey, row) &&
          this.run(
            `UPDATE implementation_grant SET allocating=1
           WHERE supervisor=? AND revoked=0 AND allocating=0 AND attempt IS NULL`,
            row.supervisor,
          ).changes === 1,
      );
    }
    const plan = {
      kind: "local_worktree",
      base: policy.base,
      paths: policy.paths,
    };
    const { taskId, attemptId } = this.workspaces.allocate(
      row.reviewer,
      plan,
      () => {
        const fresh = this.#bound(id);
        requireScope(
          !fresh.task &&
            !fresh.attempt &&
            fresh.supervisor === row.supervisor &&
            fresh.payload === row.payload &&
            fresh.scope === row.scope,
        );
        let task;
        this.#creating = true;
        try {
          task = this.create(
            row.reviewer,
            "Implementation",
            criteria(row, policy),
          );
        } finally {
          this.#creating = false;
        }
        const assigned = this.assignInTransaction(
          row.reviewer,
          task.taskId,
          worker,
          "Implementation Worker",
        );
        this.run(
          "UPDATE implementation_grant SET task=?,attempt=?,worker=?",
          task.taskId,
          assigned.attemptId,
          worker,
        );
        return { ...task, attemptId: assigned.attemptId };
      },
    );
    return { taskId, attemptId };
  }

  async check(id, integrationId) {
    const row = this.#bound(z.uuid().parse(id));
    const policy = current(this, row);
    const item = assignment(this, row, policy);
    const candidate = this.workspaces.describe(row.reviewer, integrationId);
    requireScope(
      !row.publishing &&
        candidate.attemptIds.length === 1 &&
        candidate.attemptIds[0] === row.attempt &&
        item.digest === candidate.digest,
    );
    const result = await this.workspaces.verify(row.reviewer, integrationId, {
      command: policy.check,
      backend: "host",
    });
    current(this, this.#bound(id));
    return result;
  }

  publish(id, integrationId, hash) {
    const row = this.#bound(z.uuid().parse(id));
    const policy = current(this, row);
    const item = assignment(this, row, policy);
    const { candidate } = reviewed(
      this,
      row,
      integrationId,
      hash,
      policy,
      item,
    );
    requireScope(
      row.allow_apply &&
        !row.publishing &&
        candidate.applied === null &&
        candidate.retired === null,
    );
    // Separate boards cannot arbitrate through their own SQLite locks.
    // An exclusive marker in this checkout survives a killed publisher.
    const hold = publicationHold(row.root);
    writeFileSync(hold, JSON.stringify({ id, integrationId, hash }), {
      flag: "wx",
      mode: 0o600,
    });
    // Commit intent *before* touching the source. Even a kill before the first
    // byte leaves a hold. Only status may reconcile a completed publication.
    requireScope(
      this.run(
        `UPDATE implementation_grant SET publishing=?,approved_digest=?
      WHERE request=? AND revoked=0 AND allow_apply=1 AND publishing IS NULL`,
        integrationId,
        hash,
        id,
      ).changes === 1,
    );
    this.#publication = {
      id,
      integrationId,
      hash,
      verification: candidate.verification,
    };
    try {
      const result = this.workspaces.apply(row.reviewer, integrationId, hash);
      unlinkSync(hold);
      return result;
    } finally {
      this.#publication = undefined;
    }
  }
}

// The live rehearsal uses a wrapper fixing both paths. Thread identity comes
// from Desktop, never the implementation payload or a reviewer argument.
if (import.meta.main) {
  const { COORDINATOR_DB, COORDINATOR_WORKSPACE_ROOT, CODEX_THREAD_ID } =
    process.env;
  const board = new ImplementationBoard(
    COORDINATOR_DB,
    COORDINATOR_WORKSPACE_ROOT,
    CODEX_THREAD_ID,
  );
  try {
    const [op, id, target, hash] = process.argv.slice(2);
    if (op === "pending") console.log(JSON.stringify(board.pending()));
    else if (op === "recovery") console.log(JSON.stringify(board.recovery()));
    else if (op === "assign")
      console.log(JSON.stringify(board.assignRequest(id, target)));
    else if (op === "verify")
      console.log(JSON.stringify(await board.check(id, Number(target))));
    else if (op === "apply")
      console.log(JSON.stringify(board.publish(id, Number(target), hash)));
    else throw Error("Expected pending, recovery, assign, verify or apply.");
  } finally {
    board.db.close();
  }
}
