// Stage 9.2, disposable Experiment 12 boards only. No queue or writer
// process. Each request opens the same direct Store as the stdio pilot.
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { checkRelease } from "../dist/release.js";
import { schemaVersion } from "../dist/database.js";
import { digest } from "../dist/workspace-files.js";
import { build, protocol } from "./lifecycle-client.mjs";
import { once } from "node:events";
import {
  readFileSync,
  mkdirSync,
  realpathSync,
  rmdirSync,
  statSync,
} from "node:fs";
import { createServer } from "node:http";
import { isAbsolute } from "node:path";
import { Store } from "../dist/store.js";
import { handle } from "./implementation-channel.mjs";

export async function serve(path, execute = handle) {
  if (!path || !isAbsolute(path))
    throw Error("Expected an absolute pilot board.");
  checkRelease(fileURLToPath(new URL("../dist/", import.meta.url)), build);
  const board = realpathSync.native(path);
  const directory = `${board}.d`,
    socketPath = `${directory}/s`;
  const file = statSync(board, { bigint: true });
  // Hard links can give one SQLite file different WAL paths. Refuse them.
  if (
    !file.isFile() ||
    file.nlink !== 1n ||
    Buffer.byteLength(socketPath) > 103
  )
    throw Error("Unsupported board path.");
  // close() unlinks a Unix listener before admitted requests finish. Hold
  // the directory through drain. Never steal a crashed owner's reservation.
  mkdirSync(directory, { mode: 0o700 });
  try {
    const check = new Store(board, Date.now, "", "readonly");
    try {
      if (!check.one("SELECT 1 FROM implementation_grant WHERE board=?", board))
        throw Error("Expected the disposable implementation fixture.");
    } finally {
      check.db.close();
    }
    let draining = false;
    const server = createServer(async (req, res) => {
      res.setHeader("connection", "close");
      if (
        draining ||
        req.method !== "POST" ||
        req.url !== "/" ||
        req.headers["x-coordinator-pilot"] !== protocol
      ) {
        res.writeHead(503).end();
        return;
      }
      try {
        const chunks = [];
        let bytes = 0;
        for await (const part of req) {
          bytes += part.length;
          if (bytes > 16384) throw Error("Oversized request.");
          chunks.push(part);
        }
        const input = z
          .looseObject({ op: z.string() })
          .parse(JSON.parse(Buffer.concat(chunks).toString()));
        const current = statSync(board, { bigint: true });
        if (
          file.dev !== current.dev ||
          file.ino !== current.ino ||
          current.nlink !== 1n
        )
          throw Error("Board changed.");
        if (
          readFileSync(
            new URL("../dist/build-id.txt", import.meta.url),
            "utf8",
          ).trim() !== build
        )
          throw Error("Restart after rebuild.");
        const db = new Store(
          board,
          Date.now,
          "",
          input.op === "submit" ? "existing" : "readonly",
        );
        let result;
        try {
          const key = req.headers.authorization ?? "";
          if (input.op === "health") {
            if (
              !db.one(
                "SELECT 1 FROM implementation_grant WHERE board=? AND requester=? AND revoked=0",
                board,
                digest(key),
              )
            )
              throw Error("Unavailable");
            result = { state: "ready", build, schema: schemaVersion };
          } else result = execute(db, key, input);
        } finally {
          db.db.close();
        }
        res.end(JSON.stringify(result));
      } catch {
        res.writeHead(503).end();
      }
    });
    server.setTimeout(5000);
    server.listen(socketPath);
    await once(server, "listening");
    const closed = once(server, "close");
    function stop() {
      if (draining) return;
      draining = true;
      server.close();
      setTimeout(() => server.closeAllConnections(), 5000).unref();
      console.log("draining");
    }
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    console.log(socketPath);
    await closed;
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  } finally {
    rmdirSync(directory);
  }
}

if (import.meta.main) {
  try {
    await serve(process.env.COORDINATOR_DB);
  } catch (error) {
    console.error(
      error.code === "EEXIST"
        ? "Owner present or interrupted. Inspect before restarting."
        : "Pilot board unavailable.",
    );
    process.exitCode = 1;
  }
}
