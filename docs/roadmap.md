# Coordinator roadmap

**Goal** — Give the Coordinator one objective and receive a verified result without carrying messages between chats.

**Direction** · [Stage 16](reports/stage-16-event-driven-coordinator.md#167-removal-and-verification) verified a hosted dot with MCP Events and local Desktop delivery with cloud off. The release uses existing reviewer connections and removes the standalone dispatcher. Hosted review still requires an online Mac and a trusted foreground host.

**Installed** · [Stage 16](reports/stage-16-event-driven-coordinator.md#project-rollout) runs build `7937c70b4f49`, schema 16. A fresh Desktop chat confirmed the pin. [Automatic delivery](operator.md#delivery) requires an explicit grant. The hosted listener, cloud gateway and external providers remain off.

## Open stages

| Order | Plan | Outcome |
| --- | --- | --- |
| Proposed | [17 · Overnight cloud operation](plans/stage-17-overnight-cloud-operation.md) | Hand off one approved job in the evening and inspect a verified result or blocker in the morning. [Test Buddy with two cloud tasks and the Mac off](plans/stage-17-overnight-cloud-operation.md#171--test-buddy-with-the-mac-off) before deciding on hosting. |
| Blocked · 15.1 | [15 · Local MCP Events](plans/stage-15-local-mcp-events.md) | [Desktop rejected third-party stdio subscriptions](plans/stage-15-local-mcp-events.md#151-host-subscription-test). Revisit when host support changes. Stage 16 verified direct Desktop queue delivery without a local subscription. |
| Proposed · deferred | [6F · On-demand cloud Workers](plans/stage-6f-on-demand-cloud-workers.md) | Give Coordinator a dedicated private connection and let it manage the gateway for authorized work. Cloud stays off. |
| Proposed | [7 · Skill governance](plans/stage-7-skill-governance.md) | Test recommendations, govern workspace installs and learn from reviewed outcomes. |

Each plan holds its status, scope, checklist and evidence. To resume, read the [Director handoff](director-handoff.md) and follow the [execution procedure](../.agents/skills/coordinator-director/references/development-lifecycle.md#execute-an-approved-plan).

## Completed stages

| Stage | Verified outcome |
| --- | --- |
| [16.8 · Simplify delivery after dispatcher removal](reports/stage-16-8-delivery-simplification.md#final-verification) | One grant path, shared test setup and one update per reminder batch. Both packaged routes recovered missed reports. All 433 tests passed. [Complete locally, rollout deferred](reports/stage-16-8-delivery-simplification.md#outcome-and-lessons). |
| [16 · Event-driven Coordinator](reports/stage-16-event-driven-coordinator.md#167-live-desktop-delivery) | Both live routes delivered assignments, blocker replies and reviews with zero manual relays after setup. All 423 tests passed after dispatcher removal. [Deployed and verified](reports/stage-16-event-driven-coordinator.md#project-rollout). |
| [15B · A dot as Coordinator through MCP Events](reports/stage-15b-dot-coordinator.md#22-december-2026--15b6-operating-comparison) | Buddy completed two mixed jobs on one watch with zero Director relays. The local control needed five. Chosen direction, pilot only. |
| [14 · Director observation](reports/stage-14-director-observation.md) | Installed read-only Mission Control for one selected board. A fresh Desktop chat confirmed [startup discovery](reports/stage-14-director-observation.md#startup-discovery-rollout). |
| [13 · Mission Control](reports/stage-13-mission-control.md) | Three local chats delivered a second read-only view with one reminder. Both packaged views verified. Installed and confirmed in a fresh Desktop chat. |
| [12 · Minimum instructions](reports/stage-12-minimal-instructions.md) | Two verified changes with zero Director follow-ups. Reverted compact signatures after two rejections and more invocations. |
| [11 · Simplify Coordinator itself](reports/stage-11-simplification.md) | Corrected the research board example and removed a redundant trial command on a prechecked client. Runtime unchanged. |
| [10.5 · Reviewer-aware reminders](reports/stage-10-5-reminders.md) | One wake covered overlapping reports. An interrupted review resumed automatically after a two-minute retry. Shipped in 10.5. |
| [10 · Simplification through self-use](reports/stage-10-simplification.md) | [Schema 16 candidate](reports/stage-10-simplification.md#candidate-acceptance) delivered all research assignments with zero manual relays. Read-only attempts cannot acquire workspaces. Two extra reviewer turns led to 10.5. Shipped with 10.5. |
| [9 · Persistent Coordinator service](reports/stage-9-persistent-coordinator.md) | [Two local teams](reports/stage-9-persistent-coordinator.md#phase-99-evidence) applied verified changes with zero manual relays across one dispatcher restart. Single-Worker supervision passed separately on scripted inputs and remains experimental. |
| [8.9 · Concurrency and service readiness](reports/stage-8-9-concurrency.md) | Reduced idle write attempts from 35 to two in the 25-Worker case. A disposable shared writer lowered burst latency. [8.9G corrections](reports/stage-8-9-concurrency.md#phase-g-evidence) integrated locally with 205 passing tests. [Publication still requires inspection after a crash](findings.md#interrupted-file-publication). No rollout. |
| [8 · System review and real-project delivery](reports/stage-8-system-review.md) | [Repeated the external objective](reports/stage-8-system-review.md#repeatability-results) with zero manual relays after setup. Verified the patch independently and passed 196 tests on schema 15. Development only. |
| [6H · Generalized ACP harness compatibility](reports/stage-6h-acp-adapters.md) | Verified OpenCode, Antigravity and a simulated third adapter through the same local delivery and review process. The project upgrade preserved all 77 records. Provider trials remain supervised and isolated. |
| [6G · Local Gemini Workers](reports/stage-6g-gemini-antigravity.md#live-subscription-team) | Verified a live Codex, MiniMax and Gemini integration from an isolated installation with two supervised recoveries. Candidate only. |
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

[Memory research](future-work/memory.md) covers an independent service, Director-led maintenance and learning from experience.

[Architecture](architectur.md) · [Original plan](archive/plan.md) · [Manual pilot](reports/pilot.md) · [Parallel Worker proposal](archive/parallel-workers.md)
