// The managed client knows only the private endpoint and requester key.
// A transport failure says nothing about whether the request committed.
import { readFileSync } from "node:fs";
import { schemaVersion } from "../dist/database.js";
import { once } from "node:events";
import { request } from "node:http";
import { isAbsolute } from "node:path";

// Pin the client to its startup build. A rebuild must not silently change a
// running client's declared compatibility.
export const build = readFileSync(
  new URL("../dist/build-id.txt", import.meta.url),
  "utf8",
).trim();
export const protocol = `1/${build}/${schemaVersion}`;

export async function managed(socketPath, key, input) {
  try {
    if (!isAbsolute(socketPath) || !key)
      throw Error("Missing pilot endpoint or key.");
    const payload = JSON.stringify(input);
    const req = request({
      socketPath,
      agent: false,
      method: "POST",
      headers: { authorization: key, "x-coordinator-pilot": protocol },
      signal: AbortSignal.timeout(8000),
    });
    const result = once(req, "response");
    req.end(payload);
    const [res] = await result;
    let body = "";
    for await (const chunk of res) body += chunk;
    if (res.statusCode === 200) return JSON.parse(body);
  } catch {
    // No direct fallback, retry, owner launch or lock cleanup.
  }
  return { state: "unavailable" };
}
