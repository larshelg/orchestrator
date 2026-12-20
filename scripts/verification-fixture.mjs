import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../dist/store.js";

// All scripts are committed test literals. Never pass a user repository.
export function verificationFixture() {
  const dir = mkdtempSync(join(tmpdir(), "coord-verify-")),
    root = join(dir, "project"),
    board = join(dir, "fixture.sqlite");
  const owner = randomUUID(),
    db = new Store(board, Date.now, root),
    ws = db.workspaces;
  mkdirSync(root);
  const marker = join(dir, "ready");
  const canary = join(dir, "host-only");
  writeFileSync(canary, randomUUID());
  writeFileSync(join(root, "answer"), "0");
  const scripts = {
    pass: `import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
assert.equal(readFileSync("answer","utf8"),"42");
for(const name of ["COORDINATOR_DB","CODEX_THREAD_ID","OPENAI_API_KEY","SSH_AUTH_SOCK","VERIFY_CANARY","NODE_OPTIONS","COORDINATOR_VERIFY_HOME"])
 assert.equal(process.env[name],undefined);
console.log("private-check-stdout");
console.error("private-check-stderr");`,
    "@demo vm a": 'throw Error("glob selected the wrong test");',
    "@demo vm [ab]": `import assert from "node:assert/strict";
import {existsSync,writeFileSync} from "node:fs";
assert.equal(process.platform,"linux");
assert(!existsSync(${JSON.stringify(canary)}));
assert(!existsSync("/tmp/previous"));
writeFileSync("/tmp/previous","sentinel");
await import("./pass.test.mjs");`,
    fail: 'console.error("private-check-error");process.exit(7);',
    overflow: 'process.stderr.write("a".repeat(300000));',
    mutate:
      'import {writeFileSync} from "node:fs";writeFileSync("answer","forged");',
    hanging: `import {spawn} from "node:child_process";
import {writeFileSync} from "node:fs";
const child=spawn(process.execPath,["-e","setTimeout(()=>{},30000)"]);
if(process.platform!=="linux"||process.getuid()!==1000 || !process.cwd().startsWith("/home/node/"))writeFileSync(${JSON.stringify(marker)},String(child.pid));
setInterval(()=>{},1000);`,
    slow: "await new Promise(r=>setTimeout(r,300));",
  };
  for (const [name, source] of Object.entries(scripts))
    writeFileSync(join(root, `${name}.test.mjs`), source);
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      private: true,
      scripts: { check: "node --test pass.test.mjs" },
    }),
  );
  db.register(owner, undefined, "Owner");
  const worker = randomUUID();
  const task = db.create(owner, "Answer", "42");
  const { attemptId } = db.assign(owner, task.taskId, worker, "Worker");
  const work = ws.prepare(owner, {
    attemptId,
    kind: "isolated_directory",
    paths: ["answer"],
  });
  db.claim(worker, attemptId);
  writeFileSync(join(work.directory, "answer"), "42");
  ws.capture(worker, attemptId, true);
  const report = db.finish(worker, attemptId, "completed", "done", "checked");
  db.acknowledge(owner, report.messageId, "accept", "ok");
  const candidate = ws.integrate(owner, [attemptId]);
  const { integrationId: id, digest } = candidate;
  function verify(name, options = {}) {
    return ws.verify(owner, id, {
      command: ["node", "--test", `${name}.test.mjs`],
      ...options,
    });
  }
  const apply = () => ws.apply(owner, id, digest);
  function blocked() {
    assert.equal(ws.describe(owner, id).verification, null);
    assert.throws(apply, /Verified/);
    assert.equal(readFileSync(join(root, "answer"), "utf8"), "0");
  }
  function close() {
    db.db.close();
    for (const p of [work.directory, candidate.directory, dir])
      rmSync(p, { recursive: true, force: true });
  }
  return {
    dir,
    db,
    owner,
    worker,
    ws,
    root,
    board,
    marker,
    attemptId,
    candidate,
    id,
    digest,
    verify,
    apply,
    blocked,
    close,
  };
}
