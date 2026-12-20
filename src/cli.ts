import { readFileSync, existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { execFileSync } from "node:child_process";
import { defaultPath } from "./database.js";
import { dispatch } from "./dispatcher.js";
import { Store } from "./store.js";

const [command, threadId, option] = process.argv.slice(2);
const id = threadId ?? process.env.CODEX_THREAD_ID ?? "";
const uuid = z.uuid();
async function main() {
  if (command === "verify-integration") {
    const who = uuid.parse(process.env.CODEX_THREAD_ID);
    const integrationId = z.coerce.number().int().positive().parse(threadId);
    const [program, ...args] = process.argv.slice(5);
    if (option !== "--" || !program)
      throw Error("Usage: verify-integration ID -- PROGRAM [ARGS...]");
    const db = new Store();
    try {
      const result = db.workspaces.verify(who, integrationId, (cwd) => {
        const env = { ...process.env };
        // A verifier launched from a Node test must run its own test runner.
        delete env.NODE_TEST_CONTEXT;
        for (const key of Object.keys(env))
          if (key.startsWith("COORDINATOR_") || key === "CODEX_THREAD_ID")
            delete env[key];
        execFileSync(program, args, { cwd, env, stdio: "inherit" });
        return JSON.stringify({ program, args, exitCode: 0 });
      });
      console.log(JSON.stringify(result));
    } finally {
      db.db.close();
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
      "Usage: node dist/cli.js pair|status|dispatch THREAD_UUID [--once]",
    );
  }
  const db = new Store();
  try {
    if (command === "pair")
      console.log(JSON.stringify(db.issuePairingCode(id, "Coordinator")));
    if (command === "status")
      console.log(JSON.stringify(db.board(id), null, 2));
    if (command === "dispatch") {
      if (option && option !== "--once")
        throw new Error("Unknown dispatch option");
      db.reviewer(id);
      console.error("Watching reviewer", id);
      for (;;) {
        const result = await dispatch(db, id);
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
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
