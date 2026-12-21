// A session-only launchd job runs the same pinned CLI as manual dispatch.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { checkRelease, pinned, releaseDir, root } from "./installation.mjs";

function key(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

// Match src/database.ts, including the trailing separator on the checkout root.
export const boardPath =
  process.env.COORDINATOR_DB ??
  join(homedir(), ".local", "share", "coordinator", key(root), "board.sqlite");

function inspect(path, reviewer) {
  // Neither status nor startup may enroll a recipient, create a board or migrate it.
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("PRAGMA busy_timeout=5000; BEGIN");
    const schema = db.prepare("PRAGMA user_version").get().user_version;
    if (![7, 8, 9, 10, 11, 12, 13, 14, 15, 16].includes(schema))
      throw Error(
        "Verify the schema 7, 8, 9, 10, 11, 12, 13, 14, 15 or 16 installation before starting reminders.",
      );
    const session = db
      .prepare("SELECT role,busy_until FROM sessions WHERE id=?")
      .get(reviewer);
    if (!["coordinator", "orchestrator"].includes(session?.role))
      throw Error("Expected a registered Coordinator or Orchestrator.");
    const deliveries = db
      .prepare(
        `SELECT d.message_id,d.state,d.tries,d.next_at,d.last_error
       FROM deliveries d JOIN messages m ON m.id=d.message_id
       WHERE m.recipient=? AND m.acknowledged_at IS NULL ORDER BY d.message_id`,
      )
      .all(reviewer);
    return {
      schema,
      role: session.role,
      busyUntil: session.busy_until,
      deliveries,
    };
  } finally {
    db.close();
  }
}

function launchctl(...args) {
  try {
    return execFileSync("/bin/launchctl", args, {
      encoding: "utf8",
      stdio: "pipe",
    });
  } catch (error) {
    if (args[0] === "print" && error.status === 113) return null;
    throw error;
  }
}

function bootstrap(domain, job) {
  const dir = mkdtempSync(join(tmpdir(), "coordinator-reminders-"));
  try {
    const file = join(dir, `${job.Label}.plist`);
    const plist = execFileSync(
      "/usr/bin/plutil",
      ["-convert", "xml1", "-o", "-", "--", "-"],
      {
        input: JSON.stringify(job),
      },
    );
    writeFileSync(file, plist, { mode: 0o600 });
    launchctl("bootstrap", domain, file);
  } finally {
    // No login item. launchd owns the definition until bootout or logout.
    rmSync(dir, { recursive: true, force: true });
  }
}

const mac = {
  domain: `gui/${process.getuid?.()}`,
  print: (target) => launchctl("print", target),
  stop: (target) => launchctl("bootout", target),
  bootstrap,
  codex: () =>
    execFileSync("/usr/bin/which", ["codex"], { encoding: "utf8" }).trim(),
};

export function manage(args, path = boardPath, project = root, system = mac) {
  const [action, reviewer] = args;
  if (
    args.length !== 2 ||
    !["start", "status", "stop"].includes(action) ||
    !z.uuid().safeParse(reviewer).success
  )
    throw Error("Usage: pnpm run reminders start|status|stop REVIEWER_UUID");
  if (!isAbsolute(path))
    throw Error("Reminders require an absolute SQLite file path.");
  if (system === mac && process.platform !== "darwin")
    throw Error("Session jobs require macOS. Use pnpm run dispatch instead.");
  const database = resolve(path);
  const label = `local.coordinator.reminders.${key(database)}.${reviewer}`;
  const target = `${system.domain}/${label}`;
  const job = () => {
    const output = system.print(target);
    if (output === null) return { loaded: false };
    // launchctl's display format may change. Never infer absence from a missing PID.
    return {
      loaded: true,
      state: output.match(/^\s*state = (.+)$/m)?.[1] ?? "unknown",
      pid: Number(output.match(/^\s*pid = (\d+)$/m)?.[1]) || null,
      build: output.match(/\/releases\/([0-9a-f]{12})\/cli\.mjs/)?.[1] ?? null,
      lastExit: output.match(/^\s*last exit code = (.+)$/m)?.[1] ?? null,
    };
  };
  const identity = { reviewer, database, target };
  const current = job();
  // A missing board or removed installation must never prevent shutdown.
  if (action === "stop") {
    if (!current.loaded) return { ...identity, job: current };
    system.stop(target);
    // bootout can return while launchd is still terminating the process.
    const wait = new Int32Array(new SharedArrayBuffer(4));
    for (let n = 0; n < 50; n++) {
      const remaining = job();
      if (!remaining.loaded) return { ...identity, job: remaining };
      Atomics.wait(wait, 0, 0, 100);
    }
    throw Error(
      "Shutdown is still pending. Check reminders status before restarting.",
    );
  }
  const inbox = inspect(database, reviewer);
  const pin = pinned(project);
  if (action === "status" || current.loaded)
    return { ...identity, pin, job: current, ...inbox };
  if (!pin)
    throw Error("Select a verified project release before starting reminders.");
  const dir = releaseDir(pin, project);
  checkRelease(dir, pin);
  // Read the verified CLI without starting it. Releases before schema 9
  // had no header. The Stage 6C pilot already advertised launch_worker on 8.
  const header = readFileSync(join(dir, "cli.mjs"), "utf8").match(
    /^\/\/ Coordinator schema (\d+)\n/,
  );
  const tools = z
    .array(z.string())
    .parse(JSON.parse(readFileSync(join(dir, "tools.json"), "utf8")));
  const expected = header
    ? Number(header[1])
    : tools.includes("record_worker_settings")
      ? 8
      : 7;
  if (inbox.schema !== expected)
    throw Error(
      "Dispatcher and board schemas differ. Complete the reviewed upgrade before starting reminders.",
    );
  const codex = system.codex();
  if (!isAbsolute(codex)) throw Error("Expected an absolute Codex CLI path.");
  system.bootstrap(system.domain, {
    Label: label,
    ProgramArguments: [
      process.execPath,
      join(dir, "cli.mjs"),
      "dispatch",
      reviewer,
    ],
    WorkingDirectory: project,
    EnvironmentVariables: {
      PATH: [
        dirname(codex),
        dirname(process.execPath),
        "/usr/bin",
        "/bin",
      ].join(":"),
      COORDINATOR_DB: database,
      COORDINATOR_PROJECT_ROOT: project,
      COORDINATOR_BUILD: pin,
      ...(process.env.CODEX_HOME
        ? { CODEX_HOME: resolve(process.env.CODEX_HOME) }
        : {}),
    },
    KeepAlive: true,
    ThrottleInterval: 10,
  });
  return { ...identity, pin, job: job(), ...inbox };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(JSON.stringify(manage(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
