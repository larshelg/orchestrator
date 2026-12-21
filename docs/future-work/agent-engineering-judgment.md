# Engineering judgment and skill selection

**Future proposal · Unscheduled**

**User preference · 21 December 2026.** Do not overengineer the skill system. Use the [Director's existing simplicity guidance](../../.agents/skills/coordinator-director/SKILL.md#keep-the-system-simple) by default. If a recurring problem warrants an external skill, **prefer [`andrej-karpathy-skills`](https://github.com/multica-ai/andrej-karpathy-skills) and try its [`karpathy-guidelines`](https://github.com/multica-ai/andrej-karpathy-skills/blob/main/skills/karpathy-guidelines/SKILL.md) skill alone first.** Skip the extra skill when the existing guidance is enough.

## What prompted this

Capable agents can anticipate many future requirements and recruit Workers to solve them. Our hypothesis is that this can lead to unnecessary abstractions, configuration and coordination. The same risk applies to collecting skills that give overlapping advice. We reviewed the published instructions and have yet to measure their effect on Coordinator.

The Karpathy guidelines ask agents to surface assumptions, avoid speculative features, keep edits tied to the request and define checks for success. The open question is whether they improve decisions beyond our current guidance or add unnecessary questions during autonomous work.

## Ideas worth borrowing

| Source | Useful idea and limit |
| --- | --- |
| [Matt Pocock · Codebase Design](https://github.com/mattpocock/skills/blob/main/skills/engineering/codebase-design/SKILL.md) | Imagine removing a module. Does its complexity disappear or move into every caller? Use this question directly during review. |
| [Matt Pocock · Improve Codebase Architecture](https://github.com/mattpocock/skills/blob/main/skills/engineering/improve-codebase-architecture/SKILL.md) | Reserve independent exploration for a specific architectural problem. Routine edits can skip extra agents and reports. |
| [Softaworks · Reducing Entropy](https://github.com/softaworks/agent-toolkit/blob/main/skills/reducing-entropy/SKILL.md) | Ask what the change makes obsolete. Reject deletions that weaken verification, permissions or recovery, even if they shrink the codebase. |
| [Anthropic · Skill Creator](https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md) | Compare the proposed guidance against the current version on the same task. Existing tests and review notes can support the comparison. |

## When to revisit

Revisit during [Stage 7](../plans/stage-7-skill-governance.md) or the [post-Stage 9 simplification challenge](../reports/stage-10-simplification.md) if reviews repeatedly find avoidable complexity. After separate approval, give two fresh Directors the same objective, starting revision, model, permissions and acceptance checks in isolated worktrees. Add only `karpathy-guidelines` to the second run.

Require both results to preserve correctness and safeguards. Compare unnecessary changes, setup, Worker launches, review time and human interventions. Record the tested revision and trade-offs in the existing review. A single win merits a repeat. If the benefit is unclear, keep the current guidance and stop.

This research authorizes no installation, skill activation or trial.
