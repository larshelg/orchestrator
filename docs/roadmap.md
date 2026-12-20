# Coordinator roadmap

**Goal** — Give the Coordinator one objective and receive a verified result without carrying messages between chats.

**Installed** · [Stage 6E](reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) is verified in a fresh Desktop reviewer on build `52b455f31b1b`, schema 11. The live board remains local. Cloud is off pending a dedicated production key and app. OpenCode remains disabled.

## Open stages

| Order | Plan | Outcome |
| --- | --- | --- |
| Proposed · deferred | [6F · On-demand cloud Workers](plans/stage-6f-on-demand-cloud-workers.md) | Give Coordinator a dedicated private connection and let it manage the gateway for authorized work. Cloud stays off. |
| Blocked · MiniMax Credit setting | [6G · Local Gemini Workers](plans/stage-6g-gemini-antigravity.md) | The candidate passed two installed mixed trials with real Gemini and scripted MiniMax. Included MiniMax quota is authorized once automatic Credit usage is verified off. |
| Proposed | [7 · Skill governance](plans/stage-7-skill-governance.md) | Test recommendations, govern workspace installs and learn from reviewed outcomes. |

Each plan holds its status, scope, checklist and evidence. To resume, read the [Director handoff](director-handoff.md) and follow the [execution procedure](../.agents/skills/coordinator-director/references/development-lifecycle.md#execute-an-approved-plan).

## Completed stages

| Stage | Verified outcome |
| --- | --- |
| [6E · Cloud Worker production readiness](reports/stage-6e-cloud-workers.md) | Installed the opt-in gateway and verified private Worker discovery, approval, reporting and revocation on disposable data. All 77 live records were preserved. |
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

**6H · Compatible ACP harnesses** is reserved for a separate plan. Use the differences between OpenCode and Antigravity identified in [6G](plans/stage-6g-gemini-antigravity.md) to guide that discussion.

[Memory research](future-work/memory.md) covers an independent service, Director-led maintenance and learning from experience. Stage 8 remains a proposal.

[Architecture](architectur.md) · [Original plan](archive/plan.md) · [Manual pilot](reports/pilot.md) · [Parallel Worker proposal](archive/parallel-workers.md)
