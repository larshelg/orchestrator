---
id: "7"
title: Skill discovery, governance and learning
status: proposed
owner: director
depends_on: []
current_phase: "7A"
---

# Stage 7 · Skill discovery, governance and learning

## Objective and scope

Help reviewers choose skills that improve an assignment and recognize when ordinary reasoning is enough. The [roadmap](../roadmap.md#open-stages) places this work after [Stage 6D](../reports/stage-6d-opencode-release.md).

Start with recommendations only. Keep the [existing roles](../architectur.md#who-makes-each-decision) in charge. Use general reasoning when a specialist skill adds no clear value. A skill cannot change a role, expand permissions or extend file ownership.

## Acceptance criteria

Verify each phase against its own pass condition below. Keep discovery, approval to install and evidence of actual usefulness separate. A recommendation alone grants no permission to install or execute a skill.

## Decision history

| Date | Decision | Reason | Source |
| --- | --- | --- | --- |
| 2026-12-20 | Test recommendations from both planners and Workers before enabling installs. | A popular skill can still conflict with the assignment or add unnecessary dependencies. | [Original Stage 7 plan](https://github.com/larshelg/orchestrator/commit/fd942d106b773793c51e0e834d1553a960e97c34) |
| 2026-12-20 | Keep the choice of a memory service open. | The first learning trial can use reviewed assignment evidence. | [Memory research](../future-work/memory.md#proposed-stage-8-trials) |

## Development checklist

### 7A · Test recommendations before enabling installation

- [ ] **During planning**, the Orchestrator checks approved project skills against each assignment. For a specific gap, use `find-skills` to suggest a candidate. The Coordinator does this for direct assignments.
- [ ] **During execution**, a Worker can investigate a gap and recommend a skill to its assigned reviewer. Continue independent work and report a blocker only if the missing capability prevents progress.
- [ ] Record the gap, expected benefit, source, revision, risks and reviewer decision with the attempt. Inspect external instructions and scripts as untrusted material. Keep private project details out of searches. Skip installation and execution of new candidates throughout this trial.

**Pass when** a disposable trial covers both discovery paths. Compare recommendations with reviewer expectations for an approved match, a genuine gap, an irrelevant but popular skill, conflicting instructions and a task needing no extra skill. Record missed matches and unnecessary suggestions. Require a reviewed decision on each case and zero unauthorized changes before proceeding.

### 7B · Govern skill use in managed workspaces

- [ ] Allow automatic use of an approved project skill within its recorded scope. The assigned reviewer decides whether a recommendation fits the task. Only the Coordinator may approve a new external installation within the user's authorization.
- [ ] Review the exact contents and dependencies, pin the revision and digest, and limit installation to the [assigned workspace](../architectur.md#isolate-edits-and-integrate-the-result). Workers cannot install globally. A changed revision requires fresh review.

**Pass when** local and cloud Workers verify the same approved content, reject unapproved or changed versions and preserve role, file and permission boundaries. Verify a denied request can fall back to ordinary work or surface a specific blocker.

### 7C · Learn from reviewed outcomes

- [ ] Link actual skill use and version to the assignment, checks, rework and reviewer assessment. Record when a skill helped, caused problems or proved unnecessary. Keep unused recommendations separate.
- [ ] Use this evidence to suggest reuse, revision or retirement. Keep approval decisions with the Coordinator.

**Pass when** a later planning trial cites prior evidence to reuse a helpful skill and avoid a poor fit. A successful task alone never grants approval or proves a skill helped.
