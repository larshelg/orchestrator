import { version as productVersion } from "./runtime.js";
import { registerWorkerTools } from "./worker-tools.js";
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { isAbsolute } from "node:path";

import { Store } from "./store.js";
import { AcpRuns, type RunScope } from "./acp-runs.js";

export function openAcp(
  path = process.env.COORDINATOR_DB,
  scope?: RunScope,
  harness?: string,
) {
  if (!path || !isAbsolute(path))
    throw Error("Set COORDINATOR_DB to an explicit absolute board path.");
  return new AcpRuns(
    new Store(
      path,
      Date.now,
      process.env.COORDINATOR_WORKSPACE_ROOT ?? "",
      "existing",
    ),
    scope,
    harness,
  );
}

export async function serveWorker() {
  const job = z
    .object({
      runId: z.uuid(),
      lease: z.uuid(),
      attemptId: z.number().int().positive(),
    })
    .parse(JSON.parse(process.env.COORDINATOR_ACP_JOB ?? "{}"));
  const runs = openAcp();
  const server = new McpServer({
    name: "coordinator",
    version: productVersion,
  });
  const identity = runs.identity(job);
  registerWorkerTools(server, runs.db, job.attemptId, identity, () => {
    // Diagnostic only. A failed metadata write must not undo or obscure a
    // committed tool result, and an expired lease cannot update the clock.
    try {
      const now = runs.db.now();
      runs.db.run(
        "UPDATE acp_runs SET last_tool_at=? WHERE id=? AND lease=? AND expires>? AND state='busy'",
        now,
        job.runId,
        job.lease,
        now,
      );
    } catch {}
  });
  await server.connect(new StdioServerTransport());
}
