import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const key = z.string().regex(/^[!-~]+$/);
const credentials = z.object({
  minimax: z.object({ type: z.literal("api"), key }),
});

// Only the foreground runner selects a source. Never propagate a parser error
// from a file that can contain credentials for several unrelated providers.
export function miniMaxCredential(
  environmentKey: string | undefined,
  source = process.env.COORDINATOR_MINIMAX_CREDENTIAL_SOURCE ?? "env",
) {
  if (source === "env") {
    const result = key.safeParse(environmentKey);
    if (!result.success)
      throw Error(
        "Provide MINIMAX_API_KEY to the foreground runner or select the OpenCode credential source.",
      );
    return result.data;
  }
  if (source !== "opencode")
    throw Error(
      "Set COORDINATOR_MINIMAX_CREDENTIAL_SOURCE to env or opencode.",
    );

  try {
    const fd = openSync(
      join(homedir(), ".local/share/opencode/auth.json"),
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const file = fstatSync(fd);
      if (
        !file.isFile() ||
        file.uid !== process.getuid?.() ||
        file.mode & 0o022
      )
        throw Error("Unsafe credential file.");
      const data: unknown = JSON.parse(readFileSync(fd, "utf8"));
      return credentials.parse(data).minimax.key;
    } finally {
      closeSync(fd);
    }
  } catch {
    throw Error(
      "Cannot load the MiniMax API key. Check OpenCode auth.json, its permissions and the minimax API entry.",
    );
  }
}
