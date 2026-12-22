// Offline Skybridge host and independent loopback receiver for Stage 16 tests.
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { z } from "zod";
import { reviewListener } from "../dist/dot-events.js";
import { reviewRoute } from "./dot-recovery.mjs";

const name = "coordinator.attention_required";
const post = z.union([
  z.strictObject({
    type: z.literal("verification"),
    challenge: z.string().min(1),
  }),
  z.strictObject({
    eventId: z.string().min(1),
    name: z.literal(name),
    data: z.strictObject({ reference: z.uuid(), reason: z.literal("review") }),
    timestamp: z.iso.datetime(),
    cursor: z.null(),
  }),
]);

// Simulate only the host. Run the real stateless MCP request handler, with
// identity supplied by the transport, never by JSON-RPC arguments.
export async function rpc(app, method, params, authInfo) {
  const server = await app.createServerInstance();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    const request = new Request("https://coordinator.invalid/mcp", {
      method: "POST",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const response = await transport.handleRequest(request, { authInfo });
    const { result, error } = await response.json();
    if (error) throw Error(`MCP rejected ${method} (${error.code})`);
    if (result?.isError) throw Error("Tool rejected");
    return result;
  } finally {
    await server.close();
  }
}

export async function reviewHost(
  t,
  p,
  session,
  { challenge, proof, queue = p.queue },
  echo = (value) => value,
) {
  const subject = randomUUID();
  let key = randomBytes(32);
  const received = [];
  const receiver = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const id = req.headers["webhook-id"];
    const timestamp = req.headers["webhook-timestamp"];
    const signature = createHmac("sha256", key)
      .update(`${id}.${timestamp}.${body}`)
      .digest("base64");
    if (
      req.method !== "POST" ||
      req.url !== "/hook" ||
      !/^\d+$/.test(timestamp) ||
      req.headers["webhook-signature"] !== `v1,${signature}`
    ) {
      received.push({ invalid: true });
      return res.writeHead(400).end();
    }
    const event = post.parse(JSON.parse(body));
    received.push({ id, sub: req.headers["x-mcp-subscription-id"], event });
    if ("challenge" in event)
      return res.end(
        JSON.stringify({ challenge: await echo(event.challenge) }),
      );
    res.writeHead(202).end();
  });
  receiver.listen(0, "127.0.0.1");
  await once(receiver, "listening");
  t.after(() => new Promise((resolve) => receiver.close(resolve)));
  const callback = `http://127.0.0.1:${receiver.address().port}/hook`;
  const create = (grant) =>
    reviewListener(
      { subject, queue, challenge, callback },
      reviewRoute(grant, () => true),
    );
  let listener = create(p);
  t.after(() => listener.close());
  const auth = {
    token: randomUUID(),
    clientId: "test",
    scopes: [],
    extra: { subject },
  };
  const call = (method, params, identity = auth) =>
    rpc(listener.app, method, params, identity);
  const filter = { queue, challenge };
  const delivery = {
    mode: "webhook",
    url: callback,
    secret: `whsec_${key.toString("base64")}`,
  };
  const subscribe = (changes, identity) =>
    call(
      "events/subscribe",
      { name, arguments: filter, delivery, ...changes },
      identity,
    );
  const unsubscribe = () =>
    call("events/unsubscribe", {
      name,
      arguments: filter,
      delivery: { url: callback },
    });
  const tool = async (tool, args, sid = session) =>
    (
      await call("tools/call", {
        name: tool,
        arguments: args,
        _meta: { "openai/session": sid },
      })
    ).structuredContent;
  return {
    p,
    get listener() {
      return listener;
    },
    restart(grant) {
      listener.close();
      listener = create(grant);
    },
    refresh(ttlMs) {
      key = randomBytes(32);
      delivery.secret = `whsec_${key.toString("base64")}`;
      return subscribe({ ttlMs });
    },
    replace(next) {
      listener.replace(reviewRoute(next, () => true));
    },
    received,
    call,
    subscribe,
    unsubscribe,
    tool,
    filter,
    delivery,
    auth,
    proof,
  };
}
