import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { workerServer, type CloudMode } from "./cloud-tools.js";
import { Store } from "./store.js";
import { workerAuth } from "./cloud-grants.js";

async function definitions(id: string, mode: CloudMode) {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "catalog", version: "1" });
  const store = new Store(":memory:");
  const server = workerServer(store, workerAuth(store), id, mode);
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    return tools.sort((a, b) => a.name.localeCompare(b.name));
  } finally {
    await client.close();
    await server.close();
    store.db.close();
  }
}

// Hash the complete contract with a fixed placeholder for its own version.
export function catalogId(definitions: unknown) {
  return createHash("sha256").update(JSON.stringify(definitions)).digest("hex");
}

export async function cloudCatalog(mode: CloudMode = "oauth") {
  const id = catalogId(await definitions("0".repeat(64), mode));
  return { id, tools: await definitions(id, mode) };
}
