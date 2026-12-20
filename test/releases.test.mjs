import metadata from "../package.json" with { type: "json" };
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  activate,
  install,
  releaseDir,
  digest,
} from "../scripts/installation.mjs";
import { inventory, recordBuild, snapshot } from "../scripts/releases.mjs";
import { diagnostic, failureCode, probeFailure } from "../dist/failures.js";
import { VerificationError } from "../dist/verification-process.js";
import { version } from "../dist/runtime.js";

test("inventory preserves the pin, recovery copies and unknown history while detecting obsolete and damaged builds", (t) => {
  const project = mkdtempSync(join(tmpdir(), "coordinator-inventory-"));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const candidate = join(project, "dist");
  cpSync("dist", candidate, { recursive: true });
  const current = install(candidate, project);
  const prior = join(project, "prior");
  cpSync(candidate, prior, { recursive: true });
  const cli = join(prior, "cli.mjs");
  writeFileSync(
    cli,
    readFileSync(cli, "utf8").replace(
      /^\/\/ Coordinator schema \d+/,
      "// Coordinator schema 14",
    ),
  );
  const older = digest(prior);
  writeFileSync(join(prior, "build-id.txt"), older);
  install(prior, project);
  activate(older, process.execPath, project);
  const first = inventory(project);
  assert.equal(first.pin, older);
  assert.equal(first.candidate.build, current);
  const old = first.installed.find((r) => r.pinned);
  assert.equal(old.obsolete, true);
  assert.deepEqual(old.records, []);
  assert.equal(first.installed.find((r) => !r.pinned).obsolete, false);
  writeFileSync(join(releaseDir(current, project), "acp.mjs"), "damaged");
  const again = inventory(project);
  assert.equal(again.installed.find((r) => !r.pinned).verified, false);
  assert.equal(again.pin, older);
  assert(existsSync(releaseDir(older, project)));
  assert(existsSync(releaseDir(current, project)));
});

test("build evidence uses the product version and rejects changed inputs", () => {
  assert.equal(version, metadata.version);
  const before = snapshot();
  assert.match(before.source, /^[a-f0-9]{64}$/);
  assert.throws(
    () => recordBuild({ ...before, source: "changed" }, true),
    /Inputs changed/,
  );
});

test("operator diagnostics use allowlisted actions and discard raw process output", () => {
  for (const [state, code] of Object.entries({
    missing: "EXECUTABLE_MISSING",
    incompatible: "UNSUPPORTED_VERSION",
    unverified: "PERMISSION_REQUIRED",
    timeout: "TIMEOUT",
    unavailable: "RUNNER_MISSING",
  })) {
    assert.equal(probeFailure(state), code);
    assert.ok(diagnostic(code).action);
  }
  assert.equal(probeFailure("available"), undefined);
  for (const [errno, code] of Object.entries({
    EACCES: "PERMISSION_REQUIRED",
    ETIMEDOUT: "TIMEOUT",
    ENOENT: "EXECUTABLE_MISSING",
    other: "OPERATION_FAILED",
  })) {
    const error = Object.assign(new Error("private-marker"), {
      code: errno,
      stderr: "private-marker",
    });
    const result = diagnostic(failureCode(error));
    assert.equal(result.code, code);
    assert.doesNotMatch(JSON.stringify(result), /private-marker/);
  }
  assert.match(new VerificationError("timeout").message, /TIMEOUT/);
});
