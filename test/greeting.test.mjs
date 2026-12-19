import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

test("Codex can launch Coordinator and load the greeting without HTTP", async (t) => {
  const client = new Client({ name: "coordinator-test", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        fileURLToPath(new URL("../dist/desktop.mjs", import.meta.url)),
        "--stdio",
      ],
      env: {
        COORDINATOR_DB: ":memory:",
        NODE_ENV: "production",
        SKYBRIDGE_TELEMETRY_DISABLED: "1",
      },
      cwd: tmpdir(),
    }),
  );

  const { tools } = await client.listTools();
  const tool = tools.find(({ name }) => name === "show_greeting");
  const uri = tool._meta.ui.resourceUri;
  const [result, resource] = await Promise.all([
    client.callTool({ name: tool.name, arguments: {} }),
    client.readResource({ uri }),
  ]);

  assert.deepEqual(result.structuredContent, { message: "Hello world" });
  const [view] = resource.contents;
  assert.equal(view.mimeType, "text/html;profile=mcp-app");
  assert.match(view.text, /<script type="module">/);
  assert.match(view.text, /<style>/);
  assert.doesNotMatch(
    view.text,
    /_skybridge\/view|<script[^>]* src=|<link[^>]* href=|import\s*\(/,
  );
});
