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
  assert.doesNotMatch(message, /git fetch|git switch/);
  assert.ok(message.includes("/workspace/orchestrator"));
  assert.match(message, /assignment, reviewer approval and a successful claim/);
  assert.match(message, /edit only test\/new-case\.test\.mjs/);
  assert.match(message, /pnpm check/);
  assert.match(message, /commit abc and tree def/);
});

test("refresh is limited to a known clean snapshot and the exact published target", () => {
  const path = "test/new-case.test.mjs";
  const old = "a".repeat(40);
  const message = prompt(path, "target", "tree-id", old);
  assert.ok(message.includes(`require HEAD ${old} and an empty git status`));
  assert.ok(
    message.includes(
      "git fetch --no-tags https://github.com/larshelg/orchestrator.git target",
    ),
  );
  assert.match(
    message,
    /FETCH_HEAD target and its tree tree-id .*clean status before git switch --detach target/,
  );
  for (const invalid of ["", "main", "abc", `${old} extra`]) {
    assert.throws(() => prompt(path, "target", "tree-id", invalid), /full SHA/);
  }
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
