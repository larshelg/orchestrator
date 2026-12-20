import { spawn, spawnSync } from "node:child_process";
import {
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
    if (signed.status !== 0) return { state: "unverified" };
    const v = spawnSync(binary, ["--version"], opts);
    if (v.status !== 0 || v.stdout.trim() !== version)
      return { state: "incompatible" };
    return { state: "available", version };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function allowed(job: Job) {
  return [
    "update_progress",
    "report_blocker",
    "complete_task",
    "fail_task",
    ...(job.workspace ? ["read_file", "submit_changes"] : []),
  ];
}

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
      check(result) {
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
