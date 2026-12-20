import assert from "node:assert/strict";
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pollDesktop } from "../../dist/desktop-delivery.js";

function crash() {
  process.kill(process.pid, "SIGKILL");
}
export function installFault(s, { fault }) {
  if (!fault) return;
  const exec = s.db.exec.bind(s.db);
  s.db.exec = (sql) => {
    if (sql === "COMMIT" && fault === "before") crash();
    // Coordinate a real contender at the BEGIN boundary before committing.
    if (sql === "COMMIT" && fault === "winner") {
      writeFileSync(join(process.env.HOME, "locked"), "");
      const deadline = Date.now() + 5000;
      while (!existsSync(join(process.env.HOME, "contender"))) {
        assert(Date.now() < deadline, "contender missed barrier");
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
    if (sql === "BEGIN IMMEDIATE" && fault === "contender")
      writeFileSync(join(process.env.HOME, "contender"), "");
    exec(sql);
    if (sql === "COMMIT" && fault === "after") crash();
  };
}
export async function simulateSend(s, target, { fault }) {
  const result = await pollDesktop(s, target, async (worker) => {
    appendFileSync(join(process.env.HOME, "effects"), `${worker}\n`);
    if (fault === "send") crash();
  });
  return result?.state ?? "skipped";
}
