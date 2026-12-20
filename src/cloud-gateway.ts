import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync, realpathSync, lstatSync, mkdirSync } from "node:fs";
import { createServer, request } from "node:http";
import { join, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { cloudCatalog } from "./cloud-catalog.js";
import { openCloud, installedGrants } from "./cloud-grants.js";
import { accountSchema, listenCloud } from "./cloud-http.js";
import { startTunnel, tunnelSchema } from "./cloud-tunnel.js";
import { runtimeInfo } from "./runtime.js";
import { checkRelease } from "./release.js";

const configSchema = z.union([
  z.strictObject({
    mode: z.literal("oauth").default("oauth"),
    account: accountSchema,
    tunnel: tunnelSchema.optional(),
  }),
  z.strictObject({ mode: z.literal("private"), tunnel: tunnelSchema }),
]);

const [action, actor, ...args] = process.argv.slice(2);
const attemptId = z.coerce.number().int().positive();
const control = z.union([
  z.tuple([z.literal("status")]),
  z.tuple([z.literal("stop")]),
  z.tuple([z.literal("revoke"), attemptId]),
  z.tuple([z.literal("approve"), z.uuid(), attemptId, z.uuid()]),
]);

function socketFor(path: string) {
  const uid = process.getuid?.();
  const dir = `/tmp/coordinator-cloud-${uid}`;
  mkdirSync(dir, { mode: 0o700, recursive: true });
  const stat = lstatSync(dir);
  if (!stat.isDirectory() || stat.uid !== uid || stat.mode & 0o077)
    throw Error("Unsafe local control directory.");
  return join(
    dir,
    createHash("sha256").update(realpathSync(path)).digest("hex").slice(0, 32) +
      ".sock",
  );
}

function current() {
  const info = runtimeInfo();
  return Boolean(
    process.env.COORDINATOR_BUILD &&
      !info.reloadRequired &&
      info.loadedBuild === process.env.COORDINATOR_BUILD &&
      info.loadedBuild === info.configuredBuild,
  );
}

async function run() {
  if (action === "catalog" && !args.length)
    return console.log(
      JSON.stringify(
        await cloudCatalog(
          z.enum(["oauth", "private"]).default("oauth").parse(actor),
        ),
      ),
    );
  const reviewer = z.uuid().parse(actor);
  const path = process.env.COORDINATOR_DB;
  if (!path || !isAbsolute(path))
    throw Error("Set COORDINATOR_DB to the absolute board path.");
  const socketPath = socketFor(path);
  if (action !== "start" && action !== "rehearse") {
    const command = control.parse([action, ...args]);
    const client = request({
      socketPath,
      agent: false,
      path: "/",
      method: "POST",
      timeout: 5000,
    });
    client.once("timeout", () =>
      client.destroy(Error("Cloud control timed out.")),
    );
    const result = once(client, "response");
    client.end(
      JSON.stringify({
        reviewer,
        command,
        build: process.env.COORDINATOR_BUILD,
      }),
    );
    const [response] = await result;
    if (response.statusCode !== 200) {
      response.resume();
      throw Error("Local cloud control rejected.");
    }
    let data = "";
    for await (const chunk of response) data += chunk;
    console.log(data);
    return;
  }
  const project = realpathSync(process.env.COORDINATOR_PROJECT_ROOT ?? "");
  const build = process.env.COORDINATOR_BUILD;
  if (!build || !current())
    throw Error("Expected the selected project release.");
  const dir = join(project, ".coordinator", "releases", build);
  if (fileURLToPath(import.meta.url) !== join(dir, "cloud.mjs"))
    throw Error("Wrong gateway location.");
  checkRelease(dir, build);
  const [file] = z.tuple([z.string().refine(isAbsolute)]).parse(args);
  const settings = lstatSync(file);
  if (
    !settings.isFile() ||
    settings.uid !== process.getuid?.() ||
    settings.mode & 0o022
  )
    throw Error("Expected a trusted cloud configuration.");
  const config = configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  if ((action === "start") !== Boolean(config.tunnel))
    throw Error("Only start accepts and requires a tunnel.");
  const catalog = await cloudCatalog(config.mode);
  const filename =
    config.mode === "private" ? "cloud-private-tools.json" : "cloud-tools.json";
  if (
    JSON.stringify(catalog) !==
    JSON.stringify(JSON.parse(readFileSync(join(dir, filename), "utf8")))
  )
    throw Error("Cloud tool mismatch.");
  const store = openCloud(path, reviewer);
  let active = true,
    healthyUntil = 0,
    ready = false;
  let finish: () => void;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  function stop() {
    active = false;
    finish();
  }
  function fail() {
    process.exitCode = 1;
    stop();
  }
  const enabled = () =>
    active &&
    ready &&
    (!config.tunnel || Date.now() < healthyUntil) &&
    current();
  const grants = installedGrants(store, reviewer, enabled);
  let gateway: Awaited<ReturnType<typeof listenCloud>> | undefined;
  let tunnel: ReturnType<typeof startTunnel> | undefined;
  let poll: NodeJS.Timeout | undefined;
  const summary = () => ({
    build,
    reviewer,
    catalog: catalog.id,
    mode: action,
    authentication: config.mode,
    ready: enabled(),
    tunnel: tunnel ? (ready ? "ready" : "waiting") : "off",
    endpoint: config.mode === "oauth" ? gateway?.url : undefined,
  });
  // Local controls use a private Unix socket, never the MCP listener.
  const admin = createServer(async (req, res) => {
    try {
      res.setHeader("connection", "close");
      if (req.method !== "POST" || req.url !== "/") throw Error();
      let input = "";
      for await (const chunk of req) {
        input += chunk;
        if (input.length > 2048) throw Error();
      }
      const { command } = z
        .object({
          reviewer: z.literal(reviewer),
          build: z.literal(build),
          command: control,
        })
        .parse(JSON.parse(input));
      let output: object;
      switch (command[0]) {
        case "approve":
          output = grants.approve(command[1], command[2], command[3]);
          break;
        case "revoke":
          output = grants.revoke(command[1]);
          break;
        case "stop":
          output = { stopping: true };
          stop();
          break;
        case "status":
          output = summary();
          break;
      }
      res.end(JSON.stringify(output));
    } catch {
      res.writeHead(403);
      res.end();
    }
  });
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    admin.listen(socketPath);
    await once(admin, "listening");
    const access =
      config.mode === "private"
        ? { mode: config.mode, secret: randomBytes(32).toString("hex") }
        : { mode: config.mode, account: config.account };
    gateway = await listenCloud(store, grants, catalog.id, access);
    if (config.tunnel) tunnel = startTunnel(config.tunnel, gateway, fail);
    else ready = true;
    console.log(JSON.stringify(summary()));
    let probing = false;
    const deadline = Date.now() + 60000;
    poll = setInterval(() => {
      if (!current()) {
        fail();
        return;
      }
      if (!tunnel || probing) return;
      probing = true;
      void tunnel
        .ready()
        .then((ok) => {
          probing = false;
          if (ok) healthyUntil = Date.now() + 5000;
          if (ok !== ready) {
            ready = ok;
            console.log(JSON.stringify(summary()));
          }
          if (!ok && Date.now() > (healthyUntil || deadline)) fail();
        })
        .catch(fail);
    }, 1000);
    await done;
  } finally {
    active = false;
    clearInterval(poll);
    admin.close();
    admin.closeIdleConnections();
    gateway?.close();
    store.db.close();
    await tunnel?.stop();
  }
}
try {
  await run();
} catch (error) {
  const code =
    error instanceof Error && "code" in error ? error.code : undefined;
  console.error(
    code === "EADDRINUSE"
      ? "Cloud control socket already in use. Check the active gateway."
      : "Cloud command failed. Check the pin, board, reviewer, configuration and gateway status.",
  );
  process.exitCode = 1;
}
