import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  rmSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  lstatSync,
  realpathSync,
  unlinkSync,
} from "node:fs";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  type budget,
  bounded,
  VerificationError,
  requireCleanup,
} from "./verification-process.js";
import { digest } from "./workspace-files.js";

export const image =
  "docker.io/library/node@sha256:d7c0d0e26a08caae4633b9be54935402065f0fa12746fbeabc4ce59a2e19c365";
export const sdkVersion = "0.8.7";
export const guestNode = "24.24.0";

function runtime(home: string) {
  const root = process.env.COORDINATOR_VERIFY_HOME;
  if (
    !root ||
    !isAbsolute(root) ||
    realpathSync(root) !== root ||
    lstatSync(root).mode & 0o077 ||
    process.platform !== "darwin" ||
    process.arch !== "arm64"
  )
    throw new VerificationError("policy");
  const modules = join(root, "node_modules");
  const native = "@superradcompany/microsandbox-darwin-arm64";
  for (const pkg of ["microsandbox", "@microsandbox/core", native]) {
    const info = z.object({
      name: z.literal(pkg),
      version: z.literal(sdkVersion),
    });
    info.parse(
      JSON.parse(readFileSync(join(modules, pkg, "package.json"), "utf8")),
    );
  }
  const msb = join(modules, native, "bin/msb"),
    fw = join(modules, native, "lib/libkrunfw.5.dylib");
  const hash = (path: string) =>
    createHash("sha256").update(readFileSync(path)).digest("hex");
  if (
    hash(msb) !==
      "5f2392c9ff838fb6df111d9c178592b5362c57eb29401ebdb0f04c6d58fed1ac" ||
    hash(fw) !==
      "ffce321daf9a1d17c4d6fe6d54104ccce45815630ae6daa81e281050d8055da7"
  )
    throw new VerificationError("policy");
  const cache = join(root, "m");
  if (realpathSync(cache) !== cache) throw new VerificationError("policy");
  const env = {
    HOME: home,
    TMPDIR: home,
    PATH: "/usr/bin:/bin:/usr/sbin:/sbin",
    LC_ALL: "C",
    MSB_PATH: msb,
    MSB_LIBKRUNFW_PATH: fw,
    MSB_HOME: cache,
  };
  return { root, env, msb };
}

// The lock belongs to the supervisor. The durable name survives a crash, and
// only that one name may be removed. Never operate on the user's default home.
function recover(rt: ReturnType<typeof runtime>) {
  const { root, env, msb } = rt;
  const cli = (...args: string[]) =>
    execFileSync(msb, args, {
      env,
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 5000,
      killSignal: "SIGKILL",
      maxBuffer: 65536,
    });
  const list = () =>
    z
      .array(z.object({ name: z.string() }))
      .parse(JSON.parse(cli("list", "--format", "json")));
  const journal = join(root, "pending");
  const pending = existsSync(journal)
    ? z
        .string()
        .regex(/^coord-[a-f0-9]{24}$/)
        .parse(readFileSync(journal, "utf8"))
    : null;
  if (pending && list().some((vm) => vm.name === pending))
    cli("remove", "--force", pending);
  if (list().length) throw new VerificationError("cleanup");
  for (const path of ["sandboxes", "run/sandboxes", "run/agent"]) {
    const dir = join(env.MSB_HOME, path);
    if (existsSync(dir) && readdirSync(dir).length)
      throw new VerificationError("cleanup");
  }
  const processes = execFileSync("/bin/ps", ["-axo", "command="], {
    env,
    encoding: "utf8",
    timeout: 3000,
    killSignal: "SIGKILL",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (
    processes
      .split("\n")
      .some(
        (row) =>
          row.trimStart().startsWith(`${msb} machine `) ||
          (pending && row.endsWith(` verification-guest ${pending}`)),
      )
  )
    throw new VerificationError("cleanup");
  if (pending) {
    rmSync(join(root, pending), { recursive: true, force: true });
    unlinkSync(journal);
  }
  return journal;
}

export async function guest(
  home: string,
  data: string,
  tests: string[],
  time: ReturnType<typeof budget>,
) {
  const rt = runtime(home);
  const lock = new DatabaseSync(join(rt.root, "supervisor.sqlite"));
  try {
    lock.exec("BEGIN IMMEDIATE");
    const journal = requireCleanup(() => recover(rt));
    time.check();
    const name = `coord-${randomUUID().replaceAll("-", "").slice(0, 24)}`;
    writeFileSync(journal, name, { flag: "wx", flush: true, mode: 0o600 });
    try {
      const transfer = join(rt.root, name);
      mkdirSync(transfer, { mode: 0o700 });
      writeFileSync(join(transfer, "files.json"), data, {
        mode: 0o600,
        flag: "wx",
      });
      writeFileSync(
        join(transfer, "request.json"),
        JSON.stringify({ name, tests, sha: digest(data), parent: process.pid }),
        { mode: 0o600, flag: "wx" },
      );
      const cli = fileURLToPath(
        new URL(
          import.meta.url.endsWith(".mjs") ? "cli.mjs" : "cli.js",
          import.meta.url,
        ),
      );
      const { output } = await bounded(
        process.execPath,
        [cli, "verification-guest", name],
        transfer,
        { ...rt.env, HOME: transfer, TMPDIR: transfer },
        time,
        4096,
      );
      const result = z
        .object({
          status: z.enum(["pass", "exit", "output", "snapshot", "policy"]),
          bytes: z.int().min(0).max(262144),
        })
        .strict()
        .parse(JSON.parse(output));
      if (result.status !== "pass") throw new VerificationError(result.status);
      return result.bytes;
    } finally {
      requireCleanup(() => recover(rt));
    }
  } finally {
    lock.close();
  }
}
