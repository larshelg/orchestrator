import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { checkRelease, pinned, releaseDir, root } from "./installation.mjs";
import { releaseFiles } from "../src/release.ts";
const build = pinned();
if (!build) throw Error("Select a release first.");
const dir = releaseDir(build);
checkRelease(dir, build);
if (!releaseFiles(dir).includes("cloud.mjs"))
  throw Error("This release has no cloud gateway.");
Object.assign(process.env, {
  COORDINATOR_PROJECT_ROOT: root,
  COORDINATOR_BUILD: build,
  NODE_ENV: "production",
});
await import(pathToFileURL(join(dir, "cloud.mjs")).href);
