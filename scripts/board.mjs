import { hasBoardSchema } from "../src/board-schema.ts";
import { lstatSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { checkRelease, pinned, releaseDir, root } from "./installation.mjs";
import { z } from "zod";
import { boardPathFor } from "../src/board-path.ts";

export const boardPath = boardPathFor(root);

export function schema(dir, build) {
  checkRelease(dir, build);
  const header = readFileSync(join(dir, "cli.mjs"), "utf8").match(
    /^\/\/ Coordinator schema (\d+)\n/,
  );
  return header ? Number(header[1]) : null;
}

// Safe even when the pin predates the explicit upgrade commands.
export function checkBoard(path = boardPath, project = root) {
  if (!isAbsolute(path)) throw Error("Expected an absolute board path.");
  const pin = pinned(project);
  const expected = pin ? schema(releaseDir(pin, project), pin) : null;
  const file = lstatSync(path, { throwIfNoEntry: false });
  if (file && !file.isFile()) throw Error("Expected a regular board file.");
  let actual = null;
  let recognized = false;
  if (file) {
    const db = new DatabaseSync(path, { readOnly: true });
    try {
      db.exec("BEGIN");
      actual = db.prepare("PRAGMA user_version").get().user_version;
      recognized = hasBoardSchema(db, actual);
    } finally {
      db.close();
    }
  }
  return {
    board: path,
    build: pin ?? null,
    boardSchema: actual,
    pinnedSchema: expected,
    recognized,
    compatible: recognized && actual !== null && actual === expected,
  };
}

export function boardCommand(args, path = boardPath, project = root) {
  const [command, from, id] = args;
  if (command === "check" && args.length === 1)
    return checkBoard(path, project);
  if (
    args.length !== 3 ||
    !["rehearse", "upgrade"].includes(command) ||
    !/^\d+$/.test(from)
  )
    throw Error(
      "Usage: board check | rehearse FROM_SCHEMA BUILD | upgrade FROM_SCHEMA BUILD",
    );
  const installed = releaseDir(id, project);
  const apply = command === "upgrade";
  if (apply && pinned(project) !== id)
    throw Error("Upgrade requires the selected project pin.");
  const dir =
    apply || lstatSync(installed, { throwIfNoEntry: false })
      ? installed
      : join(project, "dist");
  const target = schema(dir, id);
  if (!target || target < 15 || Number(from) >= target)
    throw Error("Incompatible upgrade target.");
  const result = JSON.parse(
    execFileSync(
      process.execPath,
      [join(dir, "cli.mjs"), `board-${command}`, from, id],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "inherit"],
        env: {
          ...process.env,
          NODE_ENV: "production",
          COORDINATOR_PROJECT_ROOT: project,
          COORDINATOR_DB: path,
          COORDINATOR_BUILD: id,
        },
      },
    ),
  );
  return z
    .object({
      from: z.literal(Number(from)),
      to: z.literal(target),
      backup: z.string(),
      rehearsal: z.string(),
      applied: z.literal(apply),
    })
    .parse(result);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(JSON.stringify(boardCommand(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
