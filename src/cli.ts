import { failureCode, diagnostic } from "./failures.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkRelease } from "./release.js";
import { runtimeInfo } from "./runtime.js";
import { upgradeBoard } from "./upgrade.js";
import { realpathSync, readFileSync, existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { vmWatchdog, VerificationError } from "./verification-process.js";
import { guestController } from "./verification-guest.js";
import { defaultPath } from "./database.js";
import { desktopCommand } from "./desktop-delivery.js";
import { requireDesktopReviewer, pollInbox } from "./dispatcher.js";
import { readBoard } from "./board-page.js";
import { grantObserver, revokeObserver } from "./observer.js";
import { Store } from "./store.js";

const [command, threadId, option] = process.argv.slice(2);
const id = threadId ?? process.env.CODEX_THREAD_ID ?? "";
const uuid = z.uuid();
async function main() {
  if (command === "observe") {
    if (process.argv.length !== 4 || !threadId)
      throw Error("Use observe OWNER_UUID or observe off.");
    const director = uuid.parse(process.env.CODEX_THREAD_ID);
    if (threadId === "off") return revokeObserver(director);
    const db = new Store(defaultPath, Date.now, "", "readonly");
    try {
      console.log(
        JSON.stringify(grantObserver(db, director, uuid.parse(threadId))),
      );
    } finally {
      db.db.close();
    }
    return;
  }
  if (command === "board-upgrade" || command === "board-rehearse") {
    const apply = command === "board-upgrade";
    const build = z
      .string()
      .regex(/^[0-9a-f]{12}$/)
      .parse(option);
    const root = process.env.COORDINATOR_PROJECT_ROOT;
    const dir = dirname(fileURLToPath(import.meta.url));
    if (!root || !process.env.COORDINATOR_DB || process.argv.length !== 5)
      throw Error("Use the project board command.");
    const check = () => {
      const info = runtimeInfo();
      if (
        info.loadedBuild !== build ||
        info.diskBuild !== build ||
        process.env.COORDINATOR_BUILD !== build ||
        (apply &&
          (info.configuredBuild !== build ||
            dir !==
              realpathSync(resolve(root, ".coordinator", "releases", build))))
      )
        throw Error("Upgrade requires a matching release and project pin.");
      checkRelease(dir, build);
    };
    console.log(
      JSON.stringify(
        await upgradeBoard(defaultPath, Number(threadId), apply, check),
      ),
    );
    return;
  }
  if (["dispatch-team", "desktop-receipts", "retry-desktop"].includes(command))
    return desktopCommand(command, process.argv.slice(3));
  if (command === "verification-guest") {
    await guestController();
    return;
  }
  if (command === "verify-integration") {
    const who = uuid.parse(process.env.CODEX_THREAD_ID);
    const integrationId = z.coerce.number().int().positive().parse(threadId);
    const vm = option === "--vm";
    const args = process.argv.slice(vm ? 5 : 4);
    const abort = new AbortController();
    const stop = () => abort.abort();
    const db = new Store();
    const watchdog = vm ? vmWatchdog() : undefined;
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    try {
      const result = await db.workspaces.verify(who, integrationId, {
        command: args[0] === "--" ? args.slice(1) : [],
        backend: vm ? "vm" : "host",
        signal: abort.signal,
      });
      console.log(JSON.stringify(result));
    } finally {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      db.db.close();
      await watchdog?.terminate();
    }
    return;
  }
  if (command === "stop-hook") {
    const hook = z
      .looseObject({
        hook_event_name: z.enum(["Stop", "Interrupt", "UserPromptSubmit"]),
      })
      .safeParse(JSON.parse(readFileSync(0, "utf8")));
    if (!hook.success || hook.data.agent_id || !existsSync(defaultPath)) return;
    const input = hook.data;
    const worker = uuid.parse(input.session_id);
    const turn = z.string().min(1).max(128).parse(input.turn_id);
    const db = new Store();
    try {
      db.hook(worker, turn, input.hook_event_name);
    } finally {
      db.db.close();
    }
    return;
  }
  if (
    !["pair", "dispatch", "status"].includes(command) ||
    !uuid.safeParse(id).success ||
    (command === "dispatch" && !threadId)
  ) {
    throw new Error(
      "Usage: node dist/cli.js pair|status|dispatch THREAD_UUID [--once | --full | JSON]",
    );
  }
  const db = new Store(
    undefined,
    Date.now,
    undefined,
    command === "status" ? "readonly" : "open",
  );
  try {
    if (command === "pair")
      console.log(JSON.stringify(db.issuePairingCode(id, "Coordinator")));
    if (command === "status")
      console.log(
        JSON.stringify(
          option === "--full"
            ? db.board(id)
            : readBoard(db, id, option ? JSON.parse(option) : {}),
        ),
      );
    if (command === "dispatch") {
      if (option && option !== "--once")
        throw new Error("Unknown dispatch option");
      db.reviewer(id);
      requireDesktopReviewer(db, id);
      console.error("Watching reviewer", id);
      for (;;) {
        const result = await pollInbox(db, id);
        if (result.count) console.log(JSON.stringify(result));
        if (option === "--once") {
          if (result.error) process.exitCode = 1;
          break;
        }
        await sleep(2000);
      }
    }
  } finally {
    db.db.close();
  }
}
main().catch((error: unknown) => {
  const failure =
    error instanceof VerificationError
      ? {
          ...diagnostic(
            error.reason === "timeout" ? "TIMEOUT" : "VERIFICATION_FAILED",
          ),
          reason: error.reason,
        }
      : diagnostic(failureCode(error));
  console.error(JSON.stringify(failure));
  process.exitCode = 1;
});
