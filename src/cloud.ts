import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { approve, initPilot, openPilot, pilotAuth } from "./cloud-pilot.js";
import type { Store } from "./store.js";

const annotations = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};
const text = z.string().trim().min(1).max(4000);
const access = {
  attemptId: z.number().int().positive(),
  proof: z
    .string()
    .regex(/^[a-f0-9]{48}$/)
    .describe(
      "Private proof from register_session. Only pass it to this app. Keep it out of messages and report fields.",
    ),
};
const session = (req: {
  _meta?: Record<string, unknown>;
  envelope?: Record<string, unknown>;
}) => req._meta?.["openai/session"] ?? req.envelope?.["openai/session"];

function reply(run: () => object) {
  try {
    const result = run();
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result) }],
    };
  } catch {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: "Request denied. Check the session, proof, approval and current attempt with the reviewer.",
        },
      ],
    };
  }
}

function workerServer(store: Store) {
  const server = new McpServer({
    name: "coordinator-cloud-pilot",
    version: "0.1.0",
  });
  const auth = pilotAuth(store);
  server.registerTool(
    "register_session",
    {
      description:
        "Request a one-time challenge for local reviewer approval. Return only the challenge to the reviewer. Keep the proof private for subsequent tool calls.",
      inputSchema: {},
      annotations,
    },
    async (_input, ctx) => reply(() => auth.register(session(ctx.mcpReq))),
  );
  server.registerTool(
    "claim_task",
    {
      description:
        "Claim your approved attempt and read its title and criteria.",
      inputSchema: access,
      annotations,
    },
    async ({ attemptId, proof }, ctx) =>
      reply(() =>
        store.claim(auth.identity(session(ctx.mcpReq), proof), attemptId),
      ),
  );
  for (const name of ["update_progress", "report_blocker"] as const) {
    const blocked = name === "report_blocker";
    server.registerTool(
      name,
      {
        description: blocked
          ? "Pause this attempt and notify your reviewer of the missing input."
          : "Record progress or resume this attempt.",
        inputSchema: { ...access, detail: text },
        annotations,
      },
      async ({ attemptId, proof, detail }, ctx) =>
        reply(() => {
          if (detail.includes(proof)) throw Error("Private proof.");
          return store.progress(
            auth.identity(session(ctx.mcpReq), proof),
            attemptId,
            detail,
            blocked,
          );
        }),
    );
  }
  for (const name of ["complete_task", "fail_task"] as const) {
    const outcome = name === "complete_task" ? "completed" : "failed";
    server.registerTool(
      name,
      {
        description:
          outcome === "completed"
            ? "Submit a result and evidence for reviewer acceptance."
            : "Submit an unsuccessful result and evidence to the reviewer.",
        inputSchema: { ...access, summary: text, evidence: text },
        annotations: { ...annotations, idempotentHint: true },
      },
      async ({ attemptId, proof, summary, evidence }, ctx) =>
        reply(() => {
          if (summary.includes(proof) || evidence.includes(proof))
            throw Error("Private proof.");
          return store.finish(
            auth.identity(session(ctx.mcpReq), proof),
            attemptId,
            outcome,
            summary,
            evidence,
          );
        }),
    );
  }
  return server;
}

const [command, ...args] = process.argv.slice(2);
if (command === "init") {
  console.log(initPilot());
} else if (command === "approve") {
  const [reviewer, worker, attempt, challenge] = z
    .tuple([z.uuid(), z.uuid(), z.coerce.number().int().positive(), z.uuid()])
    .parse(args);
  const store = openPilot(process.env.COORDINATOR_DB);
  try {
    console.log(
      JSON.stringify(approve(store, reviewer, worker, attempt, challenge)),
    );
  } finally {
    store.db.close();
  }
} else if (command === "serve") {
  const store = openPilot(process.env.COORDINATOR_DB);
  await workerServer(store).connect(new StdioServerTransport());
} else
  throw Error(
    "Use init, serve or approve REVIEWER_UUID WORKER_UUID ATTEMPT_ID CHALLENGE.",
  );
