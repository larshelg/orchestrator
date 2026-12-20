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
const entry = z.object({ type: z.literal("api"), key });
const subscriptionKey = /^sk-cp-[!-~]+$/;
export const subscriptionSource = "opencode-subscription";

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
    if (subscriptionKey.test(result.data))
      throw Error("Select opencode-subscription for plan credentials.");
    return result.data;
  }
  if (source !== "opencode" && source !== subscriptionSource)
    throw Error(
      "Set COORDINATOR_MINIMAX_CREDENTIAL_SOURCE to env or opencode, or select opencode-subscription.",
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
      const saved = z.record(z.string(), z.unknown()).parse(data);
      if (source === "opencode") {
        const savedKey = entry.parse(saved.minimax).key;
        if (subscriptionKey.test(savedKey))
          throw Error("Select opencode-subscription for plan credentials.");
        return savedKey;
      }
      // Older OpenCode versions use minimax even for a plan key. Never
      // guess between two plans, or fall back to a balance-funded key.
      const candidates = [saved["minimax-coding-plan"], saved.minimax]
        .map((value) => entry.safeParse(value).data?.key)
        .filter(
          (value): value is string => !!value && subscriptionKey.test(value),
        );
      if (candidates.length !== 1)
        throw Error("Missing or ambiguous subscription.");
      return candidates[0];
    } finally {
      closeSync(fd);
    }
  } catch {
    if (source === subscriptionSource)
      throw Error("Expected one private OpenCode MiniMax subscription entry.");
    throw Error(
      "Cannot load the MiniMax API key. Check OpenCode auth.json, its permissions and the minimax API entry.",
    );
  }
}

// The official usage endpoint identifies quota windows. It does not report
// automatic Credit usage. The operator must verify that setting separately.
const pool = z.object({
  model_name: z.literal("general"),
  current_interval_status: z.union([z.literal(1), z.literal(3)]),
  current_weekly_status: z.literal(1),
});
export async function checkSubscription(
  key: string,
  transport: typeof fetch = fetch,
  signal?: AbortSignal,
) {
  try {
    if (!subscriptionKey.test(key)) throw Error();
    const timeout = AbortSignal.timeout(10000);
    const response = await transport(
      "https://api.minimax.io/backend/account/token_plan/remains_percent",
      {
        headers: { Authorization: `Bearer ${key}` },
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      },
    );
    if (!response.ok) throw Error();
    const data = z
      .object({
        base_resp: z.object({ status_code: z.literal(0) }),
        model_remains: z.array(z.looseObject({ model_name: z.string() })),
      })
      .parse(await response.json());
    const general = data.model_remains.filter(
      (row) => row.model_name === "general",
    );
    if (general.length !== 1) throw Error();
    pool.parse(general[0]);
  } catch {
    throw Error(
      "Could not verify active MiniMax subscription quota. No model request authorized.",
    );
  }
}
