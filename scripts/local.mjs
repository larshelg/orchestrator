import { checkBoard } from "./board.mjs";
import { pathToFileURL } from "node:url";
import { localLaunch } from "./installation.mjs";

const { cli, env } = localLaunch();
if (process.argv[2] === "delivery" && env.COORDINATOR_BUILD)
  env.NODE_ENV = "production";
if (process.argv[2] === "status" && env.COORDINATOR_BUILD) {
  const info = checkBoard();
  if (!info.compatible || info.build !== env.COORDINATOR_BUILD)
    throw Error(
      "Check the board and release with pnpm run board check before requesting status.",
    );
}
Object.assign(process.env, env);
await import(pathToFileURL(cli).href);
