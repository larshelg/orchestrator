import { realpathSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { initAcp } from "./acp-runs.js";
import { openAcp, serveWorker } from "./acp-worker.js";
import { runOne } from "./acp-driver.js";
import { openCode, probeOpenCode } from "./opencode.js";
import { antigravity, probeAntigravity } from "./antigravity.js";
import { harnesses } from "./gemini-grants.js";
import { checkRelease } from "./release.js";
import { runtimeInfo } from "./runtime.js";
import {
  miniMaxCredential,
  checkSubscription,
  subscriptionSource,
} from "./minimax-credentials.js";

const [action, actor, option, ...extra] = process.argv.slice(2);
const bundled = import.meta.url.endsWith(".mjs");

function scope() {
  const root = process.env.COORDINATOR_PROJECT_ROOT;
  const build = process.env.COORDINATOR_BUILD;
  const info = runtimeInfo();
  if (
    !root ||
    !build ||
    info.loadedBuild !== build ||
    info.configuredBuild !== build ||
    info.reloadRequired
  )
    throw Error("Expected the selected project release.");
  const project = realpathSync(root);
  const dir = join(project, ".coordinator", "releases", build);
  if (fileURLToPath(import.meta.url) !== join(dir, "acp.mjs"))
    throw Error("Wrong runner location.");
  checkRelease(dir, build);
  return { project, build };
}

async function main() {
  if (action === "init" && !actor && !bundled) {
    console.log(initAcp());
    return;
  }
  if (action === "serve" && !actor) return serveWorker();
  const environmentKey = process.env.MINIMAX_API_KEY;
  delete process.env.MINIMAX_API_KEY;
  const run = action === (bundled ? "start" : "run");
  if (
    !action ||
    (!run &&
      ![
        "grant-gemini",
        "revoke-gemini",
        "enable",
        "disable",
        "stop",
        "status",
        "approve",
        "revoke",
        "budget",
      ].includes(action)) ||
    (action === "revoke" || action === "revoke-gemini"
      ? !z.uuid().safeParse(option).success
      : option !== undefined && (!run || option !== "--once")) ||
    extra.length ||
    (!bundled && (action === "status" || action === "stop"))
  )
    throw Error(
      "Use grant-gemini, revoke-gemini, enable, disable, approve (JSON on stdin), budget, revoke (approval UUID after reviewer), start, status or stop with a reviewer UUID. Development uses init or run REVIEWER_UUID [--once].",
    );
  const reviewer = z.uuid().parse(actor);
  const target = bundled ? scope() : undefined;
  const harness = z
    .enum(harnesses)
    .parse(process.env.COORDINATOR_HARNESS ?? "opencode");
  const runs = openAcp(process.env.COORDINATOR_DB, target, harness);
  const output = (value: unknown) => console.log(JSON.stringify(value));
  try {
    if (action === "enable" || action === "disable")
      return output(runs.setEnabled(reviewer, action === "enable"));
    if (action === "approve" || action === "grant-gemini") {
      let policy: unknown;
      try {
        policy = JSON.parse(readFileSync(0, "utf8"));
      } catch {
        throw Error("Provide approval JSON on stdin.");
      }
      return output(
        action === "grant-gemini"
          ? runs.grantGemini(reviewer, policy)
          : runs.approve(reviewer, policy),
      );
    }
    if (action === "revoke-gemini")
      return output(runs.revokeGemini(reviewer, z.uuid().parse(option)));
    if (action === "revoke")
      return output(runs.revoke(reviewer, z.uuid().parse(option)));
    if (action === "budget") return output(runs.providerStatus(reviewer));
    const database = runs.db.db.location();
    if (action === "stop")
      return output({ database, ...runs.stopRunner(reviewer) });

    const gemini = harness === "antigravity";
    const probe = gemini ? probeAntigravity() : probeOpenCode();
    const status = () => ({
      database,
      [harness]: probe,
      ...runs.runnerStatus(reviewer),
    });
    if (action === "status") return output(status());
    if (probe.state !== "available")
      throw Error(
        `${gemini ? "Antigravity" : "OpenCode"} prerequisite failed: ${probe.state}.`,
      );
    const key = gemini ? "" : miniMaxCredential(environmentKey);
    const subscription =
      !gemini &&
      process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE === subscriptionSource;
    if (subscription) {
      const grant = runs.providerStatus(reviewer);
      if (
        grant?.state !== "active" ||
        grant.rules.subscription?.automaticCredits !== "verified-off"
      )
        throw Error(
          "MiniMax subscription requires an active approval with automatic Credit usage verified off.",
        );
      await checkSubscription(key);
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    const active = () => {
      if (!target) return true;
      return !runtimeInfo().reloadRequired && runs.pulseRunner(reviewer);
    };
    if (target) runs.startRunner(reviewer);
    const pulse = target
      ? setInterval(() => {
          try {
            if (!active()) abort();
          } catch {
            abort();
          }
        }, 500)
      : undefined;
    for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, abort);
    try {
      if (target) output(status());
      while (!controller.signal.aborted && active()) {
        const found = await runOne(
          runs,
          reviewer,
          async (job, activity, canSend, reserve) => {
            const permitted = () =>
              !controller.signal.aborted &&
              (!target || !runtimeInfo().reloadRequired) &&
              canSend();
            return gemini
              ? antigravity(job, activity, permitted)
              : openCode(job, activity, {
                  key,
                  reserve,
                  canSend: permitted,
                  subscription,
                });
          },
          controller.signal,
          subscription,
        );
        if (option) break;
        if (!found) await delay(500);
      }
    } finally {
      clearInterval(pulse);
      for (const sig of ["SIGINT", "SIGTERM"]) process.off(sig, abort);
      if (target) runs.releaseRunner(reviewer);
    }
  } finally {
    runs.db.db.close();
  }
}
await main();
