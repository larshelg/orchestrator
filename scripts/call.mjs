// Portable MCP client for a Codex shell when the host has a stale tool catalog.
import { localLaunch } from "./installation.mjs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const [name, args = "{}"] = process.argv.slice(2);
const { CODEX_THREAD_ID, COORDINATOR_DB } = process.env;
if (!name || !CODEX_THREAD_ID)
  throw new Error(
    "Run inside the intended Codex session with a tool name and JSON arguments.",
  );
const launch = localLaunch();
const candidate = process.env.COORDINATOR_CANDIDATE === "1";
if (candidate && !COORDINATOR_DB?.startsWith("/"))
  throw Error(
    "Candidate tools require an explicit absolute disposable database.",
  );
const client = new Client({ name: "coordinator-local", version: "1.0.0" });
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        candidate
          ? fileURLToPath(new URL("../dist/desktop.mjs", import.meta.url))
          : launch.server,
        "--stdio",
      ],
      env: {
        ...(candidate ? {} : launch.env),
        ...(process.env.COORDINATOR_WORKSPACE_ROOT
          ? {
              COORDINATOR_WORKSPACE_ROOT:
                process.env.COORDINATOR_WORKSPACE_ROOT,
            }
          : {}),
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
