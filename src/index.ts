import { app } from "./server.js";

async function start() {
  if (!process.argv.includes("--stdio")) return app.run();

  const { StdioServerTransport } = await import(
    "@modelcontextprotocol/server/stdio"
  );
  await app.connect(new StdioServerTransport());
}

export default await start();
