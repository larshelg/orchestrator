// Experiment 6. Read-only observation of one authorized test thread.
// No result grants permission to send or replaces the board's Worker claim.
async function pages(read, method, params) {
  const rows = [];
  const seen = new Set();
  let cursor;
  for (let page = 0; page < 32; page++) {
    const result = await read(method, {
      ...params,
      limit: 8,
      ...(cursor ? { cursor } : {}),
    });
    if (!Array.isArray(result.data)) throw Error("Missing page");
    rows.push(...result.data);
    cursor = result.nextCursor;
    if (cursor == null) return rows;
    if (typeof cursor !== "string" || !cursor || seen.has(cursor)) break;
    seen.add(cursor);
  }
  throw Error("Incomplete evidence");
}

function exact(input, prompt) {
  return (
    Array.isArray(input) &&
    input.length === 1 &&
    input[0]?.type === "text" &&
    input[0].text === prompt
  );
}

export async function inspectEvidence(
  read,
  { threadId, prompt, clientId, queueId },
) {
  const unknown = { state: "unknown" };
  if (!threadId || !prompt) return unknown;
  try {
    const queue = await pages(read, "thread/queue/list", { threadId });
    const turns = await pages(read, "thread/turns/list", {
      threadId,
      itemsView: "full",
    });
    const messages = [];
    for (const t of turns) {
      if (t.itemsView !== "full" || !Array.isArray(t.items)) return unknown;
      for (const item of t.items)
        if (item.type === "userMessage") messages.push(item);
    }
    const queued = queueId ? queue.filter((q) => q.id === queueId) : [];
    if (queued.length > 1) return { state: "ambiguous" };
    const [row] = queued;
    if (
      row &&
      (!exact(row.input, prompt) ||
        (clientId && row.clientUserMessageId !== clientId))
    )
      return { state: "conflict" };
    const key = clientId || row?.clientUserMessageId;
    if (!key) {
      if (row) return { state: "queued" };
      const hits =
        queue.filter((q) => exact(q.input, prompt)).length +
        messages.filter((m) => exact(m.content, prompt)).length;
      return hits ? { state: "text_only", hits } : unknown;
    }
    const pending = queue.filter((q) => q.clientUserMessageId === key);
    const history = messages.filter((m) => m.clientId === key);
    if (
      pending.some(
        (q) => !exact(q.input, prompt) || (queueId && queueId !== q.id),
      ) ||
      history.some((m) => !exact(m.content, prompt))
    )
      return { state: "conflict" };
    // A queue entry moving into history between reads can also look like two hits.
    if (pending.length + history.length > 1) return { state: "ambiguous" };
    if (pending.length) return { state: "queued", clientId: key };
    if (history.length) return { state: "in_history", clientId: key };
    return unknown;
  } catch {
    // Unsupported experimental method, incomplete paging or lost connection.
    return unknown;
  }
}
