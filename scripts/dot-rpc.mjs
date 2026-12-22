import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";

// Only the embedding host can supply verified authInfo, outside MCP parameters.
export async function rpc(app, method, params, authInfo) {
  const server = await app.createServerInstance();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    const request = new Request("https://coordinator.invalid/mcp", {
      method: "POST",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const response = await transport.handleRequest(request, { authInfo });
    const { result, error } = await response.json();
    if (error) throw Error(`MCP rejected ${method} (${error.code})`);
    if (result?.isError) throw Error("Tool rejected");
    return result;
  } finally {
    await server.close();
  }
}
