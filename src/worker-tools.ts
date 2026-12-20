import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Store } from "./store.js";

// The trusted caller selects both the attempt and its authority check.
// No model-supplied argument can determine the actor or open a board.
export function registerWorkerTools(
  server: McpServer,
  db: Store,
  id: number,
  identity: (attempt: number) => string,
  observed?: () => void,
) {
  const attemptId = z.literal(id).optional();
  const text = z.string().trim().min(1).max(4000);
  const reply = (fn: () => unknown) => {
    try {
      const result = fn();
      observed?.();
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
    db.one(
      "SELECT 1 FROM workspaces WHERE attempt_id=? AND kind='local_worktree' AND retired IS NULL",
      id,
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
        reply(() => db.workspaces.readAcp(identity, id, input.path)),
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
              z.strictObject({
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
          db.workspaces.submitAcp(identity, id, input.files, input.report),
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
          db.finish(
            identity,
            id,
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
          db.progress(identity, id, detail, name === "report_blocker"),
        ),
    );
  }
  return reply;
}
