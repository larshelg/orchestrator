import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
export async function connect(clients, path, reviewer, root, release) {
  const client = new Client({ name: "local-replay", version: "1" });
  clients.push(client);
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [release?.server ?? resolve("dist/desktop.mjs"), "--stdio"],
      ...(release ? { cwd: release.project } : {}),
      env: {
        NODE_ENV: "production",
        COORDINATOR_DB: path,
        SKYBRIDGE_TELEMETRY_DISABLED: "1",
        CODEX_THREAD_ID: reviewer,
        ...(release
          ? {
              COORDINATOR_BUILD: release.build,
              COORDINATOR_PROJECT_ROOT: release.project,
            }
          : {}),
        ...(root ? { COORDINATOR_WORKSPACE_ROOT: root } : {}),
      },
    }),
  );
  return async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    if (r.isError) throw Error(r.content[0].text);
    return r.structuredContent;
  };
}
export function response(n, model, tool) {
  let stream = "";
  function emit(type, fields) {
    stream += `event: ${type}\ndata: ${JSON.stringify({ type, ...fields })}\n\n`;
  }
  emit("message_start", {
    message: {
      id: `msg_${n}`,
      type: "message",
      role: "assistant",
      content: [],
      model,
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 10, output_tokens: 1 },
    },
  });
  emit("content_block_start", {
    index: 0,
    content_block: tool
      ? {
          type: "tool_use",
          id: `toolu_${n}`,
          name: tool.name,
          input: {},
        }
      : { type: "text", text: "" },
  });
  emit("content_block_delta", {
    index: 0,
    delta: tool
      ? {
          type: "input_json_delta",
          partial_json: JSON.stringify(tool.input),
        }
      : { type: "text_delta", text: "OK" },
  });
  emit("content_block_stop", { index: 0 });
  emit("message_delta", {
    delta: { stop_reason: tool ? "tool_use" : "end_turn", stop_sequence: null },
    usage: { output_tokens: 8 },
  });
  emit("message_stop", {});
  return new Response(stream, {
    headers: { "content-type": "text/event-stream" },
  });
}

// Only for the synthetic tasks created by these rehearsals.
export function fixtureApproval(taskIds, options = {}) {
  return {
    provider: "minimax",
    model: "minimax/MiniMax-M3",
    efforts: ["none"],
    taskIds,
    data: "text",
    followUps: false,
    expiresAt: Date.now() + 900000,
    requests: 12,
    outputTokens: 12 * 4096,
    inputBytes: 6000000,
    ...options,
  };
}

export const dropGemini = `
ALTER TABLE acp_sends DROP COLUMN stream_stop;
ALTER TABLE acp_runs DROP COLUMN last_tool_at;
DROP TRIGGER acp_fixed_route;
DROP TRIGGER acp_granted_launch;
DROP TRIGGER acp_granted_turn;
DROP TABLE acp_turn_grants;
DROP INDEX one_provider_approval;
ALTER TABLE acp_approvals DROP COLUMN harness;
CREATE UNIQUE INDEX one_provider_approval ON acp_approvals(reviewer,ifnull(project,''),ifnull(build,'')) WHERE revoked IS NULL;
ALTER TABLE acp_runs DROP COLUMN harness;
ALTER TABLE acp_runners DROP COLUMN harness;
`;
export const dropProviderBudgets =
  dropGemini +
  `
DROP VIEW acp_balances;
DROP TABLE acp_sends;
ALTER TABLE acp_runs DROP COLUMN approval;
ALTER TABLE acp_runs DROP COLUMN provider_error;
DROP TABLE acp_approvals;
`;
