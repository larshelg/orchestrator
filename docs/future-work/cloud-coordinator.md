# An overnight cloud Coordinator

**Future proposal · Unscheduled** · 22 December 2026 · [Research index](README.md)

**Can an approved objective progress overnight with the Mac switched off?** The desired morning result is a reviewable change with evidence, unresolved decisions and a clear account of what ran. The first uncertainty is whether a hosted agent can supervise separate Workers through a correction. Test that before choosing hosting or building a notification system.

## What has to stay online

The **Coordinator agent** delegates, reviews and decides. The **Coordinator service** enforces scope, stores the board and records evidence and receipts. A cloud conversation can keep running while the service it needs is unreachable.

| Mode | Agent | Service and Workers | Mac requirement |
| --- | --- | --- | --- |
| Local baseline | Desktop reviewer | Local board and authorized Desktop or ACP Workers | Online for local work |
| Hybrid proposal | Hosted agent | Mac-hosted service via tunnel, local or cloud Workers | Online for service access and any local work |
| Fully hosted proposal | Hosted agent | Remote service, persistent board, cloud Workers and remote verification | May be off if every required dependency is remote |

[Stage 6E](../reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) proved a cloud **Worker** could report to a local reviewer. The Director relayed messages and operated the gateway. The [deferred 6F proposal](../plans/stage-6f-on-demand-cloud-workers.md) keeps that reviewer and board on the Mac. Neither establishes overnight operation. Cloud access to the live board remains off.

## Candidate hosts

**Documented externally.** The options differ in who starts the next turn, where a Worker runs and who pays for execution.

| Option | Evidence | Remaining question |
| --- | --- | --- |
| ChatGPT dot | [Assigned work](https://learn.chatgpt.com/docs/dots/tasks-and-memory) includes creating visible Codex Cloud tasks in a prepared environment, inspecting results and following up on tasks the dot created. | Can our account run two distinct tasks and complete a correction without a manual relay? |
| ChatGPT Work in the cloud | [Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) can work in parallel and return results. [Plugin events](https://developers.openai.com/plugins/build/mcp-events) can trigger eligible cloud tasks. | Do we get independently addressable Worker conversations with stable identities and separate checkouts? |
| OpenAI Agents API | [Managed Codex sessions](https://developers.openai.com/api/docs/guides/agents-api/overview) support continuation, tools and subagents. Our application would drive sessions and pay separate API and environment charges. | Would programmatic control justify extra code, credentials and billing? |

Start with a dot if eligible. Check [account availability and usage](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot) and [approval rules](https://learn.chatgpt.com/docs/dots/controls) first. A dot can also coordinate local work while a [connected computer](https://learn.chatgpt.com/docs/dots/computers-and-apps) is online. Local skills depend on that computer. Supply the essential instructions and acceptance criteria in the cloud for a Mac-off trial. Confirm which plugins each delegated task can use independently.

## First experiment

**Proposed · No deployment.** Use one explicitly authorized dot and two read-only coding tasks on a disposable objective. This tests the host's supervision ability before connecting Coordinator.

1. Verify the saved environment and actual repository revision. On 22 December the saved **Coordinator Development** configuration was runnable and targeted `main`. That inventory check did not start a task. [Published environments](https://learn.chatgpt.com/docs/environments/cloud-environments) can preserve an earlier checkout.
2. Give the dot a bounded task count, end time and escalation rule. Ask it to start separate cloud tasks A and B in that environment. Have A inspect a synthetic example and B independently check it. Withhold one required result from B's initial response by design.
3. Observe whether the dot notices the missing result, sends one follow-up to B in the original task, inspects the answer and reports both outcomes. Record thread references privately, actual revisions, approvals, manual interventions and usage. Count a manual relay as a failed autonomy check even if the answer is correct.
4. Stop if it cannot create or revisit the intended tasks. A single response summarizing internal subagents would answer a different question. A pass establishes native delegation only. It leaves board authorization, integration and overnight reliability open.

## Proposed hosted architecture

```mermaid
flowchart TD
    U[User approves bounded objective] --> D[Hosted Coordinator agent]
    D -->|Create and follow up| W[Separate Codex Cloud Workers]
    W -->|Native results| D
    D <-->|Reviewer tools| S[Hosted Coordinator service]
    W -->|Scoped reports and patches| S
    S <--> B[(Persistent SQLite board)]
    S --> V[Disposable verification checkout]
    V -->|Evidence| S
    S -.->|Optional MCP Events| D
    D --> R[Morning review]
```

A single always-on Node service with a persistent SQLite volume is one candidate. Railway offers [volumes](https://docs.railway.com/volumes), [scheduled backups](https://docs.railway.com/volumes/backups) and [optional sleeping](https://docs.railway.com/deployments/serverless). If selected, keep the service awake, rehearse restore and fence concurrent owners. Keep code execution separate from the board and its credentials. The [persistent service design](persistent-coordinator-service.md#proposed-service-boundary) covers ownership. We have not deployed or benchmarked this arrangement.

## What a board trial would need

- **Reviewer authority.** The [cloud allowlist](../../scripts/cloud-tools.json) contains seven Worker tools. Design an authenticated reviewer identity limited to one objective before exposing delegation or review. Keep application authority distinct from tunnel access. A Director observer remains read-only.
- **Worker authorization.** [Current grants](../../src/cloud-grants.ts) use a five-minute challenge, a local reviewer's approval and a fifteen-minute grant tied to the gateway process. Expiry or restart stops access. Test bounded renewal or safe suspension. Never infer authority from a task ID or simply extend every grant overnight.
- **Continuity.** Try a disposable hybrid board first if it will isolate an integration question. [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) requires an online client. Evaluate [MCP Events](mcp-events.md) only if native follow-up misses work or another harness must wake the reviewer.
- **Verification and stopping.** Bind submitted patches to the approved base, verify combined changes remotely and preserve reviewer receipts. Set a deadline, spend and retry limits, allowed paths and human-only decisions. Treat an approval pause as a recorded blocker. Test stopping delegated tasks and future schedules separately from pausing the dot.

Revisit hosting after native supervision passes and an actual objective needs Mac-off operation. A final trial would need an independently observed offline interval, recovery after interruption, one decision per report and a morning summary reconciled against the board. Publishing changes or merging requires its own authorization.
