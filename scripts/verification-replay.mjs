// Opt-in. Supply a private, prepared 0.8.7 runtime, never a live board.
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join, isAbsolute } from "node:path";
import { z } from "zod";
import { verificationFixture } from "./verification-fixture.mjs";

const home = process.env.COORDINATOR_VERIFY_HOME;
assert(home && isAbsolute(home));
const f = verificationFixture();
const options = { backend: "vm" };
const pending = join(home, "pending");
async function simulateCrash() {
  const supervisor = spawn(
    process.execPath,
    [
      "dist/cli.mjs",
      "verify-integration",
      String(f.id),
      "--vm",
      "--",
      "node",
      "--test",
      "hanging.test.mjs",
    ],
    {
      env: {
        ...process.env,
        COORDINATOR_DB: f.board,
        COORDINATOR_WORKSPACE_ROOT: f.root,
        CODEX_THREAD_ID: f.owner,
        TMPDIR: f.dir,
      },
      stdio: "ignore",
    },
  );
  const exited = once(supervisor, "exit");
  let name;
  try {
    for (let tries = 0; tries < 200; tries++) {
      if (existsSync(pending)) {
        const value = readFileSync(pending, "utf8");
        if (
          /^coord-[a-f0-9]{24}$/.test(value) &&
          existsSync(join(home, "m/sandboxes", value))
        ) {
          name = value;
          break;
        }
      }
      await delay(50);
    }
    assert(name, "Expected a disposable VM");
    await delay(1300);
    assert(existsSync(join(home, name, "files.json")));
  } finally {
    supervisor.kill("SIGKILL");
    await exited;
  }
  await delay(900);
  f.blocked();
  assert(existsSync(pending));
  check("dist/cli.mjs");
  assert(!existsSync(join(home, name)));
  assert(!existsSync(join(home, "m/sandboxes", name)));
  console.log("Lost supervisor recovered on the next verification");
}
function check(file) {
  const out = execFileSync(
    process.execPath,
    [
      file,
      "verify-integration",
      String(f.id),
      "--vm",
      "--",
      "node",
      "--test",
      "@demo vm [ab].test.mjs",
    ],
    {
      env: {
        ...process.env,
        VERIFY_CANARY: "secret",
        COORDINATOR_DB: f.board,
        COORDINATOR_WORKSPACE_ROOT: f.root,
        CODEX_THREAD_ID: f.owner,
      },
      encoding: "utf8",
      timeout: 45000,
      killSignal: "SIGKILL",
    },
  );
  assert.doesNotMatch(out, /private-check|secret/);
  const receipt = z
    .object({ verification: z.string() })
    .parse(JSON.parse(out)).verification;
  return z
    .object({
      run: z.int(),
      backend: z.literal("vm"),
      result: z.literal("passed"),
      candidate: z.literal(f.digest),
      cleanup: z.literal("confirmed"),
      durationMs: z.int(),
    })
    .parse(JSON.parse(receipt));
}
try {
  const first = check("dist/cli.js"),
    second = check("dist/cli.mjs");
  assert.notEqual(first.run, second.run);
  console.log("Independent passes (ms)", first.durationMs, second.durationMs);
  for (const [name, reason] of [
    ["fail", "exit"],
    ["overflow", "output"],
    ["mutate", "snapshot"],
    ["hanging", "timeout"],
  ]) {
    await assert.rejects(
      f.verify(name, {
        ...options,
        timeoutMs: name === "hanging" ? 3500 : 30000,
      }),
      new RegExp(reason),
    );
    f.blocked();
    assert(!existsSync(pending));
    console.log(name, reason, "blocked and removed");
  }
  const abort = new AbortController();
  const cancel = setTimeout(() => abort.abort(), 3000);
  try {
    await assert.rejects(
      f.verify("hanging", { ...options, signal: abort.signal }),
      /cancelled/,
    );
  } finally {
    clearTimeout(cancel);
  }
  f.blocked();
  assert(!existsSync(pending));
  console.log("Cancellation blocked and removed");
  writeFileSync(pending, "invalid fixture journal", {
    flag: "wx",
    mode: 0o600,
  });
  try {
    await assert.rejects(f.verify("pass", options), /cleanup/);
    f.blocked();
    assert.equal(readFileSync(pending, "utf8"), "invalid fixture journal");
    console.log("Uncertain cleanup blocked verification");
  } finally {
    unlinkSync(pending);
  }
  await simulateCrash();
  assert(f.apply().applied);
  assert.equal(readFileSync(join(f.root, "answer"), "utf8"), "42");
  assert(!existsSync(pending));
  console.log("Only the fresh receipt allowed application to the fixture");
} finally {
  f.close();
}
