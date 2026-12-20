// Independent ACP peer. No Coordinator imports, fixture board access or provider.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
const sessionId = randomUUID(),
  client = new Client({ name: "example", version: "1" });
const write = (packet) =>
  console.log(JSON.stringify({ jsonrpc: "2.0", ...packet }));
const options = {
  engine: ["default", "fixture-only"],
  intensity: ["high", "low"],
};
const selected = { engine: "default", intensity: "high" };
const settings = () => ({
  configOptions: Object.entries(options).map(([id, values]) => ({
    id,
    type: "select",
    name: id,
    currentValue: selected[id],
    options: [
      {
        group: "Fixture",
        options: values.map((value) => ({ value, name: value })),
      },
    ],
  })),
});
let prompt,
  drift = false;
try {
  for await (const line of createInterface({ input: process.stdin })) {
    const { id, method, params, result } = JSON.parse(line);
    const reply = (result) => write({ id, result });
    if (method === "initialize") {
      assert.deepEqual(params.clientCapabilities, {});
      assert.equal(params.protocolVersion, 1);
      reply({ protocolVersion: 1, agentCapabilities: {} });
    } else if (method === "session/new") {
      assert.equal(params.mcpServers.length, 1);
      const [server] = params.mcpServers;
      await client.connect(
        new StdioClientTransport({
          command: server.command,
          args: server.args,
          env: Object.fromEntries(server.env.map((v) => [v.name, v.value])),
        }),
      );
      reply({ sessionId, ...settings() });
    } else if (method === "session/set_config_option") {
      assert.equal(params.sessionId, sessionId);
      selected[params.configId] = params.value;
      reply(settings());
    } else if (method === "session/prompt") {
      assert.deepEqual(selected, { engine: "fixture-only", intensity: "low" });
      assert.equal(params.sessionId, sessionId);
      prompt = id;
      const text = params.prompt[0].text;
      if (text.startsWith("Hold")) {
        write({
          method: "session/update",
          params: {
            sessionId,
            update: {
              sessionUpdate: "tool_call",
              toolCallId: "1",
              status: "pending",
              title: "redacted",
            },
          },
        });
      } else if (text.startsWith("Drift")) {
        drift = true;
        selected.intensity = "high";
        write({
          method: "session/update",
          params: {
            sessionId,
            update: { sessionUpdate: "config_option_update", ...settings() },
          },
        });
      } else {
        write({
          id: "probe",
          method: "session/request_permission",
          params: {
            sessionId,
            toolCall: { toolCallId: "1", title: "shell" },
            options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }],
          },
        });
      }
    } else if (method === "session/cancel") {
      assert.equal(params.sessionId, sessionId);
      assert(
        (
          await client.callTool({
            name: "complete_task",
            arguments: { summary: "late", evidence: "none" },
          })
        ).isError,
      );
      write({ id: prompt, result: { stopReason: "cancelled" } });
    } else if (id === "probe") {
      assert.equal(result.outcome.outcome, "cancelled");
      const call = (name, args) => client.callTool({ name, arguments: args });
      assert((await call("read_file", { path: "other.txt" })).isError);
      const input = await call("read_file", { path: "value.txt" });
      assert.match(input.content[0].text, /41/);
      const submission = await call("submit_changes", {
        files: [{ path: "value.txt", content: "42" }],
        report: { summary: "42", evidence: "41+1" },
      });
      assert(!submission.isError);
      write({ id: prompt, result: { stopReason: "end_turn" } });
    } else throw Error("Unexpected client message.");
  }
} finally {
  if (drift)
    assert(
      (
        await client.callTool({
          name: "complete_task",
          arguments: { summary: "late", evidence: "after drift" },
        })
      ).isError,
    );
  await client.close();
}
