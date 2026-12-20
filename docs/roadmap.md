# Coordinator roadmap

**Goal** — Give the Coordinator one objective and receive a verified result without carrying messages between chats.

**Installed** · [Stage 6D](reports/stage-6d-opencode-release.md#production-upgrade-and-native-connection) is verified in Codex Desktop on build `b5c1b8a83d25`, schema 11. The upgrade preserved existing Codex work and left OpenCode disabled for all reviewers.

## Open stages

| Order | Plan | Outcome |
| --- | --- | --- |
| In progress | [6E · Cloud Worker production readiness](plans/stage-6e-cloud-workers.md) | The private mixed-team trial passed. [6E.7](plans/stage-6e-cloud-workers.md#6e7-production-rollout) awaits a separate rollout decision. |
| Later proposal | [7 · Skill governance](plans/stage-7-skill-governance.md) | Test recommendations, govern workspace installs and learn from reviewed outcomes. |

Each plan holds its status, scope, checklist and evidence. To resume, read the [Director handoff](director-handoff.md) and follow the [execution procedure](../.agents/skills/coordinator-director/references/development-lifecycle.md#execute-an-approved-plan).

## Completed stages

| Stage | Verified outcome |
| --- | --- |
| [6D · Production readiness for local OpenCode Workers](reports/stage-6d-opencode-release.md) | Verified the installed runner and provider limits, completed a supervised mixed-team trial and preserved all 77 records in the live upgrade. |
| [6C · Local OpenCode Workers](reports/stage-6c-opencode.md#mixed-local-trial) | A Desktop reviewer coordinated Codex and OpenCode, retried Flash at High and verified a disposable integration. Development pilot only. |
| [6B · Worker reasoning](reports/stage-6b.md) | One local Worker retried at High after a Medium attempt. |
| [6 · Reminders](reports/stage-6.md) | The reviewer received both reports after a dispatcher restart. |
| [5E · Managed workspaces](reports/stage-5e.md) | Scoped edits, conflict review, checkpoint recovery and verified integration. |
| [5A–5D · Parallel work](reports/stage-5d.md#stage-5-isolation-and-trial-checklist) | Local and mixed teams integrated six regression tests under supervision. |
| [4 · Recovery](reports/stage-4.md) | Late writes were rejected and uncertain effects held for review. |
| [3B · Dependencies](reports/stage-3b.md) | Only accepted prerequisites unlocked integration. |
| [3A · Delegated review](reports/stage-3a.md) | The Orchestrator escalated a blocker and the Coordinator confirmed the native panel. |
| [2 · Direct delegation](reports/stage-2.md) | One reminder covered both reports. Release approval stayed withheld. |
| 1 · Direct roles | [Coordinator](../.agents/skills/coordinator-supervise/SKILL.md) and [Worker](../.agents/skills/coordinator-worker/SKILL.md) skills validated. Nine tests passed on build `205230c93b5c`. |

## Exploring

[Memory research](future-work/memory.md) covers an independent service, Director-led maintenance and learning from experience. Stage 8 remains a proposal.

[Architecture](architectur.md) · [Original plan](archive/plan.md) · [Manual pilot](reports/pilot.md) · [Parallel Worker proposal](archive/parallel-workers.md)
