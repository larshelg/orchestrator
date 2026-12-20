import { lstatSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Store } from "./store.js";

export { approve, workerAuth as pilotAuth } from "./cloud-grants.js";

const file = "pilot.sqlite";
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
