# Cloud Worker experiments A–C5

**20 December 2026 · Coordinator 1.4.0 · Codex CLI 0.177.4 · tunnel client 0.0.23**

Two CLI-started cloud chats used the same native MCP tool through one stdio process on the Mac. Their session labels stayed distinct across turns. After reassignment, only the replacement received the current assignment marker. The [architecture](../architectur.md#cloud-workers) describes the proposed integration. These trials left [Stage 5](../improvements.md#5-isolate-parallel-edits) open.

## A · Start and resume through Desktop

From an empty directory outside Git, the Director started a cloud chat with `codex exec --cloud --skip-git-repo-check --json`. Desktop listed the returned thread ID on host `durable`. The first turn wrote a marker to a temporary file. The Director used `read_thread` and `wait_threads`, then resumed the same chat with `send_message_to_thread`. The second turn read the original marker, appended another, verified both and removed the file.

The completion notice arrived before the chat became idle, and the wait cursor reset. Reading the turns resolved the outcome. This confirmed Desktop tool access and continuity of that temporary file. Sidebar placement, project grouping, persistence after a Desktop restart and repository writes remain unverified.

## B–C2 · Reach the Mac and discover a native tool

| Trial | Observation | Consequence |
| --- | --- | --- |
| B · Private HTTPS | The default environment received a proxy 403 and the Mac saw no request. A saved private environment with Tailscale reached the temporary HTTPS route on port 443. The withheld marker matched one remote GET. | The cloud VM could reach a private Mac service. |
| C · Direct MCP | The CLI rejected a per-command cloud override for the local MCP URL. The Worker found no native tool. A shell client received 401 without the test header, then initialized, listed tools and called the marker successfully with it. | VM connectivity and native tool discovery require separate checks. |
| C2 · Packaged plugin | ChatGPT marked the uploaded package desktop-only. The first Worker found no matching tool and the Mac logged zero calls despite healthy tunnel polling. | A registered package alone was insufficient in this setup. |
| C2 · Connected custom MCP server | After registering the same tunnel through ChatGPT’s custom MCP flow and connecting the app, a fresh Worker made one native call in 2.33 seconds. Its result matched the Mac’s digest. | Use this connection path for the demo. The prompt explicitly named the app. |

The Mac’s Tailscale connection was stopped during C2. The saved cloud environment still had VPN configuration. The hosted call required no shell client or inbound HTTP endpoint on the Mac. The tool exposed only a read-only marker and used no application-level OAuth.

## C3–C5 · Share a connection and transfer an assignment

On the installed Desktop server, a disposable control retained the first Worker’s pairing and rejected a second pairing on that connection. A separate connection let the second Worker claim its own attempt. The shared tunnel trials therefore used a dedicated probe. It converted `openai/session` to labels using a process-local HMAC key and matched returned markers to SHA-256 digests recorded on the Mac. Each run established a fresh baseline. Raw session values stayed out of the logs.

| Trial | Native calls | Verified result |
| --- | --- | --- |
| C3 · Two calls per chat in one turn | A, B, A, B | Each chat kept its own label. None of the four calls supplied a Desktop thread ID in the checked metadata fields. |
| C4 · Two turns per chat | A, B, B, A | After matching the baseline markers to known chats, the probe returned each Worker’s own progress marker. The Store rejected both cross-reads the probe attempted internally. |
| C5 · Three turns per chat | A, B, B, A, A, B | Both session mappings survived the transfer. Only A received the original assignment marker. Only B received the replacement marker. |

C4 and C5 used the compiled [Store](../../src/store.ts) at `c09bf6b` with schema 5. C4 used an in-memory board. Local controls withheld assignment data for missing, unknown, ambiguous and expired mappings. C5 used a temporary SQLite file with a query-only probe connection and a separate local controller.

The controller waited for both chats to finish, inspected A’s attempt, recovered it and reassigned the same task to B. Recovery invalidated A’s unused pairing code. A’s late claim, progress and completion attempts failed on the abandoned attempt and on B’s replacement. B claimed the replacement and saved the progress marker later read through the cloud chat. A could still inspect its own abandoned history in the Store. The adapter withheld that history. SQLite integrity passed and the reviewer inbox stayed empty.

**Only the local controller exercised board writes.** The cloud chats called a fixed read-only tool with no arguments. Forged metadata, authenticated native writes, tunnel restarts and writes racing recovery remain untested.

## Cleanup and next checks

The Director stopped temporary listeners and probe processes, restored the Mac’s initial Tailscale state and left the existing Studio service running. The private environment, plugin registrations, tunnel registration and test chats remained available. The trials used no production board or repository checkout in the cloud.

The next checks are [application authentication, concurrent recovery and repository isolation](../improvements.md#cloud-execution-option). A successful marker read alone cannot establish any of those outcomes.
