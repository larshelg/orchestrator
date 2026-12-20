import { guidance } from "./failures.js";
import { Worker } from "node:worker_threads";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

export type Failure =
  | "policy"
  | "start"
  | "exit"
  | "cancelled"
  | "timeout"
  | "output"
  | "cleanup"
  | "snapshot";
export class VerificationError extends Error {
  constructor(readonly reason: Failure) {
    super(
      `Verification failed: ${reason}. ${guidance(reason === "timeout" ? "TIMEOUT" : "VERIFICATION_FAILED")}`,
    );
  }
}

export function budget(signal?: AbortSignal, limit = 120_000) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 120_000)
    throw new VerificationError("policy");
  const start = Date.now(),
    clock = performance.now();
  function elapsed() {
    return Math.ceil(Math.max(Date.now() - start, performance.now() - clock));
  }
  function check() {
    if (signal?.aborted) throw new VerificationError("cancelled");
    if (elapsed() >= limit || Date.now() < start)
      throw new VerificationError("timeout");
  }
  return { check, elapsed, signal, limit };
}
type Budget = ReturnType<typeof budget>;

function group(pid: number, signal: 0 | "SIGKILL") {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ESRCH") return false;
    throw new VerificationError("cleanup");
  }
}

// Reap even when a child inherits the pipes and its parent exits successfully.
// Do not wait for 'close' to initiate cleanup.
export async function bounded(
  program: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  time: Budget,
  limit = 256 * 1024,
) {
  time.check();
  if (process.platform === "win32") throw new VerificationError("policy");
  const child = spawn(program, args, {
    cwd,
    env,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const pid = child.pid;
  let bytes = 0,
    output = "";
  const stop = new AbortController();
  const result = await new Promise<number | null | Failure>((resolve) => {
    child.once("error", () => resolve("start"));
    child.once("exit", (code) => resolve(code));
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("error", () => resolve("output"));
      stream.on("data", (data: Buffer) => {
        bytes += data.length;
        if (bytes > limit) resolve("output");
        else if (stream === child.stdout) output += data.toString();
      });
    }
    const cancel = () => resolve("cancelled");
    const timer = setTimeout(
      () => resolve("timeout"),
      Math.max(1, time.limit - time.elapsed()),
    );
    time.signal?.addEventListener("abort", cancel, { once: true });
    stop.signal.addEventListener("abort", () => {
      clearTimeout(timer);
      time.signal?.removeEventListener("abort", cancel);
    });
  });
  stop.abort();
  if (!pid) throw new VerificationError("start");
  const remaining = group(pid, "SIGKILL");
  const until = performance.now() + 1500;
  while (group(pid, 0)) {
    if (performance.now() >= until) {
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      throw new VerificationError("cleanup");
    }
    await delay(15);
  }
  // Drain buffered bytes after exit, but never wait on an escaped writer.
  if (!child.stdout.closed || !child.stderr.closed) {
    await Promise.race([
      new Promise<void>((resolve) => child.once("close", () => resolve())),
      delay(250, undefined, { ref: false }),
    ]);
  }
  if (!child.stdout.closed || !child.stderr.closed) {
    child.stdout.destroy();
    child.stderr.destroy();
    throw new VerificationError("cleanup");
  }
  time.check();
  if (typeof result === "string") throw new VerificationError(result);
  if (bytes > limit) throw new VerificationError("output");
  if (result !== 0) throw new VerificationError("exit");
  if (remaining) throw new VerificationError("cleanup");
  return { output, bytes };
}

export function requireCleanup<T>(action: () => T) {
  try {
    return action();
  } catch {
    throw new VerificationError("cleanup");
  }
}

// The VM supervisor itself may block inside a synchronous OS call. This last
// resort runs on an independent event loop in the dedicated CLI process only.
// The next run must reconcile the durable journal before starting another VM.
export function vmWatchdog(limit = 150_000) {
  return new Worker(
    'const {workerData}=require("node:worker_threads");setTimeout(()=>process.kill(process.pid,"SIGKILL"),workerData)',
    { eval: true, workerData: limit, env: {}, execArgv: [] },
  );
}
