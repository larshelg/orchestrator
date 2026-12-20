import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { Store } from "../dist/store.js";

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), "coordinator-runtime-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("an open server detects a later build, then a fresh import clears the warning", (t) => {
  const root = workspace(t);
  const dir = join(root, "dist");
  mkdirSync(dir);
  copyFileSync("package.json", join(root, "package.json"));
  copyFileSync("dist/failures.js", join(dir, "failures.js"));
  copyFileSync("dist/runtime.js", join(dir, "runtime.mjs"));
  writeFileSync(join(dir, "build-id.txt"), "original");
  const versions = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import {writeFileSync} from "node:fs";
    import {runtimeInfo} from "./runtime.mjs";
    const first=runtimeInfo();
    writeFileSync("build-id.txt","next");
    const stale=runtimeInfo();
    const reloaded=(await import("./runtime.mjs?v=2")).runtimeInfo();
    console.log(JSON.stringify([first,stale,reloaded].map(s => s.failure?.code ?? s.reloadRequired)));
  `,
    ],
    { cwd: dir, env: { NODE_ENV: "production" }, encoding: "utf8" },
  );
  assert.deepEqual(JSON.parse(versions), [false, "STALE_BUILD", false]);
});

test("hook CLI ignores unrelated threads and turns worker stops into inspection notices", (t) => {
  const dbPath = join(workspace(t), "hook.db");
  const store = new Store(dbPath);
  t.after(() => store.db.close());
  const owner = randomUUID(),
    worker = randomUUID();
  store.register(owner, undefined, "Lead");
  const { taskId } = store.create(owner, "Test", "Check");
  const { attemptId } = store.assign(owner, taskId, worker, "Worker");
  store.claim(worker, attemptId);
  const sendHook = (payload) =>
    execFileSync(process.execPath, [resolve("dist/cli.js"), "stop-hook"], {
      input: JSON.stringify(payload),
      env: { COORDINATOR_DB: dbPath },
      stdio: "pipe",
    });
  const fire = (id, kind) =>
    sendHook({ hook_event_name: kind, session_id: id, turn_id: "example" });
  sendHook(null);
  sendHook({ hook_event_name: "Other" });
  sendHook({
    hook_event_name: "Stop",
    agent_id: "nested",
    session_id: worker,
    turn_id: "nested",
  });
  assert.throws(
    () => sendHook({ hook_event_name: "Stop", session_id: worker }),
    /INVALID_REQUEST/,
  );
  assert.equal(store.inbox(owner).length, 0);
  fire(randomUUID(), "Stop");
  fire(owner, "UserPromptSubmit");
  assert.ok(
    store.one("select busy_until from sessions where id=?", owner).busy_until,
  );
  fire(owner, "Stop");
  assert.equal(store.inbox(owner).length, 0);
  fire(worker, "Stop");
  fire(worker, "Stop");
  assert.deepEqual(
    store.inbox(owner).map((m) => m.kind),
    ["stopped"],
  );
  assert.equal(store.board(owner).tasks[0].state, "running");
});
