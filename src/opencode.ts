import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import {
  checkSubscription,
  miniMaxCredential,
  subscriptionSource,
} from "./minimax-credentials.js";
import type { Adapter } from "./acp-adapter.js";
import { miniMaxTools, relay, type Provider } from "./minimax-relay.js";
export { sendRequest } from "./minimax-relay.js";
import { stdioAgent } from "./acp-stdio.js";

import type { Job } from "./acp-runs.js";
import { models, requireProfile } from "./acp-provider.js";
import type { Agent } from "./acp-driver.js";

const executable = join(homedir(), ".local/opencode-v2/bin/opencode");
const version = "2.6.7";
// Restrict OpenCode and its private server to loopback. The parent owns
// the authenticated provider connection and the request ledger.
const sandbox = [
  "/usr/bin/sandbox-exec",
  "-p",
  '(version 1)(allow default)(deny network-outbound (remote ip "*:*"))(allow network-outbound (remote ip "localhost:*"))',
] as const;

// Inspect CLI capabilities without inheriting provider keys or user plugins.
export function probeOpenCode(
  binary = executable,
  launcher: readonly string[] = sandbox,
) {
  if (!existsSync(binary)) return { state: "missing" };
  const [program, ...prefix] = [...launcher, binary];
  const home = mkdtempSync(join(tmpdir(), "coord-probe-"));
  const probe = (args: string[]) =>
    spawnSync(program, [...prefix, ...args], {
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
    if (v.status !== 0) return { state: "unavailable" };
    if (v.stdout.trim() !== `opencode v${version}`)
      return { state: "incompatible" };
    const h = probe(["acp", "--help"]);
    if (h.error && "code" in h.error && h.error.code === "ETIMEDOUT")
      return { state: "timeout" };
    const help = `${h.stdout}\n${h.stderr}`;
    if (h.status !== 0 || !/^\s*opencode acp \[flags\]\s*$/m.test(help))
      return { state: "incompatible", version };
    return { state: "available", version };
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
  // Only M3 has an implicit level. Flash requires a specific approved effort.
  const effort = job.effort ?? "none";
  requireProfile(job.model, effort);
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
    for (const d of ["work", "home", "config/opencode", "tmp"])
      mkdirSync(join(root, d), { recursive: true });
    link = await relay(job, {
      ...provider,
      canSend: () => busy && !cancelled && provider.canSend(),
    });
    const variant =
      effort === "none"
        ? { id: effort }
        : { id: effort, body: { output_config: { effort } } };
    const config = {
      model: job.model,
      providers: {
        minimax: {
          settings: { baseURL: link.url },
          models: {
            [job.model.split("/")[1]]: { variants: [variant] },
          },
        },
      },
      policies: [
        { action: "provider.use", resource: "*", effect: "deny" },
        { action: "provider.use", resource: "minimax", effect: "allow" },
        { action: "mcp.use", resource: "*", effect: "deny" },
        { action: "mcp.use", resource: "coordinator", effect: "allow" },
        { action: "plugin.use", resource: "*", effect: "deny" },
        { action: "skill.use", resource: "*", effect: "deny" },
      ],
      permissions: [
        { action: "*", resource: "*", effect: "deny" },
        ...miniMaxTools(job).map((action) => ({
          action,
          resource: "*",
          effect: "allow",
        })),
      ],
      share: "disabled",
      update: "disable",
      agents: {
        title: { disabled: true },
        summary: { disabled: true },
        build: { steps: 6 },
      },
    };
    writeFileSync(
      join(root, "config/opencode/opencode.json"),
      JSON.stringify(config),
    );
    const [program, ...prefix] = sandbox;
    const child = spawn(program, [...prefix, executable, "acp"], {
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
        OPENCODE_DISABLE_FREE_MODELS: "1",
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
    const agent = stdioAgent(
      { ...job, effort },
      activity,
      child,
      cwd,
      cleanup,
      {
        modelKey: "model",
        effortKey: "effort",
        checkAgent(info) {
          z.object({
            name: z.literal("OpenCode"),
            version: z.literal(version),
          }).parse(info);
        },
        canSend: () => !!provider.canSend(),
      },
    );
    link.signal.addEventListener("abort", () => agent.cancel(), { once: true });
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
