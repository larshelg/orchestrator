// Portable MCP client for a Codex shell when the host has a stale tool catalog.
import { localLaunch } from "./installation.mjs";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const [name, args = "{}"] = process.argv.slice(2);
const { CODEX_THREAD_ID, COORDINATOR_DB } = process.env;
if (!name || !CODEX_THREAD_ID)
  throw new Error(
    "Run inside the intended Codex session with a tool name and JSON arguments.",
  );
const launch = localLaunch();
const client = new Client({ name: "coordinator-local", version: "1.0.0" });
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [launch.server, "--stdio"],
      env: {
        ...launch.env,
        NODE_ENV: "production",
        SKYBRIDGE_TELEMETRY_DISABLED: "1",
        CODEX_THREAD_ID,
        ...(COORDINATOR_DB ? { COORDINATOR_DB } : {}),
      },
    }),
  );
  const result = await client.callTool({ name, arguments: JSON.parse(args) });
  if (result.isError) process.exitCode = 1;
  console.log(JSON.stringify(result.structuredContent ?? result.content));
} finally {
  await client.close();
}
