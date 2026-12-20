import { spawn } from "node:child_process";
import { once } from "node:events";
import { lstatSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, isAbsolute } from "node:path";
import { z } from "zod";

export const tunnelSchema = z.strictObject({
  id: z.string().regex(/^tunnel_[a-zA-Z0-9_-]+$/),
  keyFile: z.string().refine(isAbsolute),
});

export function startTunnel(
  config: z.infer<typeof tunnelSchema>,
  target: { url: string; link?: { socket: string; secret: string } },
  failed: () => void,
) {
  const key = lstatSync(config.keyFile);
  if (!key.isFile() || key.uid !== process.getuid?.() || key.mode & 0o077)
    throw Error("Expected a private runtime key file.");
  const home = mkdtempSync(join(tmpdir(), "coordinator-tunnel-"));
  const health = join(home, "health");
  const { url, link } = target;
  const child = spawn(
    join(homedir(), ".local/bin/tunnel-client"),
    [
      "run",
      "--control-plane.tunnel-id",
      config.id,
      "--control-plane.api-key",
      `file:${config.keyFile}`,
      "--mcp.server-url",
      `url=${url},channel=main${link ? `,unix-socket=${link.socket}` : ""}`,
      ...(link
        ? [
            "--mcp.oauth-discovery",
            "disabled",
            "--mcp.extra-headers",
            "X-Coordinator-Link: env:COORDINATOR_LINK",
          ]
        : []),
      "--health.listen-addr",
      "127.0.0.1:0",
      "--health.url-file",
      health,
      "--log.format",
      "json",
      "--log.level",
      "warn",
    ],
    {
      cwd: home,
      env: {
        PATH: "/usr/bin:/bin",
        HOME: home,
        ...(link ? { COORDINATOR_LINK: link.secret } : {}),
      },
      stdio: "ignore",
    },
  );
  let closing = false;
  const exited = once(child, "close").catch(() => undefined);
  child.once("error", () => {
    if (!closing) failed();
  });
  child.once("exit", () => {
    if (!closing) failed();
  });
  return {
    async ready() {
      try {
        const address = readFileSync(health, "utf8").trim();
        if (!/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(address)) return false;
        for (const path of ["/healthz", "/readyz"]) {
          const response = await fetch(new URL(path, address), {
            signal: AbortSignal.timeout(1500),
            redirect: "error",
          });
          await response.body?.cancel();
          if (!response.ok) return false;
        }
        return !closing && child.exitCode === null && child.signalCode === null;
      } catch {
        return false;
      }
    },
    async stop() {
      closing = true;
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        child.kill("SIGTERM");
        const timer = setTimeout(() => child.kill("SIGKILL"), 4000);
        await exited;
        clearTimeout(timer);
      }
      rmSync(home, { recursive: true, force: true });
    },
  };
}
