import { pathToFileURL } from "node:url";
import { localLaunch } from "./installation.mjs";

const { cli, env } = localLaunch();
Object.assign(process.env, env);
await import(pathToFileURL(cli).href);
