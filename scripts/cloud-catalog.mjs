import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { releaseFiles, checkRelease } from "../src/release.ts";
import { releaseDir, root } from "./installation.mjs";
import { z } from "zod";

const manifest = z.object({
  id: z.string().regex(/^[a-f0-9]{64}$/),
  tools: z.array(z.looseObject({ name: z.string() })),
});
function catalog(build, project, mode) {
  if (!build) return null;
  const dir = releaseDir(build, project);
  checkRelease(dir, build);
  if (!releaseFiles(dir).includes("cloud.mjs")) return null;
  const file =
    mode === "private" ? "cloud-private-tools.json" : "cloud-tools.json";
  if (!releaseFiles(dir).includes(file)) return null;
  return manifest.parse(JSON.parse(readFileSync(join(dir, file), "utf8")));
}

export function verifyCloud(build, previous, project = root, mode = "oauth") {
  assert(["oauth", "private"].includes(mode));
  const next = catalog(build, project, mode);
  if (!next) return { state: "unavailable" };
  const expected = z
    .array(z.string())
    .parse(
      JSON.parse(
        readFileSync(new URL("./cloud-tools.json", import.meta.url), "utf8"),
      ),
    );
  assert.deepEqual(
    next.tools.map((t) => t.name),
    expected,
    "Cloud tool allowlist mismatch",
  );
  const raw = execFileSync(
    process.execPath,
    [
      join(releaseDir(build, project), "cloud.mjs"),
      "catalog",
      ...(mode === "private" ? [mode] : []),
    ],
    {
      cwd: tmpdir(),
      encoding: "utf8",
      timeout: 10000,
      env: { NODE_ENV: "production" },
    },
  );
  assert.deepEqual(
    JSON.parse(raw),
    next,
    "Installed cloud tools differ from their manifest",
  );
  // A damaged predecessor must never prevent recovery to a good release.
  let prior = null;
  try {
    prior = catalog(previous, project, mode);
  } catch {
    /* Require fresh discovery. */
  }
  return {
    state: prior?.id === next.id ? "unchanged" : "refresh",
    id: next.id,
    count: next.tools.length,
  };
}
