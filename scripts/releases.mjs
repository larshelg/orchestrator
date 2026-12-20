// Local build evidence is advisory. Always verify release bytes separately.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { pinned, releaseDir, root } from "./installation.mjs";
import { z } from "zod";
import { schema } from "./board.mjs";

const inputs = [
  "src",
  "scripts",
  "test",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "biome.json",
  "tsconfig.json",
  "tsconfig.fixtures.json",
  "vite.config.ts",
];
const read = (file) => readFileSync(file, "utf8");
const buildId = /^[a-f0-9]{12}$/;
const evidenceSchema = z.object({
  build: z.string().regex(buildId),
  version: z.string().max(64),
  schema: z.number().int().nullable(),
  revision: z
    .string()
    .regex(/^[a-f0-9]{40,64}$/)
    .nullable(),
  dirty: z.boolean().nullable(),
  source: z.string().regex(/^[a-f0-9]{64}$/),
  checked: z.boolean(),
  at: z.iso.datetime(),
});
const history = (project, build) =>
  join(project, ".coordinator", "builds", build);
export function snapshot(project = root) {
  project = resolve(project);
  const hash = createHash("sha256");
  for (const path of inputs) {
    const files = ["src", "scripts", "test"].includes(path)
      ? readdirSync(join(project, path), {
          recursive: true,
          withFileTypes: true,
        })
          .filter((f) => f.isFile())
          .map((f) => relative(project, join(f.parentPath, f.name)))
          .sort()
      : [path];
    for (const file of files) {
      const bytes = readFileSync(join(project, file));
      hash.update(JSON.stringify([file, bytes.length])).update(bytes);
    }
  }
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: project,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  let revision = null,
    dirty = null;
  try {
    revision = git("rev-parse", "--verify", "HEAD");
    dirty = !!git(
      "status",
      "--porcelain",
      "--untracked-files=all",
      "--",
      ...inputs,
    );
  } catch {
    /* A source archive may have no Git history. */
  }
  return { revision, dirty, source: hash.digest("hex") };
}
export function recordBuild(before, checked, project = root, expectedBuild) {
  const dir = join(project, "dist");
  const build = read(join(dir, "build-id.txt")).trim();
  if ((expectedBuild && build !== expectedBuild) || !buildId.test(build))
    throw Error("Invalid build ID.");
  const version = z
    .object({ version: z.string() })
    .parse(JSON.parse(read(join(project, "package.json")))).version;
  const current = snapshot(project);
  if (JSON.stringify(before) !== JSON.stringify(current))
    throw Error("Inputs changed during validation. Run again.");
  const record = {
    build,
    version,
    schema: schema(dir, build),
    ...current,
    checked,
    at: new Date().toISOString(),
  };
  const folder = history(project, build);
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(
      folder,
      `${current.revision ?? "archive"}-${current.source}-${checked ? "checked" : "built"}.json`,
    ),
    `${JSON.stringify(record)}\n`,
  );
  return record;
}
function evidence(project, id) {
  const folder = history(project, id);
  if (!existsSync(folder)) return [];
  return readdirSync(folder).flatMap((file) => {
    try {
      const record = evidenceSchema.parse(JSON.parse(read(join(folder, file))));
      return record.build === id ? [record] : [];
    } catch {
      return [];
    }
  });
}
export function inventory(project = root) {
  const pin = pinned(project) ?? null;
  const dir = join(project, "dist");
  function inspect(path, id) {
    try {
      if (!buildId.test(id)) throw Error();
      const version = schema(path, id);
      return {
        build: id,
        schema: version,
        verified: true,
        records: evidence(project, id),
      };
    } catch {
      return { build: id, verified: false };
    }
  }
  const candidate = existsSync(join(dir, "build-id.txt"))
    ? inspect(dir, read(join(dir, "build-id.txt")).trim())
    : null;
  const folder = join(project, ".coordinator", "releases");
  const ids = new Set(
    existsSync(folder)
      ? readdirSync(folder).filter((id) => buildId.test(id))
      : [],
  );
  if (pin) ids.add(pin);
  const installed = [...ids].sort().map((id) => {
    const result = inspect(releaseDir(id, project), id);
    return {
      ...result,
      pinned: id === pin,
      obsolete:
        result.schema != null && candidate?.schema != null
          ? result.schema < candidate.schema
          : null,
    };
  });
  return { pin, candidate, installed };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(inventory(), null, 2));
