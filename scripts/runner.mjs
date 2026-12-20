// Verify the selected runner before importing any installed code.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  checkRelease,
  localLaunch,
  pinned,
  releaseDir,
} from "./installation.mjs";
import { releaseFiles } from "../src/release.ts";

const build = pinned();
if (!build) throw Error("Select an installed Coordinator release first.");
const dir = releaseDir(build);
checkRelease(dir, build);
if (!releaseFiles(dir).includes("acp.mjs"))
  throw Error("This release does not include an OpenCode runner.");
const { env } = localLaunch();
if (env.COORDINATOR_BUILD !== build) throw Error("Coordinator pin changed.");
delete process.env.COORDINATOR_WORKSPACE_ROOT;
Object.assign(process.env, env, { NODE_ENV: "production" });
await import(pathToFileURL(join(dir, "acp.mjs")).href);
