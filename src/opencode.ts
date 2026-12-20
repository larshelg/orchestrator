import { spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  statSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";

import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import {
  checkSubscription,
  miniMaxCredential,
  subscriptionSource,
} from "./minimax-credentials.js";
import type { Adapter } from "./acp-adapter.js";
import { relay, permissions, type Provider } from "./minimax-relay.js";
export { sendRequest } from "./minimax-relay.js";
import { stdioAgent } from "./acp-stdio.js";

import type { Job } from "./acp-runs.js";
import { models, requireProfile } from "./acp-provider.js";
import type { Agent } from "./acp-driver.js";

const executable = "/opt/homebrew/bin/opencode";
const catalog = join(homedir(), ".cache/opencode/models.json");

// Inspect CLI capabilities without inheriting provider keys or user plugins.
export function probeOpenCode(binary = executable) {
  const home = mkdtempSync(join(tmpdir(), "coord-probe-"));
  const probe = (args: string[]) =>
    spawnSync(binary, args, {
      encoding: "utf8",
      timeout: 4000,
      cwd: home,
      env: {
        HOME: home,
        PATH: "/opt/homebrew/bin:/usr/bin:/bin",
        OPENCODE_DISABLE_MODELS_FETCH: "1",
        OPENCODE_DISABLE_AUTOUPDATE: "1",
        OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
      },
    });
  try {
    const v = probe(["--version"]);
    if (v.error && "code" in v.error && v.error.code === "ENOENT")
      return { state: "missing" };
    if (v.error && "code" in v.error && v.error.code === "ETIMEDOUT")
      return { state: "timeout" };
    if (v.status !== 0 || !/^\d+\.\d+\.\d+[-+.\w]*$/.test(v.stdout.trim()))
      return { state: "unavailable" };
    const version = v.stdout.trim();
    if (!version.startsWith("1.")) return { state: "incompatible" };
    const h = probe(["acp", "--help"]);
    // OpenCode 1.18.18 writes successful help output to stderr.
    if (h.error && "code" in h.error && h.error.code === "ETIMEDOUT")
      return { state: "timeout" };
    const help = `${h.stdout}\n${h.stderr}`;
    if (h.status !== 0 || !help.includes("--pure") || !help.includes("--cwd"))
      return { state: "incompatible", version };
    return {
      state: statSync(catalog, { throwIfNoEntry: false })?.isFile()
        ? "available"
        : "missing_catalog",
      version,
    };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

// One outstanding client request. Only allowlisted tool lifecycle metadata is
// forwarded to the board. Never persist raw updates or model reasoning.
export async function openCode(
  job: Job,
  activity: (kind: string) => void,
  provider: Provider,
): Promise<Agent> {
  if (job.harness !== "opencode") throw Error("Expected an OpenCode job.");
  const root = mkdtempSync(join(tmpdir(), "coord-opencode-"));
  const cwd = join(root, "work");
  let link: Awaited<ReturnType<typeof relay>> | undefined;
  let busy = false,
    cancelled = false;
  const cleanup = () => {
    link?.close();
    rmSync(root, { recursive: true, force: true });
  };
  try {
    for (const d of [
      "work",
      "home",
      "cache/opencode",
      "config/opencode",
      "tmp",
    ])
      mkdirSync(join(root, d), { recursive: true });
    copyFileSync(catalog, join(root, "cache/opencode/models.json"));
    link = await relay(job, {
      ...provider,
      canSend: () => busy && !cancelled && provider.canSend(),
    });
    const config = {
      provider: { minimax: { options: { baseURL: link.url } } },
      model: job.model,
      small_model: job.model,
      enabled_providers: ["minimax"],
      share: "disabled",
      autoupdate: false,
      agent: {
        title: { disable: true },
        summary: { disable: true },
        build: { steps: 6 },
      },
      permission: permissions(job),
    };
    writeFileSync(
      join(root, "config/opencode/opencode.json"),
      JSON.stringify(config),
    );
    const child = spawn(executable, ["acp", "--pure", "--cwd", cwd], {
      cwd,
      env: {
        MINIMAX_API_KEY: link.token,
        PATH: "/opt/homebrew/bin:/usr/bin:/bin",
        HOME: join(root, "home"),
        TMPDIR: join(root, "tmp"),
        XDG_CONFIG_HOME: join(root, "config"),
        XDG_DATA_HOME: join(root, "data"),
        XDG_STATE_HOME: join(root, "state"),
        XDG_CACHE_HOME: join(root, "cache"),
        OPENCODE_DISABLE_MODELS_FETCH: "1",
        OPENCODE_DISABLE_AUTOUPDATE: "1",
        OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
        OPENCODE_DISABLE_PROJECT_CONFIG: "1",
        OPENCODE_DISABLE_CLAUDE_CODE: "1",
        OPENCODE_DISABLE_EXTERNAL_SKILLS: "1",
        OPENCODE_DISABLE_LSP_DOWNLOAD: "1",
        OPENCODE_DISABLE_SHARE: "1",
      },
    });
    const agent = stdioAgent(job, activity, child, cwd, cleanup, {
      modelKey: "model",
      effortKey: "effort",
      canSend: () => !!provider.canSend(),
    });
    return {
      ...agent,
      cancel() {
        cancelled = true;
        agent.cancel();
      },
      async prompt(text) {
        busy = true;
        try {
          return await agent.prompt(text);
        } finally {
          busy = false;
        }
      },
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}

export const openCodeAdapter: Adapter = {
  id: "opencode",
  label: "OpenCode",
  provider: "minimax",
  models,
  validate: requireProfile,
  probe: probeOpenCode,
  policy: { unit: "requests" },
  instructions(paths) {
    return (
      (paths
        ? `Owned files: ${JSON.stringify(paths)}. Use coordinator_read_file for assigned files. Submit one final patch with coordinator_submit_changes using full text. Include report with summary and evidence in that submission when ready. A messageId means your report has been sent. Only use coordinator_complete_task separately if you submitted without report. No shell or other files.`
        : "Use only the assigned Coordinator tools.") +
      "\nSubmit your answer with evidence via coordinator_complete_task, or report a blocker or failure."
    );
  },
  async prepare({ runs, reviewer, environmentKey }) {
    const subscription =
      process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE === subscriptionSource;
    const key = miniMaxCredential(environmentKey);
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
    return {
      subscription,
      create: (job, activity, canSend, reserve) =>
        openCode(job, activity, { key, canSend, reserve, subscription }),
    };
  },
};
