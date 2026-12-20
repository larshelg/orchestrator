# Development plan template

Start with `docs/plans/stage-<id>-<topic>.md`. Use a stable lowercase filename, quoted stage and phase IDs, and the [plan lifecycle](development-lifecycle.md#track-a-plan). List only actual prerequisites under `depends_on`. The roadmap specifies order. Adapt the sections to the work and preserve useful existing structure.

```markdown
---
id: "<id>"
title: <Outcome>
status: proposed
owner: director
depends_on: []
current_phase: "<id>.1"
---

# Stage <id> · <Outcome>

## Objective and scope

Describe the user outcome, motivation, exclusions and what should stay unchanged.

## Acceptance criteria

State what would establish success and which outcomes must be independently verified.
Preserve the agreed wording. Record later amendments in the decision history.

## Findings and proposed design

- Link any relevant engineering findings and explain how they affect the design or checks.
- Link sources and identify relevant versions.
- Separate documented support, direct observations and open questions.
- Compare alternatives and explain integration points, permissions and failure handling.

## Decision history

| Date | Decision or proposal | Reason and effect on the plan | Source or approver |
| --- | --- | --- | --- |
| <Date> | <Choice or amendment> | <Trade-off and previous commitment> | <Authority or pending decision> |

## Development checklist

### <id>.1 <First independently verifiable outcome>

- [ ] Demonstrate the smallest complete path and check the intended result.
- [ ] Exercise a failure and verify that protected state stays unchanged.

### <id>.2 <Next outcome>

- [ ] Verify the broader workflow, including any dependency on the first phase.

## Evidence

### <Date> · <Phase and experiment>

**Setup.** Identify the revision, environment, data scope, real participants and simulations.
**Check.** Describe the action, expected result and actual observation.
**Intervention.** Record any failure, correction and repeat result.
**Limits.** List what remains unverified, outstanding cleanup and the next decision.

## Outcome and lessons

Compare the result with the approved scope. Record remaining limitations and deployment status.
Link any reusable findings added, revised or superseded by this evidence.
```

Use stable phase headings. Write checkboxes as observable results, such as “Replay the review and confirm one decision”. Link each check to dated evidence as it arrives. Leave partial or blocked checks open and preserve earlier observations after a successful repeat.

For a worked example see [Stage 6C](../../../../docs/reports/stage-6c-opencode.md#development-checklist). Follow the [closeout procedure](development-lifecycle.md#close-the-plan) to turn the plan into its final report.
