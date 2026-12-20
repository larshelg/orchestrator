import { version as productVersion } from "./runtime.js";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { efforts } from "./reasoning.js";
import type { Job } from "./acp-runs.js";
import type { Agent } from "./acp-driver.js";
type SessionPolicy = {
  modelKey: string;
  effortKey: string;
  checkAgent?: (info: unknown) => void;
  checkSession?: (result: unknown) => void;
  canSend: () => boolean;
  allow?: (params: unknown, session: string) => string | undefined;
};
const choice = z.object({ value: z.string() });
const option = z.object({
  id: z.string(),
  type: z.literal("select").optional(),
  currentValue: z.string(),
  options: z.union([
    z.array(choice),
    z
      .array(z.object({ options: z.array(choice) }))
      .transform((groups) => groups.flatMap((g) => g.options)),
  ]),
});
const settings = z.object({ configOptions: z.array(z.unknown()) });
function select(result: unknown, id: string) {
  const found = settings
    .parse(result)
    .configOptions.filter(
      (o) => z.object({ id: z.literal(id) }).safeParse(o).success,
    );
  if (found.length !== 1) throw Error("Missing or ambiguous ACP setting.");
  return option.parse(found[0]);
}
export function verifySettings(
  result: unknown,
  job: Job,
  policy: Pick<SessionPolicy, "modelKey" | "effortKey">,
) {
  const model = select(result, policy.modelKey);
  const effort = select(result, policy.effortKey);
  if (
    model.id === effort.id ||
    model.currentValue !== job.model ||
    (job.effort && effort.currentValue !== job.effort) ||
    [model, effort].some(
      (o) => o.options.filter((v) => v.value === o.currentValue).length !== 1,
    )
  )
    throw Error("Unconfirmed ACP settings.");
  return {
    model: model.currentValue,
    effort: z.enum(efforts).parse(effort.currentValue),
  };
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
  jsonrpc: z.literal("2.0"),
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

export function stdioAgent(
  job: Job,
  activity: (kind: string) => void,
  child: ChildProcessWithoutNullStreams,
  cwd: string,
  cleanup: () => void,
  policy: SessionPolicy,
): Agent {
  let configured: ReturnType<typeof verifySettings> | undefined;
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
      if (!alive) return;
      const m = packet.parse(JSON.parse(line));
      if (m.method) {
        if (m.id !== undefined) {
          if (m.method === "session/request_permission") {
            const optionId =
              alive && busy && !cancelled && policy.canSend()
                ? policy.allow?.(m.params, session)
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
        if (configured && m.method === "session/update") {
          const change = z
            .object({
              sessionId: z.literal(session),
              update: z.object({
                sessionUpdate: z.literal("config_option_update"),
                configOptions: z.unknown(),
              }),
            })
            .safeParse(m.params);
          if (change.success)
            verifySettings(
              change.data.update,
              { ...job, ...configured },
              policy,
            );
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
          agentCapabilities: z.object({}),
          agentInfo: z.unknown().optional(),
        })
        .parse(
          await call("initialize", {
            protocolVersion: 1,
            clientCapabilities: {},
            clientInfo: { name: "coordinator", version: productVersion },
          }),
        );
      policy.checkAgent?.(handshake.agentInfo);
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
      policy.checkSession?.(result);
      session = z
        .object({ sessionId: z.string().min(1).max(200) })
        .parse(result).sessionId;
      let current = result;
      for (const [key, value] of [
        [policy.modelKey, job.model],
        [policy.effortKey, job.effort],
      ] as const) {
        if (!value) continue;
        if (
          select(current, key).options.filter((o) => o.value === value)
            .length !== 1
        )
          throw Error("Unavailable ACP option.");
        current = await call("session/set_config_option", {
          sessionId: session,
          configId: key,
          value,
        });
        if (select(current, key).currentValue !== value)
          throw Error("ACP option mismatch.");
      }
      configured = verifySettings(current, job, policy);
      return { session, ...configured };
    },
    async prompt(text) {
      busy = true;
      try {
        if (!configured || !policy.canSend()) throw Error("Inactive ACP turn.");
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
