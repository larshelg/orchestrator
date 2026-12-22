# Future work and research

Start with the decision you need to make. These notes preserve alternatives and evidence. The [roadmap](../roadmap.md) tracks selected work. Check [engineering findings](../findings.md) for lessons that already apply.

| Question | Read | Revisit when |
| --- | --- | --- |
| How should a dot coordinate local and cloud Workers from one board? | [Cloud Coordinator](cloud-coordinator.md#one-board-and-two-conversations) | [Chosen direction](../architectur.md#coordinator-delivery) after [15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison). Revisit for a real project with repeated mixed-team handoffs. |
| When should we delegate, and how many Workers would help? | [Task breakdown and team size](task-decomposition.md) | Revisit after the Stage 16 trial if the Director routinely supplies the split, Workers duplicate work or the fixed team leaves work waiting. |
| Can Buddy learn the workflow once and choose approved specialists? | [Agent plugins and Worker profiles](agent-plugins.md) | Repeated setup prompts or role selection errors justify testing one skill on the existing connection. Revisit profiles during [Stage 7](../plans/stage-7-skill-governance.md). |
| Can an idle reviewer wake without a separate dispatcher process? | [MCP Events](mcp-events.md) | [15B.5](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b5-recovery) reused delivery logic inside the listener. Recheck [15.1](../plans/stage-15-local-mcp-events.md#151-host-subscription-test) when Desktop accepts third-party stdio subscriptions. |
| Could OpenCode run the local reviewer? | [ACP-driven Coordinator](acp-coordinator.md) | Research complete and frozen. [Revisit](acp-coordinator.md#when-to-revisit) for an unmet reviewer requirement. ACP Worker execution continues. |
| Can a team keep working with the Mac off? | [Overnight operation](cloud-coordinator.md#what-has-to-stay-online) | An objective requires the board, verification and Workers to remain available independently of the Mac. |
| What could make independent Workers easier to manage? | [Concord comparison](concord-comparison.md) | A replacement repeats work, a free Worker cannot be reached or two worktrees share a resource. |
| How do other frameworks launch Workers and recover replies? | [HAPI, Paperclip, Agent Relay and CoralOS](agent-frameworks.md) | A lost reply, a recurring harness stall or a need for another execution machine warrants a comparison. |
| Which lessons should survive across projects? | [Organizational memory](memory.md) | A recurring decision would benefit from outcomes across tasks. |
| Who owns recovery while chats are closed? | [Persistent service](persistent-coordinator-service.md) | Hosting, multiple instances or a change to the [Stage 9](../reports/stage-9-persistent-coordinator.md) ownership model comes up. |
| Can Directors safely delegate work on Coordinator itself? | [Development instance](development-instance.md) | Multiple Directors or a lasting development board are needed. |
| When does another skill improve results? | [Engineering judgment](agent-engineering-judgment.md) | A repeated failure survives the existing simplicity guidance. |

## How to read the evidence

**Verified locally** describes a measured result within the stated fixture. **Documented externally** describes a source or product claim. **Unverified** marks an open question or conflicting evidence. **Proposed** marks a design or experiment awaiting a decision.

## How the questions connect

The links below show where one investigation can inform another. A hosted Coordinator might follow delegated tasks without MCP Events. A handoff improvement can use existing local messaging. Both questions can be tested before deploying a service.

```mermaid
flowchart LR
    C[Concord comparison] -->|Worker handoffs| D[Development instance]
    C -->|Task decisions| M[Organizational memory]
    C -->|Worker reachability| P[Persistent service]
    F[Agent frameworks] -->|Durable replies| P
    F -->|Alternative reviewer| A[ACP reviewer research frozen]
    E[MCP Events] -->|Local wake-ups| P
    E -->|Cloud wake-ups| H[Dot as Coordinator]
    H -->|Repeatable setup and delegation| W[Agent plugins and Worker profiles]
    H -->|Decide what to delegate| T[Task breakdown and team size]
    T -->|Choose eligible specialists| W
    H -->|If Mac-off work is needed| P
```

Follow the [Director lifecycle](../../.agents/skills/coordinator-director/references/development-lifecycle.md#preserve-and-revisit-future-work) when selecting work. Keep each checklist in its plan and link back to the research. These notes grant no permission to launch agents, use credentials, change live boards or deploy.
