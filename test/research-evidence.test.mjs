import assert from "node:assert/strict";
import { test } from "node:test";
import { inspectEvidence } from "../scripts/research-evidence.mjs";

const receipt = {
  threadId: "worker",
  prompt: "Check your Coordinator assignment. Attempt 1.",
};
const input = [{ type: "text", text: receipt.prompt }];
const pending = { id: "q1", clientUserMessageId: "c1", input };
const item = { type: "userMessage", clientId: "c1", content: input };
const tagged = { ...receipt, clientId: "c1" };
function read(queue = [], history = []) {
  return async (method, { threadId, itemsView, cursor }) => {
    if (threadId !== receipt.threadId) throw Error("Wrong thread");
    const rows =
      method === "thread/queue/list"
        ? queue
        : history.map((message) => ({ itemsView, items: [message] }));
    const start = Number(cursor ?? 0);
    return {
      data: rows.slice(start, start + 1),
      nextCursor: start + 1 < rows.length ? String(start + 1) : null,
    };
  };
}
test("CLI receipt joins to a pending client ID and only that ID follows it into history", async () => {
  const cli = { ...receipt, queueId: "q1" };
  const match = await inspectEvidence(
    read([{ ...pending, id: "q2", clientUserMessageId: "other" }, pending]),
    cli,
  );
  assert.deepEqual(match, { state: "queued", clientId: "c1" });
  const history = read([], [{ ...item, clientId: "other" }, item]);
  assert.deepEqual(await inspectEvidence(history, cli), {
    state: "text_only",
    hits: 2,
  });
  assert.deepEqual(
    await inspectEvidence(history, { ...cli, clientId: match.clientId }),
    { state: "in_history", clientId: "c1" },
  );
  assert.deepEqual(await inspectEvidence(read([pending]), receipt), {
    state: "text_only",
    hits: 1,
  });
});
test("duplicate IDs and changing queue snapshots cannot identify a unique send", async () => {
  for (const snapshot of [
    read([pending], [item]),
    read([], [item, item]),
    read([pending, { ...pending, id: "q2" }]),
  ]) {
    assert.deepEqual(await inspectEvidence(snapshot, tagged), {
      state: "ambiguous",
    });
  }
  const changed = {
    ...item,
    content: [{ type: "text", text: "another request" }],
  };
  assert.deepEqual(await inspectEvidence(read([], [item, changed]), tagged), {
    state: "conflict",
  });
  assert.deepEqual(
    await inspectEvidence(read([pending]), {
      ...tagged,
      clientId: "other",
      queueId: "q1",
    }),
    { state: "conflict" },
  );
});
test("empty, partial, unrelated and unavailable observations stay unknown", async () => {
  for (const snapshot of [
    read(),
    read([], [{ ...item, type: "agentMessage" }]),
    read([], [{ ...item, clientId: "unrelated" }]),
    async () => {
      throw Error("offline");
    },
    async () => ({ data: [pending], nextCursor: "repeated" }),
    async (method) => ({
      data:
        method === "thread/queue/list"
          ? [pending]
          : [{ itemsView: "summary", items: [item] }],
    }),
  ])
    assert.deepEqual(await inspectEvidence(snapshot, tagged), {
      state: "unknown",
    });
});
