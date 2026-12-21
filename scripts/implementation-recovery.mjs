// One reviewer per disposable board. Rebuild its recovery view from committed
// facts on each read. No acknowledgment, release of reservations or replay.
import { z } from "zod";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { digest, git, readOwned } from "../dist/workspace-files.js";
import { project, requireScope } from "./implementation-channel.mjs";

export function publicationHold(root) {
  return join(
    git(root, "rev-parse", "--absolute-git-dir").trim(),
    "coordinator-pilot-publish.lock",
  );
}

function publication(db, row) {
  const { publishing, approved_digest, receipt } = row;
  const evidence = {
    integrationId: publishing,
    digest: approved_digest,
    receipt,
    destinationHeld: existsSync(publicationHold(row.root)),
  };
  const hold = {
    ...evidence,
    state: "unknown",
    action:
      "Stop publishers and reconcile the source, verification and receipt with the owner. Do not replay.",
  };
  try {
    const item = db.one(
      "SELECT patch FROM integrations WHERE id=? AND reviewer=?",
      publishing,
      row.reviewer,
    );
    requireScope(item && digest(item.patch) === approved_digest);
    const { paths, base } = JSON.parse(row.scope);
    const files = z
      .array(z.strictObject({ path: z.string(), content: z.string() }))
      .parse(JSON.parse(item.patch))
      .map(({ path, content }) => {
        const before = digest(git(row.root, "show", `${base}:${path}`));
        const expected = digest(content);
        const actual = readOwned(row.root, path, paths);
        const observed = actual === null ? null : digest(actual);
        return {
          path,
          before,
          expected,
          observed,
          match:
            observed === expected
              ? "reviewed"
              : observed === before
                ? "baseline"
                : "other",
        };
      });
    hold.files = files;
    if (new Set(files.map((file) => file.match)).size > 1) hold.state = "mixed";
    if (project(db, row).state === "applied")
      return {
        ...evidence,
        files,
        state: "applied",
        action: evidence.destinationHeld
          ? "Confirm the publisher stopped and inspect the remaining hold. Do not apply again."
          : "Keep the committed result. Do not apply again.",
      };
  } catch {
    /* A changed destination or unverifiable receipt stays on hold. */
  }
  return hold;
}

export function recovery(db, reviewer) {
  db.coordinator(reviewer);
  return db.transaction(() => {
    const row = db.one(
      "SELECT * FROM implementation_grant WHERE reviewer=?",
      reviewer,
    );
    requireScope(
      row?.request &&
        row.board === db.db.location() &&
        row.root === realpathSync(db.workspaces.root),
    );
    const ref = {
      reviewer,
      requestId: row.request,
      taskId: row.task,
      attemptId: row.attempt,
    };
    if (row.publishing) return { ...ref, ...publication(db, row) };
    if (existsSync(publicationHold(row.root)))
      return {
        ...ref,
        state: "unknown",
        action:
          "Inspect the destination hold with the owner before publishing.",
      };
    const attempt = row.attempt;
    const send = db.one(
      "SELECT generation,state FROM desktop_sends WHERE attempt_id=? AND purpose='assignment'",
      attempt,
    );
    const report = db.one(
      "SELECT id,kind,decision FROM messages WHERE attempt_id=? AND recipient=? AND sender=? AND kind IN ('completed','failed')",
      attempt,
      reviewer,
      row.worker,
    );
    const checkpoint = db.one(
      "SELECT digest,final FROM submissions WHERE attempt_id=? ORDER BY final DESC,rowid DESC LIMIT 1",
      attempt,
    );
    const worker =
      db.one(
        "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='pilot_worker'",
      ) &&
      db.one(
        "SELECT reserved,responded,stopped FROM pilot_worker WHERE attempt=?",
        attempt,
      );
    const result = (state, action) => ({
      ...ref,
      send,
      checkpoint,
      worker,
      report,
      state,
      action,
    });
    if (worker?.reserved && !worker.stopped)
      return result(
        "unknown",
        "Confirm writer shutdown before recovery. Keep the reservation.",
      );
    if (worker?.reserved && !worker.responded)
      return result(
        "unknown",
        "Inspect the checkpoint and reconcile provider usage. Keep the reservation.",
      );
    if (report)
      return result(
        report.kind,
        report.decision
          ? "Inspect the recorded decision."
          : "Review the report in your inbox.",
      );
    if (send && send.state !== "received")
      return result(
        "unknown",
        "Check queue history and claim evidence. Do not resend.",
      );
    if (row.revoked || row.allocating || attempt)
      return result(
        "unknown",
        "Confirm writer status and inspect the checkout before recovery.",
      );
    return result("pending", "Review the submitted request.");
  }, true);
}
