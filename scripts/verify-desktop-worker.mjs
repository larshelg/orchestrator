import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { visibleTo } from "../src/desktop-catalog.ts";

// Probe only the packaged entry point, with no live session or filesystem root.
export async function verifyDesktopWorker(command, entry, allowed) {
  const client = new Client({ name: "coordinator-worker-check", version: "1" });
  try {
    await client.connect(
      new StdioClientTransport({
        command,
        args: [entry, "--stdio", "--worker"],
        cwd: tmpdir(),
        env: {
          NODE_ENV: "production",
          SKYBRIDGE_TELEMETRY_DISABLED: "1",
          COORDINATOR_DB: ":memory:",
          CODEX_THREAD_ID: randomUUID(),
        },
      }),
    );
    const names = (await client.listTools()).tools
      .map((tool) => tool.name)
      .sort();
    assert.deepEqual(
      names,
      allowed.filter((name) => visibleTo("worker", name)),
    );
    assert(!names.includes("get_board") && names.includes("claim_task"));
    for (const name of ["register_session", "get_board"]) {
      const result = await client.callTool({ name, arguments: {} });
      assert.equal(result.isError, true);
    }
    return names.length;
  } finally {
    await client.close();
  }
}
