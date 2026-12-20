import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { initAcp } from "./acp-runs.js";
import { openAcp, serveWorker } from "./acp-worker.js";
import { runOne } from "./acp-driver.js";
import { openCode } from "./opencode.js";

const [action, actor, option] = process.argv.slice(2);
if (action === "init") console.log(initAcp());
else if (action === "serve") await serveWorker();
else if (action === "run" && (!option || option === "--once")) {
  const reviewer = z.uuid().parse(actor);
  const key = process.env.MINIMAX_API_KEY;
  if (!key)
    throw Error("Provide MINIMAX_API_KEY to the foreground runner only.");
  const runs = openAcp();
  const controller = new AbortController();
  for (const sig of ["SIGINT", "SIGTERM"] as const)
    process.once(sig, () => controller.abort());
  try {
    while (!controller.signal.aborted) {
      const found = await runOne(
        runs,
        reviewer,
        (job, activity, canSend) => openCode(job, activity, { key, canSend }),
        controller.signal,
      );
      if (option) break;
      if (!found) await delay(500);
    }
  } finally {
    runs.db.db.close();
  }
} else throw Error("Use init or run REVIEWER_UUID [--once].");
