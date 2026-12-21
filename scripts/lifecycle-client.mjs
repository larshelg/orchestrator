// The managed client knows only the private endpoint and requester key.
// A transport failure says nothing about whether the request committed.
import { once } from "node:events";
import { request } from "node:http";
import { isAbsolute } from "node:path";

export async function managed(socketPath, key, input) {
  try {
    if (!isAbsolute(socketPath) || !key)
      throw Error("Missing pilot endpoint or key.");
    const payload = JSON.stringify(input);
    const req = request({
      socketPath,
      agent: false,
      method: "POST",
      headers: { authorization: key },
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
