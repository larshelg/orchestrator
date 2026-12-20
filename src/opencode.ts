import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  copyFileSync,
  statSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { Job } from "./acp-runs.js";
import { models, type Charge } from "./acp-provider.js";
import type { Agent } from "./acp-driver.js";
import { efforts } from "./reasoning.js";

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
    if (v.status !== 0 || !/^\d+\.\d+\.\d+[-+.\w]*$/.test(v.stdout.trim()))
      return { state: "unavailable" };
    const version = v.stdout.trim();
    const h = probe(["acp", "--help"]);
    // OpenCode 1.18.18 writes successful help output to stderr.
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

function permissions(job: Job) {
  return {
    "*": "deny",
    coordinator_update_progress: "allow",
    coordinator_report_blocker: "allow",
    coordinator_complete_task: "allow",
    coordinator_fail_task: "allow",
    ...(job.workspace
      ? { coordinator_read_file: "allow", coordinator_submit_changes: "allow" }
      : {}),
  } as const;
}
const endpoint = "https://api.minimax.io/anthropic/v1/messages";
type Provider = {
  key: string;
  canSend: () => string | false;
  reserve: (turn: string, charge: Charge) => () => void;
  transport?: typeof fetch;
};

// Shared by the real relay and scripted transports. Never hold SQLite open
// across fetch. An error, disconnect or crash retains the reservation.
export async function sendRequest(
  job: Job,
  provider: Provider,
  token: string,
  turn: string,
  body: string,
  signal = new AbortController().signal,
) {
  const input = z
    .looseObject({
      model: z.literal(job.model.split("/")[1]),
      stream: z.literal(true),
      max_tokens: z.int().positive(),
      output_config: z
        .looseObject({ effort: z.string().optional() })
        .optional(),
      tools: z
        .array(
          z.looseObject({
            name: z.enum(
              Object.keys(permissions(job)).filter((k) => k !== "*"),
            ),
          }),
        )
        .min(1),
    })
    .parse(JSON.parse(body));

  input.max_tokens = Math.min(input.max_tokens, 4096);
  const payload = JSON.stringify(input);
  if (
    payload.includes(token) ||
    payload.includes(provider.key) ||
    payload.includes(job.lease) ||
    provider.canSend() !== turn ||
    signal.aborted
  )
    throw Error("Invalid local request.");
  const effort =
    input.output_config?.effort ?? (job.model === models[0] ? "none" : "");
  const complete = provider.reserve(turn, {
    effort,
    inputBytes: Buffer.byteLength(payload),
    outputTokens: input.max_tokens,
  });
  const response = await (provider.transport ?? fetch)(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
      Authorization: `Bearer ${provider.key}`,
    },
    body: payload,
    signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
    redirect: "error",
  });
  return { response, complete };
}

// Pass a private local token to OpenCode. Only this process needs the provider key.
// No endpoint, executable, extra directory or environment comes from a board request.
async function relay(job: Job, provider: Provider) {
  const token = randomBytes(32).toString("hex");
  const abort = new AbortController();
  const service = createServer(async (req, res) => {
    try {
      const turn = provider.canSend();
      if (
        !turn ||
        req.method !== "POST" ||
        req.url !== "/v1/messages" ||
        (req.headers["x-api-key"] !== token &&
          req.headers.authorization !== `Bearer ${token}`)
      )
        throw Error();
      let body = "";
      req.setEncoding("utf8");
      for await (const b of req) {
        body += b;
        if (body.length > 500000) throw Error();
      }
      const { response, complete } = await sendRequest(
        job,
        provider,
        token,
        turn,
        body,
        abort.signal,
      );
      if (!response.ok || !response.body) throw Error();
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      for await (const chunk of response.body) res.write(chunk);
      complete();
      res.end();
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end("{}");
    }
  });
  service.listen(0, "127.0.0.1");
  await once(service, "listening");
  const addr = service.address();
  if (!addr || typeof addr === "string") throw Error("Missing local port.");
  return {
    url: `http://127.0.0.1:${addr.port}/v1`,
    token,
    close() {
      abort.abort();
      service.close();
      service.closeAllConnections();
    },
  };
}

const option = z.object({
  id: z.string(),
  currentValue: z.string(),
  options: z.array(z.object({ value: z.string() })),
});
const settings = z.object({ configOptions: z.array(option) });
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

// One outstanding client request. Only allowlisted tool lifecycle metadata is
// forwarded to the board. Never persist raw updates or model reasoning.
export async function openCode(
  job: Job,
  activity: (kind: string) => void,
  provider: Provider,
): Promise<Agent> {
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
            if (m.method === "session/request_permission")
              write({
                id: m.id,
                result: { outcome: { outcome: "cancelled" } },
              });
            else
              write({
                id: m.id,
                error: { code: -32601, message: "Unavailable" },
              });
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
        z.object({ protocolVersion: z.literal(1) }).parse(
          await call("initialize", {
            protocolVersion: 1,
            clientCapabilities: {},
            clientInfo: { name: "coordinator", version: "1" },
          }),
        );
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
            { name: "COORDINATOR_ACP_JOB", value: JSON.stringify(job) },
          ],
        };
        const created = settings
          .extend({ sessionId: z.string().min(1).max(200) })
          .parse(await call("session/new", { cwd, mcpServers: [server] }));
        session = created.sessionId;
        let options = created.configOptions;
        const current = (key: string) => options.find((o) => o.id === key);
        for (const [key, value] of [
          ["model", job.model],
          ["effort", job.effort],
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
        return {
          session,
          model: z.string().parse(current("model")?.currentValue),
          effort: z.enum(efforts).parse(current("effort")?.currentValue),
        };
      },
      async prompt(text) {
        busy = true;
        try {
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
  } catch (error) {
    cleanup();
    throw error;
  }
}
