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
  const server = new McpServer({ name: "coordinator", version: "1.0.0" });
  const identity = runs.identity(job);
  const attemptId = z.literal(job.attemptId).optional();
  const text = z.string().trim().min(1).max(4000);
  const reply = (fn: () => unknown) => {
    try {
      const result = fn();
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
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result) }],
      };
    } catch {
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: "Action denied. Check the assigned scope and current attempt with the reviewer.",
          },
        ],
      };
    }
  };
  if (
    runs.db.one(
      "SELECT 1 FROM workspaces WHERE attempt_id=? AND kind='local_worktree' AND retired IS NULL",
      job.attemptId,
    )
  ) {
    const path = z.string().min(1).max(400);
    server.registerTool(
      "read_file",
      {
        description:
          "Read one assigned UTF-8 text file by exact relative path. Missing files return null.",
        inputSchema: { path, attemptId },
      },
      async (input) =>
        reply(() =>
          runs.db.workspaces.readAcp(identity, job.attemptId, input.path),
        ),
    );
    server.registerTool(
      "submit_changes",
      {
        description:
          "Write and seal one final patch for this attempt. Send only changed owned paths, with complete UTF-8 file contents or null to delete. Include report to submit your result and evidence in the same operation. A messageId confirms delivery. No further edits after success.",
        inputSchema: {
          attemptId,
          report: z.object({ summary: text, evidence: text }).optional(),
          files: z
            .array(
              z.object({
                path,
                content: z
                  .string()
                  .max(256 * 1024)
                  .nullable(),
              }),
            )
            .min(1)
            .max(64),
        },
      },
      async (input) =>
        reply(() =>
          runs.db.workspaces.submitAcp(
            identity,
            job.attemptId,
            input.files,
            input.report,
          ),
        ),
    );
  }
  for (const name of ["complete_task", "fail_task"] as const) {
    server.registerTool(
      name,
      {
        description:
          name === "complete_task"
            ? "Submit your result and evidence for review."
            : "Report failure and evidence.",
        inputSchema: { attemptId, summary: text, evidence: text },
      },
      async ({ summary, evidence }) =>
        reply(() =>
          runs.db.finish(
            identity,
            job.attemptId,
            name === "complete_task" ? "completed" : "failed",
            summary,
            evidence,
          ),
        ),
    );
  }
  for (const name of ["update_progress", "report_blocker"] as const) {
    server.registerTool(
      name,
      {
        description:
          name === "update_progress"
            ? "Report progress."
            : "Explain what you need from the reviewer.",
        inputSchema: { attemptId, detail: text },
      },
      async ({ detail }) =>
        reply(() =>
          runs.db.progress(
            identity,
            job.attemptId,
            detail,
            name === "report_blocker",
          ),
        ),
    );
  }
  await server.connect(new StdioServerTransport());
}
