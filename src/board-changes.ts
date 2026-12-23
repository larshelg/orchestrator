import { type FSWatcher, statSync, watch } from "node:fs";
import type { Database } from "./database.js";

// One recovery check for a known assignment or claim. Progress cannot extend it.
export const attemptCheckMs = 60_000;

// On macOS a directory notification may wait until the writer closes.
// Watch this connection's WAL directly. Reopen the watch with the board.
export function observeBoard(
  store: Database,
  changed: () => void,
  unavailable: (reason: string) => void,
  open = watch,
) {
  const file = store.db.location();
  if (!file) throw Error("Expected a file-backed board.");
  const wal = `${file}-wal`;
  function walIdentity() {
    const { dev, ino } = statSync(wal, { bigint: true });
    return `${dev}:${ino}`;
  }
  function version() {
    const row = store.one<{ data_version: number }>("PRAGMA data_version");
    if (!row) throw Error("Missing SQLite data version.");
    return row.data_version;
  }
  function settledVersion() {
    // A writer can still roll back. Try the lock without blocking the host
    // and restore its timeout before returning, including on SQLITE_BUSY.
    const prior = store.one<{ timeout: number }>("PRAGMA busy_timeout");
    if (!prior) throw Error("Missing SQLite busy timeout.");
    store.db.exec("PRAGMA busy_timeout=0");
    try {
      return store.transaction(version);
    } finally {
      store.db.exec(`PRAGMA busy_timeout=${prior.timeout}`);
    }
  }
  let previous: number;
  let watcher: FSWatcher | undefined;
  let pending: NodeJS.Immediate | undefined;
  let retry: NodeJS.Timeout | undefined;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    clearImmediate(pending);
    clearTimeout(retry);
    watcher?.close();
  }
  function fail(reason: string) {
    if (stopped) return;
    stop();
    unavailable(reason);
  }
  function check(delay = 8) {
    pending = undefined;
    retry = undefined;
    if (stopped || !store.db.isOpen) return stop();
    let next: number;
    try {
      next = settledVersion();
    } catch (error) {
      // Bound contention retries to this hint, with no periodic board checks.
      const code =
        error instanceof Error &&
        "errcode" in error &&
        typeof error.errcode === "number"
          ? error.errcode
          : undefined;
      if (code !== undefined && (code & 255) === 5 && delay <= 2048) {
        retry = setTimeout(() => check(delay * 2), delay).unref();
        return;
      }
      return fail(code === undefined ? "SQLite unavailable" : `SQLite ${code}`);
    }
    if (next === previous) return;
    previous = next;
    changed();
  }
  try {
    previous = version();
    const initial = walIdentity();
    watcher = open(wal, { persistent: false }, (event) => {
      if (stopped) return;
      // macOS also reports "rename" when SQLite reuses existing WAL pages.
      if (event === "rename") {
        try {
          if (walIdentity() !== initial) return fail("WAL replaced");
        } catch {
          return fail("WAL inaccessible");
        }
      }
      if (!pending && !retry) pending = setImmediate(check);
    });
    watcher.on("error", () => fail("watch error"));
    watcher.on("close", () => fail("watch closed"));
    // A watch opened inside an I/O callback can miss writes through the
    // first immediate on macOS. Recheck once after a full event loop turn.
    pending = setImmediate(() => {
      pending = setImmediate(check);
    });
  } catch {
    fail("watch startup");
  }
  return stop;
}
