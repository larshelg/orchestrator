import { hasBoardSchema } from "./board-schema.js";
import { copyFileSync, lstatSync, mkdtempSync, chmodSync } from "node:fs";
import { dirname, join, isAbsolute } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { Database, schemaVersion } from "./database.js";

// A private, WAL-aware snapshot is always taken before rehearsal. Rehearsal
// and application use identical migrations, never a file swap under clients.
export async function upgradeBoard(
  path: string,
  from: number,
  apply: boolean,
  checkRelease: () => void,
) {
  if (
    !isAbsolute(path) ||
    !Number.isSafeInteger(from) ||
    from < 1 ||
    from >= schemaVersion
  )
    throw Error("Expected an absolute path and an older source schema.");
  checkRelease();
  const file = lstatSync(path, { bigint: true });
  if (!file.isFile()) throw Error("Expected a regular board file.");
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    const version = () =>
      source.prepare("PRAGMA data_version").get()?.data_version;
    const before = version();
    if (source.prepare("PRAGMA user_version").get()?.user_version !== from)
      throw Error("Unexpected upgrade source schema.");
    if (
      !hasBoardSchema(source, from) ||
      source.prepare("PRAGMA integrity_check").get()?.integrity_check !==
        "ok" ||
      source.prepare("PRAGMA foreign_key_check").get()
    )
      throw Error("Expected an intact Coordinator board.");
    const check = () => {
      checkRelease();
      const current = lstatSync(path, { bigint: true });
      if (
        current.dev !== file.dev ||
        current.ino !== file.ino ||
        version() !== before
      )
        throw Error("Board changed. Stop writers and start a fresh rehearsal.");
    };
    const dir = mkdtempSync(join(dirname(path), "board-upgrade-"));
    const original = join(dir, "backup.sqlite"),
      trial = join(dir, "rehearsal.sqlite");
    await backup(source, original);
    chmodSync(original, 0o600);
    // Keep the first snapshot untouched, even if the rehearsal is interrupted.
    const snapshot = new DatabaseSync(original, { readOnly: true });
    try {
      if (
        snapshot.prepare("PRAGMA integrity_check").get()?.integrity_check !==
        "ok"
      )
        throw Error("Invalid backup.");
      // The backup has finished and has no writers or pending WAL frames.
      copyFileSync(original, trial);
      chmodSync(trial, 0o600);
    } finally {
      snapshot.close();
    }
    const migrate = (target: string) => {
      const db = new Database(target, Date.now, { from, check });
      db.db.close();
    };
    check();
    migrate(trial);
    if (apply) migrate(path);
    return {
      from,
      to: schemaVersion,
      backup: original,
      rehearsal: trial,
      applied: apply,
    };
  } finally {
    source.close();
  }
}
