import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { verificationFixture } from "../scripts/verification-fixture.mjs";
import { budget, requireCleanup } from "../dist/verification-process.js";
import { digest } from "../dist/workspace-files.js";

function fixture(t) {
  const f = verificationFixture();
  t.after(f.close);
  return f;
}
const receipt = z.object({
  version: z.literal(1),
  run: z.int().positive(),
  integrationId: z.int(),
  base: z.string(),
  tree: z.string(),
  candidate: z.string(),
  inputs: z.array(z.object({ attemptId: z.int(), digest: z.string() })),
  commandDigest: z.string().length(64),
  profile: z.string(),
  backend: z.literal("host"),
  durationMs: z.int().positive(),
  exitCode: z.literal(0),
  result: z.literal("passed"),
  cleanup: z.literal("confirmed"),
  tools: z.object({ node: z.string() }),
  outputBytes: z.int().positive(),
});
test("CLI drops credentials, arguments and command output and only records a bound pass", (t) => {
  const f = fixture(t);
  const invoke = (...args) =>
    execFileSync(
      process.execPath,
      ["dist/cli.mjs", "verify-integration", String(f.id), ...args],
      {
        encoding: "utf8",
        stdio: "pipe",
        env: {
          ...process.env,
          COORDINATOR_DB: f.board,
          COORDINATOR_WORKSPACE_ROOT: f.root,
          CODEX_THREAD_ID: f.owner,
          VERIFY_CANARY: "test-credential",
          OPENAI_API_KEY: "test-credential",
          SSH_AUTH_SOCK: "test-credential",
        },
      },
    );
  const out = invoke("--", "node", "--test", "pass.test.mjs");
  const stored = f.ws.describe(f.owner, f.id).verification;
  const info = receipt.parse(JSON.parse(stored));
  assert.equal(info.integrationId, f.id);
  assert.equal(info.inputs[0].attemptId, f.attemptId);
  assert.equal(info.candidate, f.digest);
  assert.equal(info.tools.node, process.versions.node);
  assert.equal(info.base, f.ws.inspect(f.owner, f.attemptId).base);
  assert.equal(info.profile, "node-test");
  assert.doesNotMatch(out, /pass\.test|private-check|test-credential/);
  assert.throws(() => invoke("--", "node", "-e", "private-argument"), /policy/);
  f.blocked();
  assert.doesNotMatch(
    JSON.stringify(f.db.all("SELECT * FROM events")),
    /private-argument|private-check|test-credential/,
  );
  assert.throws(() => invoke("--vm", "--", "pnpm", "check"), /policy/);
  f.blocked();
});
test("independent checks, forged evidence, replay and re-verification", async (t) => {
  const f = fixture(t);
  const one = await f.verify("pass");
  await assert.rejects(f.ws.verify(f.worker, f.id, { command: [] }), /outside/);
  assert.equal(f.ws.describe(f.owner, f.id).verification, one.verification);
  const two = await f.verify("pass");
  assert.notEqual(one.verification, two.verification);
  assert.equal(
    receipt.parse(JSON.parse(one.verification)).commandDigest,
    receipt.parse(JSON.parse(two.verification)).commandDigest,
  );
  for (const fake of [
    "legacy pass",
    one.verification,
    two.verification.replace("node-test", "fake"),
  ]) {
    f.db.run("UPDATE integrations SET verification=? WHERE id=?", fake, f.id);
    f.blocked();
  }
  await f.verify("pass");
  writeFileSync(join(f.candidate.directory, "answer"), "edited");
  assert.throws(f.apply, /changed/);
  assert.equal(readFileSync(join(f.root, "answer"), "utf8"), "0");
});
test("failure, output cap, unsupported policy and mutation clear any prior pass", async (t) => {
  const f = fixture(t);
  await f.verify("pass");
  for (const [name, options, reason] of [
    ["fail", {}, /exit/],
    ["overflow", {}, /output/],
    ["pass", { command: ["sh", "-c", "exit 0"] }, /policy/],
    ["pass", { command: ["node", "--test", "../pass.test.mjs"] }, /policy/],
    ["pass", { backend: "invalid" }, /policy/],
    ["mutate", {}, /changed/],
  ]) {
    await assert.rejects(f.verify(name, options), reason);
    f.blocked();
  }
  assert.doesNotMatch(
    JSON.stringify(f.db.all("SELECT * FROM events")),
    /private-check/,
  );
});
test("a missing VM runtime cannot switch the command to the host", async (t) => {
  const f = fixture(t);
  const old = process.env.COORDINATOR_VERIFY_HOME;
  try {
    process.env.COORDINATOR_VERIFY_HOME = join(f.dir, "unavailable");
    await assert.rejects(f.verify("mutate", { backend: "vm" }), /policy/);
    f.blocked();
    assert.equal(
      readFileSync(join(f.candidate.directory, "answer"), "utf8"),
      "42",
    );
  } finally {
    if (old === undefined) delete process.env.COORDINATOR_VERIFY_HOME;
    else process.env.COORDINATOR_VERIFY_HOME = old;
  }
});
test("newer failed check fences an older success without holding the board lock", async (t) => {
  const f = fixture(t);
  const older = f.verify("slow");
  await assert.rejects(f.verify("fail"), /exit/);
  await assert.rejects(older, /changed/);
  f.blocked();
});
test("changed final submission during execution and after a pass invalidates the binding", async (t) => {
  for (const during of [true, false]) {
    const f = fixture(t);
    const running = f.verify("slow");
    if (!during) await running;
    const patch = JSON.stringify([{ path: "answer", content: "other" }]);
    f.db.run(
      "UPDATE submissions SET digest=?,patch=? WHERE attempt_id=?",
      digest(patch),
      patch,
      f.attemptId,
    );
    if (during) await assert.rejects(running, /changed/);
    f.blocked();
  }
});
test("a late timer cannot authorize a pass and cleanup failures are sanitized", (t) => {
  const time = budget(undefined, 1000);
  t.mock.method(Date, "now", () => Number.MAX_SAFE_INTEGER);
  assert.throws(time.check, /timeout/);
  assert.throws(
    () =>
      requireCleanup(() => {
        throw Error("private");
      }),
    /^Error: Verification failed: cleanup/,
  );
});
for (const reason of ["cancelled", "timeout"]) {
  test(`a hanging child is gone after ${reason} and cannot earn a receipt`, async (t) => {
    const f = fixture(t);
    const stop = new AbortController();
    const run = f.verify("hanging", {
      signal: stop.signal,
      timeoutMs: reason === "timeout" ? 2500 : 10000,
    });
    const rejected = assert.rejects(run, new RegExp(reason));
    for (let i = 0; i < 200 && !existsSync(f.marker); i++) await delay(20);
    if (reason === "cancelled") stop.abort();
    await rejected;
    const pid = Number(readFileSync(f.marker, "utf8"));
    assert(pid > 0);
    assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
    f.blocked();
  });
}
test("pinned pnpm check works with a temporary home", async (t) => {
  const f = fixture(t);
  const checked = await f.verify("pass", { command: ["pnpm", "check"] });
  assert.match(checked.verification, /"pnpm":"11.25.0"/);
  assert(f.apply().applied);
});

test("the VM watchdog bounds even a supervisor with a stalled event loop", async () => {
  const { spawn } = await import("node:child_process");
  const { once } = await import("node:events");
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import {vmWatchdog} from "./dist/verification-process.js";
    vmWatchdog(150);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,4000);
    process.exit(1);
  `,
    ],
    { stdio: "ignore", timeout: 6000 },
  );
  assert.deepEqual(await once(child, "exit"), [null, "SIGKILL"]);
});
