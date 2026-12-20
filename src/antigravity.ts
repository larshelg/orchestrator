import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { Job } from "./acp-runs.js";
import { stdioAgent } from "./acp-stdio.js";

const binary = join(homedir(), ".local/bin/agy");
const version = "1.6.1";
const flags = [
  "--process-per-session",
  "--sandbox",
  "--disable-telemetry",
  "--include-default-customizations=false",
];
const env = (home: string, temp: string) => ({
  HOME: home,
  PATH: "/usr/bin:/bin",
  TMPDIR: temp,
});
export function probeAntigravity() {
  if (!existsSync(binary)) return { state: "missing" };
  const root = mkdtempSync(join(tmpdir(), "coord-agy-probe-"));
  try {
    const opts = {
      cwd: root,
      env: env(root, root),
      encoding: "utf8" as const,
      timeout: 8000,
    };
    const signed = spawnSync(
      "/usr/bin/codesign",
      [
        "--verify",
        "--strict",
        '-R=anchor apple generic and certificate leaf[subject.OU] = "EQHXZ8M8AV"',
        binary,
      ],
      opts,
    );
    if (
      signed.error &&
      "code" in signed.error &&
      signed.error.code === "ETIMEDOUT"
    )
      return { state: "timeout" };
    if (signed.status !== 0) return { state: "unverified" };
    const v = spawnSync(binary, ["--version"], opts);
    if (v.error && "code" in v.error && v.error.code === "ETIMEDOUT")
      return { state: "timeout" };
    if (v.status !== 0 || v.stdout.trim() !== version)
      return { state: "incompatible" };
    return { state: "available", version };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

import { type Adapter, workerTools } from "./acp-adapter.js";
import { geminiModels, validateGeminiGrant } from "./gemini-grants.js";
const allowed = (job: Job) => workerTools(!!job.workspace);

const input = z.object({
  ServerName: z.literal("coordinator"),
  ToolName: z.string(),
  Arguments: z.record(z.string(), z.unknown()),
});
const permission = z.object({
  sessionId: z.string(),
  toolCall: z.object({
    name: z.literal("call_mcp_tool"),
    args: input,
    rawInput: input,
  }),
  options: z.array(z.object({ optionId: z.string().min(1), kind: z.string() })),
});
export function allowOnce(params: unknown, session: string, job: Job) {
  const parsed = permission.safeParse(params);
  if (!parsed.success || parsed.data.sessionId !== session) return;
  const { args, rawInput } = parsed.data.toolCall;
  if (
    JSON.stringify(args) !== JSON.stringify(rawInput) ||
    !allowed(job).includes(args.ToolName)
  )
    return;
  const once = parsed.data.options.filter((o) => o.kind === "allow_once");
  if (
    once.length === 1 &&
    parsed.data.options.filter((o) => o.optionId === once[0]?.optionId)
      .length === 1
  )
    return once[0]?.optionId;
}

export function verifySession(result: unknown) {
  z.object({
    _meta: z.object({
      antigravity: z.object({
        tier: z.object({ id: z.literal("g1-pro-tier") }),
      }),
    }),
  }).parse(result);
}

// An empty workspace and a new Gemini directory keep project customizations
// apart from the CLI's own cached personal login. Never copy that login.
export function profile(root: string, job: Job) {
  const dir = join(root, "profile");
  const config = join(dir, "config");
  const work = join(root, "work");
  const cli = join(dir, "antigravity-cli");
  for (const path of [work, cli, join(config, "agents")])
    mkdirSync(path, { recursive: true });
  const files = new Map<string, string>();
  files.set(
    join(cli, "settings.json"),
    JSON.stringify({ useG1Credits: false }),
  );
  files.set(
    join(config, "config.json"),
    JSON.stringify({
      plugins: { swarm: { enabled: false } },
      userSettings: { useG1Credits: false },
    }),
  );
  files.set(
    join(config, "agents/scoped.md"),
    `---
name: scoped
description: Assigned Coordinator Worker
excludeDefaultComponents: true
tools: []
---
Use only the assigned coordinator MCP tools. Stop after sending a report.
`,
  );
  // Hooks are defense in depth. The scoped MCP server independently checks
  // the lease and ownership on every operation, including auto-approved calls.
  const hook = join(config, "guard.cjs");
  files.set(
    hook,
    `let permit=false;
 try {
   const event=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
   const call=event.toolCall;
   permit=event.modelName===${JSON.stringify(`${job.model}-${job.effort}`)} &&
     call.name==="call_mcp_tool" && call.args.ServerName==="coordinator" &&
     ${JSON.stringify(allowed(job))}.includes(call.args.ToolName);
 } catch {}
 console.log(permit?"{}":'{"decision":"deny","reason":"Outside assignment"}');
 `,
  );
  const quote = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
  const command = `${quote(process.execPath)} ${quote(hook)}`;
  files.set(
    join(config, "hooks.json"),
    JSON.stringify({
      scope: {
        PreToolUse: [{ matcher: ".*", hooks: [{ type: "command", command }] }],
      },
    }),
  );
  for (const [path, body] of files) writeFileSync(path, body, { mode: 0o600 });
  function verify() {
    for (const [path, body] of files)
      if (readFileSync(path, "utf8") !== body)
        throw Error("Antigravity profile changed.");
  }
  return { work, dir, verify };
}

export function antigravity(
  job: Job,
  activity: (kind: string) => void,
  canSend: () => string | false,
) {
  if (
    job.harness !== "antigravity" ||
    !job.effort ||
    probeAntigravity().state !== "available"
  )
    throw Error("Unverified Antigravity execution.");
  const root = mkdtempSync(join(tmpdir(), "coord-agy-"));
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  try {
    const { work, dir, verify } = profile(root, job);
    const child = spawn(
      binary,
      ["acp", ...flags, "--gemini-dir", dir, "--agent", "scoped"],
      { cwd: work, env: env(homedir(), root) },
    );
    return stdioAgent(job, activity, child, work, cleanup, {
      modelKey: "model",
      effortKey: "thought_level",
      checkAgent(info) {
        z.object({
          name: z.literal("Antigravity ACP Server"),
          version: z.literal(version),
        }).parse(info);
      },
      checkSession(result) {
        verifySession(result);
        verify();
      },
      canSend() {
        verify();
        return !!canSend();
      },
      allow: (params, session) => allowOnce(params, session, job),
    });
  } catch (e) {
    cleanup();
    throw e;
  }
}

export const antigravityAdapter: Adapter = {
  id: "antigravity",
  label: "Gemini",
  provider: "google",
  models: geminiModels,
  validate(model, effort) {
    if (
      !geminiModels.some((m) => m === model) ||
      !effort ||
      !["low", "medium", "high", "xhigh"].includes(effort)
    )
      throw Error("Unsupported Gemini model or reasoning level.");
  },
  policy: {
    unit: "turns",
    billing: "subscription",
    serial: true,
    controls: { useG1Credits: false },
    validateGrant: validateGeminiGrant,
  },
  probe: probeAntigravity,
  instructions(paths) {
    return (
      (paths
        ? "Use only the coordinator MCP server. Read assigned files with read_file. Submit full text for owned paths with submit_changes, including report with summary and evidence. Owned paths: " +
          JSON.stringify(paths)
        : "Use only the coordinator MCP server. Call complete_task with summary and evidence or report_blocker or fail_task. End the turn after reporting.") +
      "\nStop immediately after a report."
    );
  },
  async prepare() {
    return {
      subscription: true,
      create: async (job, activity, canSend) =>
        antigravity(job, activity, canSend),
    };
  },
};
