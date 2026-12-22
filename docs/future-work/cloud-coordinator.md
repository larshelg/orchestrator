# A dot as Coordinator for local and cloud Workers

**Mixed-team comparison complete in [15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) · Overnight hosting unscheduled** · 22 December 2026 · [Research index](README.md)

**User decision after 15B.** [A hosted dot with MCP Events](../architectur.md#coordinator-delivery) is the target for future coordination. Keep local Desktop dispatch supported and [autonomous ACP orchestration](acp-coordinator.md) frozen. The Mac stays online in this design. Overnight operation with the Mac off is a separate hosting decision.

The [Stage 16 proposal](../plans/stage-16-event-driven-coordinator.md) covers the Mac-online workflow through a read-only trial on a real project. The hosting alternatives below remain unscheduled.

## One board and two conversations

**Proposed experience.** Discuss ideas, approve scope and review evidence in the existing Director chat. The Director can still do straightforward work directly. For a delegated objective, hand over the brief, constraints, acceptance criteria and stopping conditions through the board. The dot runs the team in the background. Talking to the dot directly is optional.

```mermaid
flowchart TD
    U[User] <-->|Plan and review| D[Director chat]
    U <-.->|Optional progress check| C[Dot as Coordinator]
    D -.->|Approved objective| M[Coordinator MCP app]
    M -.->|Attention required| C
    C <-->|Scoped reviewer tools| M
    M <--> B[(One SQLite board)]
    M -->|Authorized evidence and status| D
```

**Documented externally.** A dot can [delegate and follow up in separate threads](https://learn.chatgpt.com/docs/dots/tasks-and-memory), use [supported plugins and a connected computer](https://learn.chatgpt.com/docs/dots/computers-and-apps), and respond to [MCP Events](https://developers.openai.com/plugins/build/mcp-events) when eligible. Delegated threads get their own context. A subscription in the dot does not establish a wake-up path back into a local Director chat.

| Participant | Proposed access | Boundary to preserve |
| --- | --- | --- |
| Director | Submit a user-approved brief and inspect results | Submission would need a new scoped action. Today's Director observation is read-only. Never pair the Director as the production reviewer. |
| Dot | Read its inbox, delegate, request corrections and review evidence for the approved objective | Bind reviewer identity, budget and expiry independently of the tunnel. Escalate decisions reserved for the user. |
| Worker | Claim one attempt, report blockers and submit evidence or a patch | Keep the existing Worker grant separate from reviewer tools. |

**Verified through the private probe.** In [15B.1](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b1-event-probe), Buddy subscribed, woke on one matching event, read its synthetic marker and unsubscribed. The Mac verified the read independently. A one-time read of synthetic data required no follow-up message.

In [15B.2](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b2-private-handoff) Buddy used a private grant to read two synthetic reports and decide both. The Director independently inspected the receipts.

In [15B.3](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b3-local-supervision) the dot requested and reviewed one local OpenCode run with scripted responses. The first run required a manual stop.

In [15B.4](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b4-mixed-team) Buddy created a visible Codex Cloud task and returned to that task for a missing Git tree ID. The first mixed setup stopped because the next Worker started above the checkout. With the checkout path specified, Buddy kept the local report, requeued the cloud report and obtained a correction in the same task under a fresh grant. One event started the repeat. Four native callbacks carried it to completion.

In [15B.5](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b5-recovery) the Mac stopped only the test tunnel client. Two scripted reports accumulated. On reconnect a single watch brought Buddy back to review them, including two deliberate pauses. The final read returned just the outstanding report. The Mac service retained the pairing and scheduled both retries.

In [15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) the Director confirmed one pairing for two fixed briefs. Buddy started two separate cloud tasks, corrected each in its original thread and recovered a deliberate pause. Both receipts matched the boards. Each local OpenCode run used scripted responses.

**Unverified.** Recovery after a lost native task callback or full gateway restart, automatic wake-up of the Director and rendering of Board or Mission Control inside a dot need separate checks. The board remains reviewer-only. A Director can use [Mission Control with an observer grant](../operator.md#director-observation).

## One Coordinator and several execution environments

**Proposed hybrid design.** The dot can use native Codex delegation where available and ask the local service to launch authorized ACP Workers. A Worker needs its own scoped route to the board. A native thread reference alone grants no board access.

```mermaid
flowchart TD
    subgraph Hosted[ChatGPT Cloud]
        D[Dot as Coordinator] -->|Delegate and follow up| C[Codex Cloud Workers]
    end
    subgraph Mac[Mac online]
        T[Secure MCP Tunnel client] --> M[Coordinator MCP app]
        M <--> B[(SQLite board)]
        M --> R[Existing ACP Worker runner]
        R --> O[OpenCode with MiniMax]
        R --> G[Antigravity with Gemini]
        L[Local Codex Workers] -->|Scoped reports| M
        O -->|Scoped reports| M
        G -->|Scoped reports| M
    end
    D -->|Private reviewer plugin| T
    D -->|Connected computer| L
    C -->|Worker tools| T
    M -.->|Signed event webhook| D
```

The tunnel carries incoming MCP calls. Event webhooks go out to the host's verified callback. The two roles in the diagram share the service, with distinct permissions. Use one delivery route per assignment and one wake-up route per reviewer. A second prompt from the dispatcher could duplicate a native delegation or a dot wake-up.

**What became simpler?** The local control used five Director relays after cloud task creation. Buddy needed zero on both jobs. Native callbacks carried routine replies. The Mac service still checked grants, launched local work, stored evidence and scheduled a deadline for an unanswered report. Keep Desktop dispatch available. A real project with repeated handoffs would help measure whether this saving justifies maintaining the hosted connection.

## What has to stay online

The **Coordinator agent** delegates, reviews and decides. The **Coordinator service** enforces scope, stores the board and records evidence and receipts. A cloud conversation can keep running while the service it needs is unreachable.

| Mode | Agent | Service and Workers | Mac requirement |
| --- | --- | --- | --- |
| Local baseline | Desktop reviewer | Local board and authorized Desktop or ACP Workers | Online for local work |
| Hybrid pilot | Hosted dot | Mac-hosted service via tunnel, local or cloud Workers | Online for service access and any local work |
| Fully hosted proposal | Hosted agent | Remote service, persistent board, cloud Workers and remote verification | May be off if every required dependency is remote |

[Stage 6E](../reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) proved a cloud **Worker** could report to a local reviewer. The Director relayed messages and operated the gateway. The [deferred 6F proposal](../plans/stage-6f-on-demand-cloud-workers.md) keeps that reviewer and board on the Mac. Neither establishes overnight operation. Cloud access to the live board remains off.

## Candidate hosts

**Documented externally.** The options differ in who starts the next turn, where a Worker runs and who pays for execution.

| Option | Evidence | Remaining question |
| --- | --- | --- |
| ChatGPT dot | [Assigned work](https://learn.chatgpt.com/docs/dots/tasks-and-memory) includes creating visible Codex Cloud tasks in a prepared environment, inspecting results and following up on tasks the dot created. | Can a real project retain the same autonomy through gateway restart and subscription renewal? |
| ChatGPT Work in the cloud | [Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) can work in parallel and return results. [Plugin events](https://developers.openai.com/plugins/build/mcp-events) can trigger eligible cloud tasks. | Do we get independently addressable Worker conversations with stable identities and separate checkouts? |
| OpenAI Agents API | [Managed Codex sessions](https://developers.openai.com/api/docs/guides/agents-api/overview) support continuation, tools and subagents. Our application would drive sessions and pay separate API and environment charges. | Would programmatic control justify extra code, credentials and billing? |

Start with a dot if eligible. Check [account availability and usage](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot) and [approval rules](https://learn.chatgpt.com/docs/dots/controls) first. A dot can also coordinate local work while a [connected computer](https://learn.chatgpt.com/docs/dots/computers-and-apps) is online. Local skills depend on that computer. Supply the essential instructions and acceptance criteria in the cloud for a Mac-off trial. Confirm which plugins each delegated task can use independently.

## First experiment

**Earlier proposal for Mac-off supervision.** The [hybrid study](../reports/stage-15b-dot-coordinator.md#development-checklist) paired a local Worker with a cloud Worker while the Mac was online. The alternative below isolates native supervision with two cloud tasks if overnight hosting becomes a goal. It is outside 15B.

1. Verify the saved environment and actual repository revision. On 22 December the saved **Coordinator Development** configuration was runnable and targeted `main`. That inventory check did not start a task. [Published environments](https://learn.chatgpt.com/docs/environments/cloud-environments) can preserve an earlier checkout.
2. Give the dot a bounded task count, end time and escalation rule. Ask it to start separate cloud tasks A and B in that environment. Have A inspect a synthetic example and B independently check it. Withhold one required result from B's initial response by design.
3. Observe whether the dot notices the missing result, sends one follow-up to B in the original task, inspects the answer and reports both outcomes. Record thread references privately, actual revisions, approvals, manual interventions and usage. Count a manual relay as a failed autonomy check even if the answer is correct.
4. Stop if it cannot create or revisit the intended tasks. A single response summarizing internal subagents would answer a different question. A pass establishes native delegation only. It leaves board authorization, integration and overnight reliability open.

If both tests pass, the useful comparison is one local ACP Worker and one Codex Cloud Worker on a disposable board. Require a correction, interrupt a review and verify one decision per report. Count manual relays, extra turns, setup steps, background processes and recovery time against the local baseline. Stop if the reviewer needs broad access or the new path only relocates polling.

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

- **Reviewer authority.** The [cloud allowlist](../../scripts/cloud-tools.json) contains seven Worker tools. The private experiment used a separate temporary catalog. Verify account identity before shared use. Keep application authority distinct from tunnel access. A Director observer remains read-only.
- **Worker authorization.** [Current grants](../../src/cloud-grants.ts) use a five-minute challenge, a local reviewer's approval and a fifteen-minute grant tied to the gateway process. Expiry or restart stops access. Test bounded renewal or safe suspension. Never infer authority from a task ID or simply extend every grant overnight.
- **Continuity.** [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) requires an online client. Use [MCP Events](mcp-events.md) to investigate independent board updates such as ACP reports. Check whether native follow-up already covers the dot's own cloud tasks.
- **Verification and stopping.** Bind submitted patches to the approved base, verify combined changes remotely and preserve reviewer receipts. Set a deadline, spend and retry limits, allowed paths and human-only decisions. Treat an approval pause as a recorded blocker. Test stopping delegated tasks and future schedules separately from pausing the dot.

Revisit hosting after native supervision passes and an actual objective needs Mac-off operation. A final trial would need an independently observed offline interval, recovery after interruption, one decision per report and a morning summary reconciled against the board. Publishing changes or merging requires its own authorization.
