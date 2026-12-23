# Agent plugins and approved Worker profiles

**Future proposal · Unscheduled** · 22 December 2026 · [Research index](README.md)

Could Buddy learn the Coordinator workflow once and choose from a small team of approved specialists for each objective? Today we repeat pairing, delegation and review instructions in a setup message. A plugin could carry those instructions across projects. A separate decision is which Workers Buddy may use and what each may do.

**Director recommendation.** Try one skill on the existing connection first. Revisit Worker profiles if choosing a harness or explaining a role repeatedly causes mistakes. The [16.2 offline handoff](../reports/stage-16-event-driven-coordinator.md#162-offline-handoff) already binds an approved brief to one objective. Keep plugin experiments separate from Stage 16 and the [Stage 7 skill proposal](../plans/stage-7-skill-governance.md). This research authorizes no implementation, installation or live trial.

## What the harnesses support

**Documented externally.** A skill describes a workflow. A plugin distributes capabilities. A named agent defines how a particular harness should perform a task. The harness controls native delegation. Coordinator controls access to its board and the launches it performs.

| Environment | Packaging and specialization | Who controls delegation and permissions? |
| --- | --- | --- |
| [Claude Code](https://code.claude.com/docs/en/plugins/overview) | A versioned plugin can include skills, commands, agents, hooks and MCP servers. Agents can preload skills and select tools and a model. | A [main agent can restrict the types it spawns](https://code.claude.com/docs/en/sub-agents#restrict-which-subagents-can-be-spawned). Plugin agent files ignore per-agent `hooks`, `mcpServers` and `permissionMode`. |
| [Local Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents) | Installable plugins supply skills and tools. Define named agents separately in project `.codex/agents/*.toml` or personal `~/.codex/agents/*.toml` files. | A user, applicable skill or `AGENTS.md` can request delegation. Custom agents can set instructions, model and reasoning effort and disable capabilities. They inherit the parent's sandbox, approvals, provider and MCP servers. |
| [ChatGPT and Codex Cloud](https://learn.chatgpt.com/docs/plugins) | Supported account plugins can supply skills and MCP tools. A [dot can create and revisit distinct tasks](https://learn.chatgpt.com/docs/dots/tasks-and-memory), including coding tasks in a configured cloud environment. | [Plugin availability](https://learn.chatgpt.com/docs/dots/computers-and-apps) depends on the account, workspace and execution environment. Local skills require a connected computer. Selection of a plugin-defined agent by name in a dot-created task remains unverified. |
| [OpenCode](https://opencode.ai/docs/agents/) | Native agent definitions, [skills](https://opencode.ai/docs/skills/), [MCP servers](https://opencode.ai/docs/mcp-servers/) and [plugins](https://opencode.ai/docs/plugins/) have their own configuration. | The parent can deny all `subagent` launches and allow named exceptions. The child uses its own [permissions](https://opencode.ai/docs/permissions/). Check the installed version before adopting the current syntax. |
| [Google Antigravity](https://antigravity.google/docs/plugins/) | Plugins can include skills, MCP servers, rules, hooks and custom primary agents or subagents. | Plugin agents can carry tool allowlists and model tiers. The CLI can select a primary agent. Whether a packaged agent preserves our ACP restrictions needs a separate test. |

Anthropic uses a Coordinator in its example. This abbreviated definition lets the main thread delegate through the Agent tool to two named types.

```yaml
---
name: coordinator
description: Delegate approved research and implementation
tools: Agent(worker, researcher), Read
---
```

The type restriction applies when launched as the main thread with `claude --agent coordinator`. A nested subagent ignores the parenthesized list.

In Codex, a local [PreToolUse hook](https://learn.chatgpt.com/docs/hooks#tool-coverage) can intercept `spawn_agent`. The `SubagentStart` hook cannot veto startup. Cloud orchestration does not run local plugin hooks. We found no documented Codex equivalent of Claude's per-parent type list. [Codex issue 18988](https://github.com/openai/codex/issues/18988) requesting plugin registration of custom agents was open on the research date.

## What travels between projects

The [Agent Plugins specification](https://agent-plugins.org/specification) covers [Agent Skills](https://agentskills.io/), MCP servers and hooks. Its [compatible clients](https://agent-plugins.org/compatible-clients) include ChatGPT/Codex and Google Antigravity. Clients choose which components to support. Named agent definitions, launch policy and installation permissions remain specific to each host.

- **Claude Code** uses `.claude-plugin/plugin.json` alongside `agents/`, `skills/`, `.mcp.json` and `hooks/hooks.json` at the plugin root.
- **OpenAI** [recommends](https://developers.openai.com/plugins/build/plugins) root `plugin.json` and, for bundled servers, `mcp.json` with an explicit transport. The current `@plugin-creator` scaffold generates the supported compatibility layout with `.codex-plugin/plugin.json`.
- **Codex** reads custom agent definitions from TOML. A skill's [`agents/openai.yaml`](https://learn.chatgpt.com/docs/build-skills) describes presentation, invocation and dependencies.

Repository and personal marketplaces can distribute local packages. Workspace admins can [sync a private GitHub marketplace](https://learn.chatgpt.com/docs/enterprise/plugin-management). A shared catalog does not guarantee cloud availability. Imported packages declaring even remote HTTPS servers can be marked Desktop only. An app reference alone cannot remove that restriction.

## A · Give Buddy one Coordinator skill

**Verified locally and through the private probe.** In [C2](../reports/cloud-workers.md#bc2--reach-the-mac-and-discover-a-native-tool), the uploaded package was Desktop only. The cloud Worker made zero native calls. Connecting the same tunnel as a custom MCP server produced a verified marker read. In [15B.6](../reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison), one setup turn, challenge confirmation and watch served two jobs. Buddy needed zero Director relays after task creation on either job. The local control needed five. Local OpenCode responses were scripted. A plugin would have to reduce setup or errors to improve on that result.

**Proposed experience.** “Buddy, use the Coordinator plugin to manage the approved objective.”

Start with one short `coordinate` skill. Adapt the [Orchestrator guidance](../../.agents/skills/coordinator-orchestrate/SKILL.md) to the hosted reviewer tools. Cover pairing, subscribing, reading current work after a wake, checking evidence, correcting only the incomplete report and stopping on uncertain delivery. Leave changing facts such as the checkout, revision, budget and expiry in the approved brief. Keep proofs and credentials out of the package.

If separate setup and review instructions prove useful, a private package could grow to this layout.

```text
coordinator-plugin/
├── plugin.json
├── .app.json
└── skills/
    ├── setup/SKILL.md
    ├── coordinate/SKILL.md
    └── review/SKILL.md
```

OpenAI's [manifest extensions](https://developers.openai.com/plugins/build/plugins#add-an-onboarding-skill) include `extensions.com.openai.onboardingSkill` for user-invoked setup and `apps` for an existing registered integration via [`.app.json`](https://learn.chatgpt.com/docs/enterprise/plugin-management#reference-an-existing-app-with-appjson). Test whether Buddy can use the skill with the existing Coordinator Probe Cloud registration. A successful setup in a different conversation leaves event delivery to Buddy unproven.

**Smallest comparison.** After separate approval, compare the existing setup message with the short request above on equivalent disposable jobs. Keep the MCP connection, roles and evidence requirements constant. Check for an actual [event-triggered turn](https://developers.openai.com/plugins/build/mcp-events), an authorized read, a correct decision and an independently verified receipt. Test an expired grant and an unrelated request. Neither should start work. Count setup steps, instructions, approvals, relays, errors and cleanup. Keep the simpler approach if the package adds as much work as it removes.

## B · Let Buddy choose approved specialists

**Proposed profiles.** The user approves the available options for the objective. Buddy chooses within that set. These examples illustrate assignments. We have yet to compare model performance on them.

| Profile | Harness and model | Intended work |
| --- | --- | --- |
| Researcher | OpenCode with MiniMax | Investigate documentation or approved excerpts |
| Developer | Codex Cloud | Implement and test a change in a disposable checkout |
| Reviewer | Antigravity with Gemini | Independently check a claim and report evidence |
| Local specialist | Codex Desktop | Work with approved local project resources |

```mermaid
flowchart TD
    U[User] -->|Approve scope and options| D[Director]
    D <-->|Brief and scoped result| M[Coordinator MCP]
    A[Board owner] -->|Final acceptance| M
    M <--> S[(SQLite board)]
    M <-->|MCP Events and review| B[Buddy chooses an approved profile]
    B -->|Native task| C[Codex Cloud developer]
    B -->|Connected computer| L[Local Codex specialist]
    B -->|Authorized launch| R[Local ACP runner]
    R --> O[OpenCode with MiniMax]
    R --> G[Antigravity with Gemini]
    C & L & O & G --> E[Worker submits evidence for its attempt]
    E -->|Scoped report| M
```

Reuse the [approved request](../../src/dot-requests.ts), [ACP grants](../../src/acp-grants.ts), [cloud grants](../../src/cloud-grants.ts) and [seven Worker tools](../../scripts/cloud-tools.json). Bind the selected harness, model, reviewed skills, permitted inputs, effort, limits and expiry to the assignment. A specialist called Reviewer can submit a critique. Only the assigned board reviewer can decide the report. A native task can exist before Coordinator grants access. Count task creation and authorized board activity separately.

The [OpenCode runner](../../src/opencode.ts) currently uses a private configuration and [denies tools by default](../../src/minimax-relay.ts). The [Antigravity runner](../../src/antigravity.ts) selects a scoped agent. [6G](../reports/stage-6g-gemini-antigravity.md#subscription-profile) still observed extra helpers. Prove the actual denied call and the expected receipt before trusting a narrower tool list. A Worker should never gain permission to recruit another Worker merely by loading a plugin.

**When to revisit.** During [Stage 7](../plans/stage-7-skill-governance.md), compare a plain assignment with one approved specialist on the same task. Include a case where no extra skill helps. Check that an unapproved profile, a changed skill revision and a stale grant cannot acquire access. Measure review effort, corrections and unnecessary launches. Consider separate Coordinator and [Worker](../../.agents/skills/coordinator-worker/SKILL.md) packages only if they reduce recurring setup or role confusion. Leave the [Director](../../.agents/skills/coordinator-director/SKILL.md) free to work directly.
