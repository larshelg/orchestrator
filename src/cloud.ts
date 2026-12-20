import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { approve, initPilot, openPilot, pilotAuth } from "./cloud-pilot.js";
import { workerServer } from "./cloud-tools.js";

const [command, ...args] = process.argv.slice(2);
if (command === "init") {
  console.log(initPilot());
} else if (command === "approve") {
  const [reviewer, worker, attempt, challenge] = z
    .tuple([z.uuid(), z.uuid(), z.coerce.number().int().positive(), z.uuid()])
    .parse(args);
  const store = openPilot(process.env.COORDINATOR_DB);
  try {
    console.log(
      JSON.stringify(approve(store, reviewer, worker, attempt, challenge)),
    );
  } finally {
    store.db.close();
  }
} else if (command === "serve") {
  const store = openPilot(process.env.COORDINATOR_DB);
  await workerServer(store, pilotAuth(store)).connect(
    new StdioServerTransport(),
  );
} else
  throw Error(
    "Use init, serve or approve REVIEWER_UUID WORKER_UUID ATTEMPT_ID CHALLENGE.",
  );
