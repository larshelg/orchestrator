# Director development lifecycle

Use the parts that answer the current request. A design discussion can end with a recommendation. A scoped fix can begin with a failing test. For a substantial stage, keep the reasoning behind decisions and the evidence together as work progresses.

## From an idea to a plan

1. **Discuss.** Identify the outcome the user wants, what should stay unchanged and which decisions are still open. Challenge assumptions that affect feasibility or risk.
2. **Research.** Check the current architecture, expected behavior and relevant code. Verify external claims against primary sources. Record the source and version when behavior can vary by release.
3. **Experiment.** Pick the uncertainty that could change the design. Use the [experiment guidelines](experiment-guidelines.md) to compare the prediction with an observable result. Mark anything outside the test as unverified.
4. **Evaluate and design.** Compare viable options against the same constraints. Explain what existing mechanisms can be reused, what the evidence ruled out and why the recommendation fits. Keep unresolved trade-offs visible.
5. **Document and plan.** When proposing a stage, use the [stage template](stage-template.md) to turn the recommendation into numbered phases. Start with the smallest end-to-end result. Give each phase an observable pass condition, relevant failure cases and a clear boundary. Keep speculative ideas in future work until selected.

## Reuse and maintain engineering findings

**Retrieve before deciding.** Search the [findings index](../../../../docs/findings.md) by symptom, component and decision. Follow the evidence link and check the environment, version and assumptions. If a finding applies, link it from the relevant plan decision or test and explain what it changes. For a different harness, treat the lesson as a hypothesis to check. Findings grant no permissions.

