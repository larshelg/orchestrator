import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { efforts } from "./reasoning.js";
import type { Job } from "./acp-runs.js";
import type { Agent } from "./acp-driver.js";
const option = z.object({
  id: z.string(),
  currentValue: z.string(),
  options: z.array(z.object({ value: z.string() })),
});
const settings = z.object({ configOptions: z.array(option) });
export function verifyGeminiSettings(result: unknown, job: Job) {
  const { configOptions } = settings.parse(result);
  for (const [id, expected] of [
    ["model", job.model],
    ["thought_level", job.effort],
  ] as const) {
    const found = configOptions.filter((o) => o.id === id);
    if (
      found.length !== 1 ||
      !expected ||
      found[0]?.currentValue !== expected ||
      !found[0].options.some((o) => o.value === expected)
    )
      throw Error("Unconfirmed Gemini settings.");
  }
}
const stop = z.object({
  stopReason: z.enum([
    "end_turn",
    "max_tokens",
    "max_turn_requests",
    "refusal",
    "cancelled",
  ]),
  usage: z.object({ totalTokens: z.number().int().nonnegative() }).optional(),
});
const packet = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  method: z.string().optional(),
  result: z.unknown().optional(),
  error: z.unknown().optional(),
  params: z.unknown().optional(),
});
const event = z.object({
  sessionId: z.string(),
  update: z.object({
    sessionUpdate: z.enum(["tool_call", "tool_call_update"]),
    status: z.enum(["pending", "in_progress", "completed", "failed"]),
  }),
});

type GeminiChecks = {
  check: (result: unknown) => void;
  canSend: () => boolean;
  allow: (params: unknown, session: string) => string | undefined;
};
export function stdioAgent(
  job: Job,
  activity: (kind: string) => void,
  child: ChildProcessWithoutNullStreams,
  cwd: string,
  cleanup: () => void,
  gemini?: GeminiChecks,
): Agent {
  let configured = false;
  let busy = false,
    cancelled = false;
  child.stderr.resume();
  let id = 0,
    session = "",
    alive = true;
  let pending:
    | { resolve: (v: unknown) => void; reject: (err: Error) => void }
    | undefined;
  function lost() {
    alive = false;
    pending?.reject(Error("ACP disconnected."));
    pending = undefined;
  }
  child.on("error", lost);
  child.stdin.on("error", lost);
  const exited = new Promise<void>((resolve) =>
    child.once("close", () => {
      lost();
      resolve();
    }),
  );
  const write = (payload: object) =>
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...payload })}\n`);
  createInterface({ input: child.stdout }).on("line", (line) => {
    try {
      const m = packet.parse(JSON.parse(line));
      if (m.method) {
        if (m.id !== undefined) {
          if (m.method === "session/request_permission") {
            const optionId =
              busy && !cancelled && gemini?.canSend()
                ? gemini.allow(m.params, session)
                : undefined;
            write({
              id: m.id,
              result: {
                outcome: optionId
                  ? { outcome: "selected", optionId }
                  : { outcome: "cancelled" },
              },
            });
          } else
            write({
              id: m.id,
              error: { code: -32601, message: "Unavailable" },
            });
        }
        if (gemini && configured && m.method === "session/update") {
          const change = z
            .object({
              sessionId: z.literal(session),
              update: z.object({
                sessionUpdate: z.literal("config_option_update"),
                configOptions: z.unknown(),
              }),
            })
            .safeParse(m.params);
          if (change.success) verifyGeminiSettings(change.data.update, job);
        }
        if (busy && m.method === "session/update") {
          const result = event.safeParse(m.params);
          if (result.success && result.data.sessionId === session)
            activity(result.data.update.status);
        }
        return;
      }
      if (pending && m.id === id) {
        if (m.error) pending.reject(Error("ACP request rejected."));
        else pending.resolve(m.result);
        pending = undefined;
      }
    } catch {
      cancelled = true;
      lost();
    }
  });
  const call = (method: string, params: object) =>
    new Promise<unknown>((resolve, reject) => {
      if (!alive || pending || cancelled) throw Error("ACP unavailable.");
      pending = { resolve, reject };
      write({ id: ++id, method, params });
    });
  let closing: Promise<void> | undefined;
  async function shutdown() {
    cancelled = true;
    child.stdin.end();
    const term = setTimeout(() => child.kill(), 1000);
    const kill = setTimeout(() => child.kill("SIGKILL"), 3000);
    await exited;
    clearTimeout(term);
    clearTimeout(kill);
    cleanup();
  }
  return {
    alive: () => alive,
    close: () => (closing ??= shutdown()),
    cancel() {
      cancelled = true;
      if (busy && alive)
        write({ method: "session/cancel", params: { sessionId: session } });
    },
    async start() {
      const handshake = z
        .object({
          protocolVersion: z.literal(1),
          agentInfo: z.unknown().optional(),
        })
        .parse(
          await call("initialize", {
            protocolVersion: 1,
            clientCapabilities: {},
            clientInfo: { name: "coordinator", version: "1" },
          }),
        );
      if (gemini)
        z.object({
          name: z.literal("Antigravity ACP Server"),
          version: z.literal("1.6.1"),
        }).parse(handshake.agentInfo);
      const db = process.env.COORDINATOR_DB;
      if (!db) throw Error("Missing explicit Coordinator database.");
      const server = {
        name: "coordinator",
        command: process.execPath,
        args: [
          fileURLToPath(
            new URL(
              import.meta.url.endsWith(".mjs") ? "./acp.mjs" : "./acp.js",
              import.meta.url,
            ),
          ),
          "serve",
        ],
        env: [
          { name: "COORDINATOR_DB", value: db },
          {
            name: "COORDINATOR_ACP_JOB",
            value: JSON.stringify({
              runId: job.runId,
              lease: job.lease,
              attemptId: job.attemptId,
            }),
          },
        ],
      };
      const result = await call("session/new", { cwd, mcpServers: [server] });
      gemini?.check(result);
      const created = settings
        .extend({ sessionId: z.string().min(1).max(200) })
        .parse(result);
      session = created.sessionId;
      let options = created.configOptions;
      const effortKey = gemini ? "thought_level" : "effort";
      const current = (key: string) => options.find((o) => o.id === key);
      for (const [key, value] of [
        ["model", job.model],
        [effortKey, job.effort],
      ] as const) {
        if (!value) continue;
        if (!current(key)?.options.some((o) => o.value === value))
          throw Error("Unavailable ACP option.");
        options = settings.parse(
          await call("session/set_config_option", {
            sessionId: session,
            configId: key,
            value,
          }),
        ).configOptions;
        if (current(key)?.currentValue !== value)
          throw Error("ACP option mismatch.");
      }
      if (gemini) verifyGeminiSettings({ configOptions: options }, job);
      configured = true;
      return {
        session,
        model: z.string().parse(current("model")?.currentValue),
        effort: z.enum(efforts).parse(current(effortKey)?.currentValue),
      };
    },
    async prompt(text) {
      busy = true;
      try {
        if (gemini && !gemini.canSend()) throw Error("Inactive Gemini turn.");
        const result = stop.parse(
          await call("session/prompt", {
            sessionId: session,
            prompt: [{ type: "text", text }],
          }),
        );
        return {
          reason: result.stopReason,
          tokens: result.usage?.totalTokens ?? null,
        };
      } finally {
        busy = false;
      }
    },
  };
}
