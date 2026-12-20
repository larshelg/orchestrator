// Verify the selected runner before importing any installed code.
import { releaseFiles } from "../src/release.ts";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  checkRelease,
  localLaunch,
  pinned,
  releaseDir,
} from "./installation.mjs";
import { diagnostic, OperatorError, failureCode } from "../src/failures.ts";

try {
  const build = pinned();
  if (!build) throw new OperatorError("STALE_BUILD");
  const dir = releaseDir(build);
  const runner = join(dir, "acp.mjs");
  if (!existsSync(runner) || !releaseFiles(dir).includes("acp.mjs"))
    throw new OperatorError("RUNNER_MISSING");
  checkRelease(dir, build);
  const { env } = localLaunch();
  if (env.COORDINATOR_BUILD !== build) throw new OperatorError("STALE_BUILD");
  delete process.env.COORDINATOR_WORKSPACE_ROOT;
  Object.assign(process.env, env, { NODE_ENV: "production" });
  await import(pathToFileURL(runner).href);
} catch (error) {
  console.error(JSON.stringify(diagnostic(failureCode(error, "STALE_BUILD"))));
  process.exitCode = 1;
}
