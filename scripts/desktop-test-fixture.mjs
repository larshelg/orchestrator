import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { desktopScope } from "../dist/desktop-trial.js";
import { activate, install, pinned, releaseDir } from "./installation.mjs";

export const queued = (to, text) => [
  "queue",
  "--thread",
  to,
  "--message",
  text,
];

export function installedDesktop(t) {
  const original = pinned();
  const project = realpathSync(mkdtempSync(join(tmpdir(), "coord-review-")));
  const build = install("dist", project);
  const dir = releaseDir(build, project);
  const path = join(project, "board.sqlite");
  const reviewer = randomUUID(),
    worker = randomUUID();
  const children = new Set();
  const boards = [];
  const clients = [];
  const env = {
    HOME: project,
    PATH: project,
    TMPDIR: project,
    NODE_ENV: "production",
    SKYBRIDGE_TELEMETRY_DISABLED: "1",
    COORDINATOR_PROJECT_ROOT: project,
    COORDINATOR_DB: path,
    COORDINATOR_BUILD: build,
  };
  activate(build, process.execPath, project);
  assert.equal(pinned(project), build);
  t.after(async () => {
    for (const client of clients) await client.close();
    for (const child of children) {
      const exited = once(child, "exit");
      child.kill("SIGKILL");
      await exited;
    }
    for (const board of boards) if (board.db.isOpen) board.db.close();
    rmSync(project, { recursive: true, force: true });
    assert(!existsSync(project));
    assert.equal(pinned(), original);
  });
  return {
    project,
    dir,
    build,
    path,
    env,
    reviewer,
    worker,
    children,
    boards,
    clients,
  };
}

export function recordedDesktop(installation, root) {
  const { env, dir, project, reviewer } = installation;
  const settings = {
    ...env,
    CODEX_THREAD_ID: reviewer,
    ...(root && { COORDINATOR_WORKSPACE_ROOT: root }),
  };
  // The only executable on this child's PATH. Prove even a new writer can
  // see the reservation before Desktop receives the fixed prompt.
  const log = join(project, "sends");
  writeFileSync(log, "");
  writeFileSync(
    join(project, "codex"),
    `#!${process.execPath}
require("node:fs").appendFileSync(${JSON.stringify(log)},JSON.stringify(process.argv.slice(2))+"\\n");
if (process.env.CODEX_THREAD_ID !== ${JSON.stringify(reviewer)}) process.exit(3);
const {DatabaseSync} = require("node:sqlite");
const db = new DatabaseSync(process.env.COORDINATOR_DB);
db.exec("BEGIN IMMEDIATE");
const pending = db.prepare("SELECT 1 FROM desktop_sends WHERE state='sending' UNION ALL SELECT 1 FROM deliveries WHERE state='leased'").get();
if (!pending) process.exit(2);
db.exec("COMMIT");
db.close();
`,
    { mode: 0o700 },
  );
  const sends = () =>
    readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((v) => JSON.parse(v));
  function cli(command, ...args) {
    const result = spawnSync(
      process.execPath,
      [join(dir, "cli.mjs"), command, ...args],
      {
        cwd: project,
        env: settings,
        encoding: "utf8",
        timeout: 10000,
      },
    );
    if (result.status !== 0) throw Error(result.stderr || "Command refused");
    return JSON.parse(result.stdout);
  }
  async function open({
    who = reviewer,
    workerOnly = false,
    board = installation.path,
  } = {}) {
    const client = new Client({ name: "packaged-desktop", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          join(dir, "desktop.mjs"),
          "--stdio",
          ...(workerOnly ? ["--worker"] : []),
        ],
        cwd: project,
        env: { ...settings, CODEX_THREAD_ID: who, COORDINATOR_DB: board },
      }),
    );
    installation.clients.push(client);
    const call = async (name, args = {}) => {
      const r = await client.callTool({ name, arguments: args });
      if (r.isError) throw Error(r.content[0].text);
      return r.structuredContent;
    };
    call.close = () => client.close();
    return call;
  }
  // Recording precedes the queue process exit. Do not claim, acknowledge or
  // review until the sender has also committed the corresponding receipt.
  async function waitForReceipt(
    db,
    count,
    { purpose, messageId, deadline = performance.now() + 5000 },
  ) {
    const read = () =>
      purpose
        ? db.one(
            "SELECT 1 FROM desktop_sends WHERE purpose=? AND state='queued' AND generation=1",
            purpose,
          )
        : db.one(
            "SELECT 1 FROM deliveries WHERE message_id=coalesce(?,message_id) AND state='awaiting_ack' AND tries=1",
            messageId ?? null,
          );
    while (performance.now() < deadline && (sends().length < count || !read()))
      await sleep(10);
    assert.equal(sends().length, count);
    assert.ok(read(), "Missing Desktop receipt");
  }
  return {
    waitForReceipt,
    cli,
    open,
    sends,
    allow: (...args) =>
      desktopScope.parse(cli("delivery", "allow", reviewer, ...args)),
    off: () => cli("delivery", "off", reviewer),
  };
}