**Extract after verification.** During implementation and at phase close, ask what a future Director would do differently because of this result. Keep the detailed sequence and one-off observations in the stage record. Put untested opportunities in [future work](#preserve-and-revisit-future-work). Capture a supported lesson when it changes a recurring decision, even if the underlying cause is still unknown.

**Maintain one entry per decision.** Update a matching entry in `docs/findings.md` or add a searchable heading and index link. Keep it short enough to use without reconstructing the trial.

- **When and what to do.** Name the situation, the action to take and the mistake it prevents.
- **Evidence and limits.** Link the dated observation and any regression check. Separate live observations, simulations and remaining uncertainty. Distinguish the transferable principle from local settings.
- **Recheck.** Identify a change that could invalidate the advice. If later evidence conflicts, record the exception or mark the old guidance superseded, link the replacement and preserve the original evidence and anchor.

For example, the [Worker completion finding](../../../../docs/findings.md#worker-completion-and-harness-shutdown) changes how to test a new harness. Exercise both orders of report delivery and turn shutdown. Choose timing from the new environment's evidence.

## Preserve and revisit future work

**Recognize.** A useful idea for later solves a distinct problem and would change the current scope. A defect that prevents an agreed check from passing belongs to the active plan. Keep incidental observations with the evidence they explain. During discussion, offer to preserve an idea worth revisiting. When the user already asked to save it, proceed directly.

**Capture.** Search [future work](../../../../docs/future-work/), plans and reports by problem and related terms. Extend the closest matching note with new information. For a distinct idea, create `docs/future-work/<descriptive-name>.md` and mark it **Future proposal · Unscheduled**. A short note is enough if a fresh Director can answer these questions.

- What prompted the idea, and what would it improve?
- What approach did we consider? Which observations support it and which assumptions remain untested?
- Why did we defer it, if known? What new evidence, milestone or user decision would make it worth revisiting?

Preserve useful diagrams and link relevant evidence. Distinguish user decisions from Director suggestions. Leave unknowns open. Share the file link and continue the original task when still requested. Saving an idea leaves the roadmap, phase, acceptance criteria and permissions unchanged.

**Revisit.** When the user returns to a topic, a recorded condition occurs or a planning decision touches the same problem, read the relevant note. Check what changed against current evidence. Briefly explain whether to keep it deferred, research a specific uncertainty or propose a plan. Surface it only when it helps the decision at hand.

**Promote.** When the user selects an idea for planning, use the [stage template](stage-template.md) and record the decision. If the whole note becomes one plan, move it into `docs/plans/` and preserve the original reasoning. If the research serves several topics, retain it and link the selected scope to its plan in both directions. Update affected links and the roadmap. Keep one checklist in the plan. Start at `proposed` unless the user has already approved that scope. Research or a revisit alone grants no execution authority.

For example, a new observation about maintaining memories belongs in [memory research](../../../../docs/future-work/memory.md). Using Coordinator to run its own development is a [separate proposal](../../../../docs/future-work/development-instance.md). A request to save either idea leaves the current Worker trial untouched.

## Track a plan

An idea can stay in [future work](../../../../docs/future-work/) during research. When the user wants a concrete plan, create one file under `docs/plans/` and link it from the [roadmap](../../../../docs/roadmap.md). Keep the authoritative status in the plan. Change the roadmap when priorities, scope summaries or links change.

| Status | When to use it |
| --- | --- |
| `proposed` | There is a recommendation to consider. Record research separately from remaining execution checks. |
| `approved` | The user agreed to the plan's scope and pass conditions. Record the decision and any limits. |
| `in_progress` | Authorized work is underway. Keep `current_phase` on the phase being worked or resumed. |
| `blocked` | No further independent work in scope can proceed. Record the obstacle, evidence, prior status and condition for resuming. Restore that status once resolved. |
| `verification` | Check the complete result against the agreed criteria. Return to `in_progress` if a fix is needed. |
| `completed` | All required checks have evidence. Finalize the same file as a report. Record installation separately. |

## Execute an approved plan

1. **Establish scope.** Read the latest request, handoff, plan and referenced dependencies. A direct execution request can approve the named work in the same turn. For a single phase, record that limit and leave later phases pending. Approval of a document structure, a roadmap position or a Git commit carries no permission to run an experiment.
2. **Recover the commitment.** Review the original objective, exclusions and pass conditions alongside the decision history. If the agreed version was committed, use its revision and path as the baseline. Trace renames with `git log --follow -- <path>` and inspect the recorded version with `git show <revision>:<path-at-that-revision>`. For an uncommitted plan, preserve the agreed wording and append amendments. Never invent a baseline hash or require a commit to begin.
3. **Pick up the work.** Compare `current_phase`, outstanding checks and their evidence with the actual files and environment. Resolve stale pointers, verify dependencies and reconcile uncertain external effects before retrying. For a full-plan request continue across phases until completion or a genuine blocker. For a narrower request finish the authorized portion and hand off the rest.
4. **Implement and verify.** Choose implementation details, reorder independent steps and add regression tests as needed. Respect existing permissions for external actions. Keep progress in the plan. Record a significant decision with its date, reason, authority and the prior commitment it affects.

| Finding | Director response |
| --- | --- |
| A defect breaks the agreed behavior | Preserve the failure, fix it, add regression coverage where applicable and repeat the affected check. |
| Evidence changes the technical approach | Update the design and rationale. Continue with reversible implementation choices inside scope. Bring changes to the user's goal, trust boundaries or agreed direction back with a recommendation. |
| An opportunity belongs to later work | Follow the [future-work procedure](#preserve-and-revisit-future-work) and keep the current pass criteria intact. |
| A test needs outside intervention | Record where help was needed and what that limits. If independence was required, leave that item open until an unaided repeat passes. |

Tick an item only after its stated outcome is observed. Link the result beside it. For a partial pass, record the successful part and the missing check. Reopen an item if later evidence contradicts it and retain the earlier result. Discuss material changes to scope, architecture direction, trust boundaries or acceptance criteria with the user before adopting them. Record both the original and revised commitments and who agreed. A failed test cannot justify silently relaxing a criterion.

## Consolidate and resume

Update the places affected by the work. Link to the authoritative record instead of copying its checklist.

| Where | What belongs there |
| --- | --- |
| [Project instructions](../../../../AGENTS.md) and [Director skill](../SKILL.md) | Role selection and repository conventions in the former, development practice in the latter. |
| [Roadmap](../../../../docs/roadmap.md) | Order, intended outcomes and links to open plans or completed evidence. |
| [Plans](../../../../docs/plans/) and [reports](../../../../docs/reports/) | One file per stage with the original scope, decisions, checklist and evidence. Its location reflects whether work is complete. |
| [Engineering findings](../../../../docs/findings.md) | Reusable decisions, supporting evidence, limits and reasons to recheck. Repair evidence links when a plan moves to reports. |
| [Specification](../../../../SPEC.md) and [architecture](../../../../docs/architectur.md) | Expected behavior and how the implementation works. Label proposals clearly until implemented. |
| [README](../../../../README.md) | Current setup and operator instructions. |
| [Handoff](../../../../docs/director-handoff.md) | Latest verified state, relevant working copy or installed release, open decision and a link to the next actionable item. |
| [Future work](../../../../docs/future-work/) | Unscheduled ideas and research. |

At a pause or stage transition, refresh the [current handoff](../../../../docs/director-handoff.md#current-handoff) using the [handoff protocol](handoff-protocol.md). Leave enough context for a fresh chat to explain the goal, why this approach was chosen, what passed, what remains unknown and what can happen next. Separate implementation, simulation, live verification and installation. Keep a partially completed stage in `docs/plans/`.

## Close the plan

### Technical completion

1. **Verify the whole stage.** Use [verification status](#track-a-plan) while comparing each approved criterion and recorded amendment with its evidence. Account for interventions, repeat checks and cleanup. If a required result is missing, keep the plan in `docs/plans/`, identify the open phase and report what remains. A development pilot can pass without deployment. A rollout that requires verification in a specific chat stays open until that chat confirms the build.
2. **Finalize the record.** Summarize the outcome, lessons, remaining risks and actual deployment state in the plan. Once all required checks pass, set `status: completed` and `current_phase: null`. Move the same file to `docs/reports/` with its basename, decision history, evidence and phase anchors intact. Avoid overwriting an existing report.
3. **Reconcile the documentation in the same change.** Move the roadmap entry to completed stages and check its installed release separately. Refresh the current handoff. Use the [documentation guide](#consolidate-and-resume) to update affected setup instructions, specification, architecture and reusable findings. Keep deferred ideas separate from approved work. Repair inbound links and links inside the moved report, including references from skills and other plans. Check links and diagrams, then confirm the report, roadmap and handoff agree.

### Completion review

Present the [stage completion review](stage-completion.md) in the current conversation before transitioning to the next stage. Link the finalized report and explain what the result means for the user. Technical completion stands without another sign-off. Continue within any scope the user already authorized. The review itself grants no authority to begin further work, commit, publish or activate a release.

## Improve the method

When a practice repeatedly saves work or a failure exposes a gap, identify the decision that better instructions would have changed. Propose the smallest reusable improvement. Test it against a real example and a case where it should stay out of the way. Keep one-off facts in the report. Discuss material changes to the Director's authority or responsibilities with the user before adopting them.
