import {
  existsSync,
  lstatSync,
  realpathSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { dirname, isAbsolute, join, delimiter } from "node:path";
import { tmpdir } from "node:os";
import { digest, validatePaths } from "./workspace-files.js";
import {
  type budget,
  bounded,
  VerificationError,
  requireCleanup,
} from "./verification-process.js";
import { guest, image, guestNode, sdkVersion } from "./verification-vm.js";

export type VerificationRequest = {
  command: string[];
  backend?: "host" | "vm";
  signal?: AbortSignal;
  timeoutMs?: number;
};
export type VerificationBinding = {
  integrationId: number;
  base: string;
  tree: string;
  candidate: string;
  inputs: { attemptId: number; digest: string }[];
};
function profile(cwd: string, request: VerificationRequest) {
  const [program, flag, ...tests] = request.command;
  const backend = request.backend ?? "host";
  if (!["host", "vm"].includes(backend)) throw new VerificationError("policy");
  if (
    program === "pnpm" &&
    flag === "check" &&
    !tests.length &&
    backend === "host"
  )
    return { backend, name: "pnpm-check", tests };
  if (
    (program === "node" || program === process.execPath) &&
    flag === "--test" &&
    tests.length
  ) {
    try {
      validatePaths(tests);
      for (const name of tests) {
        const path = join(cwd, name);
        if (
          name.startsWith("-") ||
          !/[.]test[.][cm]?js$/.test(name) ||
          realpathSync(path) !== path ||
          !lstatSync(path).isFile()
        )
          throw Error();
      }
      return { backend, name: "node-test", tests };
    } catch {
      throw new VerificationError("policy");
    }
  }
  throw new VerificationError("policy");
}
function pnpmPath(cwd: string) {
  const configured = process.env.COORDINATOR_VERIFY_PNPM;
  const candidates = configured
    ? [configured]
    : (process.env.PATH ?? "")
        .split(delimiter)
        .filter(isAbsolute)
        .map((dir) => join(dir, "pnpm"));
  for (const file of candidates) {
    if (!isAbsolute(file) || !existsSync(file)) continue;
    const path = realpathSync(file);
    if (path.startsWith(`${cwd}/`) || !lstatSync(path).isFile())
      throw new VerificationError("policy");
    return path;
  }
  throw new VerificationError("policy");
}

export async function runVerification(
  cwd: string,
  request: VerificationRequest,
  time: ReturnType<typeof budget>,
  exportFiles: () => string,
) {
  time.check();
  const selected = profile(cwd, request);
  // Node expands positional test arguments as globs even without a shell.
  // Escape after validation, keeping the receipt bound to the literal names.
  const tests = selected.tests.map((path) => path.replace(/[[\]]/g, "[$&]"));
  const home = mkdtempSync(join(realpathSync(tmpdir()), "coord-v-"));
  let bytes = 0;
  const tools: Record<string, string> = { node: process.versions.node };
  try {
    const env = {
      HOME: home,
      TMPDIR: home,
      PATH: [dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter),
      LC_ALL: "C",
      CI: "1",
    };
    if (selected.backend === "vm") {
      tools.node = guestNode;
      tools.microsandbox = sdkVersion;
      tools.image = image;
      try {
        bytes = await guest(home, exportFiles(), tests, time);
      } catch (error) {
        if (error instanceof VerificationError) throw error;
        throw new VerificationError("policy");
      }
    } else if (selected.name === "node-test") {
      bytes = (
        await bounded(process.execPath, ["--test", ...tests], cwd, env, time)
      ).bytes;
    } else {
      const pnpm = pnpmPath(cwd);
      env.PATH = dirname(pnpm) + delimiter + env.PATH;
      const version = (
        await bounded(pnpm, ["--version"], home, env, time, 256)
      ).output.trim();
      if (version !== "11.25.0") throw new VerificationError("policy");
      tools.pnpm = version;
      // pnpm 11 otherwise installs on demand, which can rewrite the lockfile.
      bytes = (
        await bounded(
          pnpm,
          [
            "--config.verify-deps-before-run=false",
            "--config.offline=true",
            "--pm-on-fail=error",
            "run",
            "check",
          ],
          cwd,
          env,
          time,
        )
      ).bytes;
    }
  } finally {
    requireCleanup(() => rmSync(home, { recursive: true, force: true }));
  }
  time.check();
  return {
    backend: selected.backend,
    profile: selected.name,
    commandDigest: digest(JSON.stringify(selected)),
    tools,
    outputBytes: bytes,
    exitCode: 0,
    result: "passed",
    cleanup: "confirmed",
  };
}
