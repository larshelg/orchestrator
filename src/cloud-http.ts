import { timingSafeEqual } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { once } from "node:events";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { createLocalJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { workerScope, workerServer } from "./cloud-tools.js";
import type { Store } from "./store.js";
import type { installedGrants } from "./cloud-grants.js";

const https = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = new URL(value);
  return (
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash &&
    !/[\s"\\]/.test(value)
  );
});
export const accountSchema = z.strictObject({
  issuer: https,
  resource: https.refine((value) => new URL(value).pathname.endsWith("/mcp")),
  subject: z.string().trim().min(1),
  // Only public RSA verification material. Never fetch a URL from a token.
  jwks: z.strictObject({
    keys: z
      .array(
        z.strictObject({
          kty: z.literal("RSA"),
          kid: z.string().min(1),
          n: z.base64url(),
          e: z.base64url(),
          alg: z.literal("RS256").optional(),
          use: z.literal("sig").optional(),
        }),
      )
      .min(1),
  }),
});
type Account = z.infer<typeof accountSchema>;

function verifyAccount(account: Account) {
  const keys = createLocalJWKSet(account.jwks);
  return async (authorization?: string) => {
    const bearer = authorization?.match(/^Bearer ([^\s]+)$/i);
    if (!bearer) return false;
    try {
      const { payload, protectedHeader } = await jwtVerify(bearer[1], keys, {
        algorithms: ["RS256"],
        typ: "at+jwt",
        issuer: account.issuer,
        audience: account.resource,
        subject: account.subject,
        requiredClaims: ["exp", "iat", "scope"],
      });
      return Boolean(
        protectedHeader.kid &&
          payload.iat &&
          payload.iat <= Date.now() / 1000 &&
          typeof payload.scope === "string" &&
          payload.scope.split(" ").includes(workerScope),
      );
    } catch {
      return false;
    }
  };
}

const discovery = z.object({
  method: z.enum([
    "initialize",
    "notifications/initialized",
    "tools/list",
    "ping",
  ]),
});
type Access =
  { mode: "oauth"; account: Account } | { mode: "private"; secret: string };
function policy(access: Access) {
  if (access.mode === "private") {
    const expected = Buffer.from(access.secret);
    if (expected.length !== 64) throw Error("Missing tunnel credential.");
    return {
      authorized: async (req: IncomingMessage) => {
        const supplied = req.headers["x-coordinator-link"];
        if (
          typeof supplied !== "string" ||
          req.headers.authorization !== undefined
        )
          return false;
        const actual = Buffer.from(supplied);
        return (
          actual.length === expected.length && timingSafeEqual(actual, expected)
        );
      },
    };
  }
  const { account } = access;
  const check = verifyAccount(account);
  const resource = new URL(account.resource);
  const path = "/.well-known/oauth-protected-resource";
  return {
    authorized: (req: IncomingMessage) => check(req.headers.authorization),
    paths: [path, `${path}/mcp`, path + resource.pathname],
    challenge: `Bearer resource_metadata="${resource.origin}${path}${resource.pathname}", scope="${workerScope}"`,
    metadata: {
      resource: account.resource,
      authorization_servers: [account.issuer],
      scopes_supported: [workerScope],
      bearer_methods_supported: ["header"],
    },
  };
}

const maxBytes = 8 * 1024 * 1024;
export async function listenCloud(
  store: Store,
  grants: ReturnType<typeof installedGrants>,
  id: string,
  access: Access,
) {
  const security = policy(access);
  let origin = "";
  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("cache-control", "no-store");
    function end(status: number, body?: object) {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(body ? JSON.stringify(body) : undefined);
    }
    if (`http://${req.headers.host}` !== origin || req.headers.origin)
      return end(403);
    if (req.method === "GET" && security.paths?.includes(req.url ?? ""))
      return end(200, security.metadata);
    if (req.url !== "/mcp") return end(404);
    if (req.method !== "POST") return end(405);
    if (
      req.headers["content-type"]?.split(";")[0].trim() !== "application/json"
    )
      return end(415);
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      if (size > maxBytes) return end(413);
      chunks.push(bytes);
    }
    const body = Buffer.concat(chunks).toString("utf8");
    const message: unknown = JSON.parse(body);
    if (!z.object({ method: z.string() }).safeParse(message).success)
      return end(400);
    if (
      !discovery.safeParse(message).success &&
      !(await security.authorized(req))
    ) {
      if (!security.challenge) return end(403);
      res.setHeader("www-authenticate", security.challenge);
      return end(401);
    }
    // Use a fresh stateless transport. Only the checked session hint in MCP
    // params reaches a tool. Never pass the inbound authorization header.
    const headers = new Headers({
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    });
    const version = req.headers["mcp-protocol-version"];
    if (typeof version === "string")
      headers.set("mcp-protocol-version", version);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: maxBytes,
    });
    const server = workerServer(store, grants, id, access.mode);
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(
        new Request(`${origin}/mcp`, { method: "POST", body, headers }),
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
    } finally {
      await server.close();
    }
  }
  const http = createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    (req, res) => {
      void handle(req, res).catch(() => {
        if (!res.headersSent) res.writeHead(400);
        res.end();
      });
    },
  );
  if (access.mode === "private") {
    // A per-run socket in an owner-only directory. No unauthenticated TCP endpoint.
    const folder = mkdtempSync("/tmp/coordinator-mcp-");
    const socket = join(folder, "mcp.sock");
    origin = "http://127.0.0.1";
    try {
      http.listen(socket);
      await once(http, "listening");
      return {
        url: `${origin}/mcp`,
        link: { socket, secret: access.secret },
        close() {
          http.close();
          http.closeAllConnections();
          rmSync(folder, { recursive: true, force: true });
        },
      };
    } catch (error) {
      http.close();
      rmSync(folder, { recursive: true, force: true });
      throw error;
    }
  }
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const address = http.address();
  if (!address || typeof address === "string")
    throw Error("Expected a loopback listener.");
  origin = `http://127.0.0.1:${address.port}`;
  return {
    url: `${origin}/mcp`,
    close() {
      http.close();
      http.closeAllConnections();
    },
  };
}
