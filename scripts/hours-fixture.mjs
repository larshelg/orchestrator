// Recreate the disposable Experiment 11 project from the recorded criteria.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { git } from "../dist/workspace-files.js";

export function hours(dir, pair = false) {
  const root = join(dir, "source");
  mkdirSync(root);
  writeFileSync(
    join(root, "duration.mjs"),
    `export function seconds(input) {
  if (typeof input !== "string" || !/^(0|[1-9][0-9]*)[sm]$/.test(input)) return null;
  const value = Number(input.slice(0, -1)) * (input.endsWith("m") ? 60 : 1);
  return Number.isSafeInteger(value) ? value : null;
}
`,
  );
  writeFileSync(
    join(root, "duration.test.mjs"),
    `import assert from "node:assert/strict";
import { test } from "node:test";
import { seconds } from "./duration.mjs";

test("seconds", () => {
  assert.equal(seconds("0s"), 0);
  assert.equal(seconds("24s"), 24);
  assert.equal(seconds("01s"), null);
});
test("minutes", () => {
  assert.equal(seconds("11m"), 660);
  assert.equal(seconds("1.5m"), null);
});
test("whole hours", () => {
  assert.equal(seconds("2h"), 7200);
  assert.equal(seconds("0h"), 0);
  assert.equal(seconds("01h"), null);
  assert.equal(seconds("2501999792984h"), null);
});
`,
  );
  if (pair) writeFileSync(join(root, "notes.txt"), "old\n");
  git(root, "init", "-q", "--object-format=sha1");
  git(root, "add", ".");
  git(
    root,
    "-c",
    "user.name=Trial",
    "-c",
    "user.email=trial@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "Duration fixture",
  );
  return {
    root,
    objective:
      "Extend seconds(input) to canonical whole hours (h) alongside s and m. Accept only unsigned decimal integers without leading zeroes except 0. Return null for invalid or non-string inputs and unsafe results. Run the approved tests and report stopped writers.",
    scope: {
      repository: "duration",
      base: git(root, "rev-parse", "HEAD").trim(),
      paths: pair ? ["duration.mjs", "notes.txt"] : ["duration.mjs"],
      check: ["node", "--test", "duration.test.mjs"],
      application: "source",
    },
  };
}

// Run separately on the inspected applied source, never in the Worker checkout.
export async function independentCheck(root) {
  const { seconds } = await import(
    pathToFileURL(join(root, "duration.mjs")).href
  );
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  let count = 0;
  for (const [unit, scale] of [
    ["s", 1n],
    ["m", 60n],
    ["h", 3600n],
  ]) {
    const limit = max / scale;
    for (const n of [
      ...Array.from({ length: 120 }, (_, i) => BigInt(i)),
      limit - 1n,
      limit,
      limit + 1n,
      max + 1n,
    ]) {
      const input = String(n) + unit;
      assert.equal(
        seconds(input),
        n * scale <= max ? Number(n * scale) : null,
        input,
      );
      count++;
    }
  }
  for (const bad of [
    "",
    "h",
    "01h",
    "-1h",
    "+2h",
    "1.0h",
    "2H",
    "3hr",
    " 1h",
    "1h ",
    "1h\n",
    "1e2h",
    "0x2h",
    "01m",
    1,
    null,
    undefined,
    ["2h"],
  ]) {
    assert.equal(seconds(bad), null);
    count++;
  }
  return count;
}
