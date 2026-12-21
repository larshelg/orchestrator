// Kill only this scripted Worker. The parent owns its stdio MCP connection.
import assert from "node:assert/strict";
import { once } from "node:events";
import { appendFileSync } from "node:fs";
import { wake } from "./research-wakeup.mjs";

assert(process.send);
const [assignment] = await once(process, "message");
const call = async (name, args) => {
  const reply = once(process, "message");
  process.send({ name, args });
  const [value] = await reply;
  return value;
};
const execute = () => {
  if (assignment.cut === "after-claim") process.kill(process.pid, "SIGKILL");
  appendFileSync("actions", "action\n");
  if (assignment.cut === "after-action") process.kill(process.pid, "SIGKILL");
  throw Error("Expected crash");
};
throw Error(await wake({ ...assignment, call, execute }));
