import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { z } from "zod";
import { checkSubscription } from "./minimax-credentials.js";
import { models, type Charge } from "./acp-provider.js";
import { workerTools } from "./acp-adapter.js";
import type { Job } from "./acp-runs.js";
export function miniMaxTools(job: Job) {
  return workerTools(!!job.workspace).map((name) => `coordinator_${name}`);
}
const endpoint = "https://api.minimax.io/anthropic/v1/messages";
export type Provider = {
  subscription?: boolean;
  key: string;
  canSend: () => string | false;
  reserve: (turn: string, charge: Charge) => (streamStop?: boolean) => void;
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
            name: z.enum(miniMaxTools(job)),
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
  if (provider.subscription) {
    await checkSubscription(provider.key, provider.transport, signal);
    if (signal.aborted || provider.canSend() !== turn)
      throw Error("Inactive subscription turn.");
  }
  const complete = provider.reserve(turn, {
    ...(provider.subscription ? { subscription: true } : {}),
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

const stopData = z.object({ type: z.literal("message_stop") });
// OpenCode can retry after HTTP EOF even if the stop header arrived. Require
// the complete Anthropic event. Inspect only its bounded data line.
export function streamObserver() {
  let partial = "",
    stop = false,
    confirmed = false,
    seen = false;
  return {
    feed(bytes: Uint8Array) {
      if (seen) return;
      const lines = (partial + Buffer.from(bytes).toString("latin1")).split(
        /\r?\n/,
      );
      const tail = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) {
          if (stop && confirmed) {
            seen = true;
            return;
          }
          stop = false;
          confirmed = false;
        } else if (line.startsWith("event:")) {
          stop = /^event: ?message_stop$/.test(line);
          confirmed = false;
        } else if (stop && line.startsWith("data:")) {
          try {
            confirmed =
              line.length <= 1024 &&
              stopData.safeParse(JSON.parse(line.slice(5))).success;
          } catch {
            confirmed = false;
          }
        }
      }
      partial = tail.slice(0, stop ? 1025 : 64);
    },
    seen: () => seen,
  };
}

// Pass a private local token to OpenCode. Only this process needs the provider key.
// No endpoint, executable, extra directory or environment comes from a board request.
export async function relay(job: Job, provider: Provider) {
  const token = randomBytes(32).toString("hex");
  const abort = new AbortController();
  const service = createServer(async (req, res) => {
    if (
      abort.signal.aborted ||
      req.method !== "POST" ||
      req.url !== "/v1/messages" ||
      (req.headers["x-api-key"] !== token &&
        req.headers.authorization !== `Bearer ${token}`)
    ) {
      res.writeHead(400).end("{}");
      return;
    }
    try {
      const turn = provider.canSend();
      if (!turn) throw Error();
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
      const stream = streamObserver();
      for await (const chunk of response.body) {
        stream.feed(chunk);
        res.write(chunk);
      }
      complete(stream.seen());
      // OpenCode 2 can retry after a clean HTTP EOF inside a tool argument.
      // Keep the original exchange visible and refuse another reservation.
      if (!stream.seen()) abort.abort();
      res.end();
    } catch {
      abort.abort();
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
    signal: abort.signal,
    close() {
      abort.abort();
      service.close();
      service.closeAllConnections();
    },
  };
}
