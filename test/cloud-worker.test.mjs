import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fingerprint, prompt, verifyStamp } from "../scripts/cloud-worker.mjs";

test("a missing stamp or any dependency input change invalidates cloud readiness", (t) => {
  const root = mkdtempSync(join(tmpdir(), "coordinator-ready-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = ["package.json", "pnpm-workspace.yaml", "pnpm-lock.yaml"];
  for (const file of files) writeFileSync(join(root, file), file);
  const path = join(root, "stamp");
  const expected = fingerprint(root);
  assert.throws(() => verifyStamp(expected, path), /Missing or stale/);
  writeFileSync(path, expected);
  verifyStamp(expected, path);
  for (const file of files) {
    writeFileSync(join(root, file), "changed");
    assert.throws(
      () => verifyStamp(fingerprint(root), path),
      /Missing or stale/,
    );
    writeFileSync(join(root, file), file);
  }
});

test("cloud launch limits read-only instructions to the first turn and binds later edits", () => {
  const message = prompt("test/new-case.test.mjs", "abc", "def");
  assert.match(message, /Only this first turn is read-only/);
  assert.ok(message.includes("/workspace/orchestrator"));
  assert.match(message, /assignment, reviewer approval and a successful claim/);
  assert.match(message, /edit only test\/new-case\.test\.mjs/);
  assert.match(message, /pnpm check/);
  assert.match(message, /commit abc and tree def/);
});

test("cloud launch rejects broad, existing and ambiguous edit paths", () => {
  for (const path of [
    "test/cloud-worker.test.mjs",
    "test/*.test.mjs",
    "test/../src/a.test.mjs",
    "/test/a.test.mjs",
    "test/a\nextra.test.mjs",
    "test/a.test.mjs README.md",
  ]) {
    assert.throws(() => prompt(path, "abc", "def"), /Expected one new test/);
  }
});
