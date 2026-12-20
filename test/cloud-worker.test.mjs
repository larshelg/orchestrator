import assert from "node:assert/strict";
import { test } from "node:test";
import { prompt } from "../scripts/cloud-worker.mjs";

test("cloud launch limits read-only instructions to the first turn and binds later edits", () => {
  const message = prompt("test/new-case.test.mjs", "abc", "def");
  assert.match(message, /Only this first turn is read-only/);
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
