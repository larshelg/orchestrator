# Director handoff protocol

**Pass condition.** A fresh Director can identify the goal, verify the baseline, explain the decisions and limits, and take the next authorized action without the previous conversation.

Use this procedure when the user requests a handoff, plans a new chat or signals that context is filling up. Refresh the current entry at a meaningful pause, blocker or stage transition. A routine question or a small completed fix that leaves the next action unchanged needs no new handoff. A discussion about handoffs alone calls for an explanation.

## Outgoing Director

1. **Establish the stopping point.** Record the user's goal and whether the next chat should discuss, investigate, implement or verify. Update the active plan with decisions, evidence and incomplete checks. Keep the checklist there. Distinguish user decisions from Director recommendations and unscheduled ideas.
2. **Check what will travel.** Run `git status -sb`, `git log -1 --oneline` and inspect relevant staged, unstaged and untracked paths. Name the last verified code revision and any work that exists only in this checkout. If changes are local, explain what a different clone would miss. Report remote state only as far as verified. A later commit or push can change this snapshot.
3. **Separate builds and evidence.** Identify the working build, installed pin and schemas where relevant. Include the last meaningful checks, what was real or scripted, what failed and what remains unverified. Link durable evidence and [reusable findings](../../../../docs/findings.md). Never depend on a temporary log or this chat to explain a decision.
4. **Account for unfinished activity.** For outstanding Workers, runners, jobs, edits or external requests, record the responsible reviewer, safe identifiers, last confirmed receipt, outstanding effects and next observation. Mark unknowns explicitly. Preserve active work and cleanup obligations. Omit credentials, pairing codes, private prompts and raw reasoning.
5. **Write one current entry.** Replace the section under [Current handoff](../../../../docs/director-handoff.md#current-handoff) using the template below. Preserve historical evidence and linked anchors. Point to the first relevant file, a concrete next action and its expected result. Describe authorization boundaries and decisions still needed.
6. **Check and deliver.** Apply the fresh-chat check below. Verify links, plan phase and Git state after editing. If a later authorized commit includes the handoff, report its resulting ID in chat. Avoid a self-referential commit hash. For a chat transfer, give the user the handoff link, any checkout requirement and the tailored prompt. Leave chat creation, messaging, commits, pushes and release changes to their own authorizations.

## Current entry template

Keep the heading stable. Replace the placeholders and omit irrelevant detail. Use links to the plan or report for long histories.

```markdown
## Current handoff

**<Date> · <Stage and phase or topic> · <State>**

**Goal and scope.** <User objective, requested mode, plan link and stopping point.>

**Baseline.** <Branch, last verified revision, local changes and checkout needs. Candidate and installed versions where relevant.>

**Evidence.** <Checks, outcomes, failures, limits and durable links.>

**Decisions and open questions.** <What was decided, why, by whom and what remains unresolved.>

**In flight.** <Active work, receipts, uncertain effects, cleanup and how to reconcile them, or none known.>

**Authority.** <What is in scope, excluded or needs authorization in the receiving chat.>

**Next action.** <First file or check, expected result and condition for proceeding or pausing.>

### Prompt for the next Director

> Act as the Director using $coordinator-director. Read docs/director-handoff.md and the linked plan. Verify the checkout and reconcile any work in flight. <Specific request and scope for this chat.>
```

Match the prompt to the user's intent. For a review, ask for the verified state and a recommendation. For authorized execution, name the phase and first check and ask the Director to continue within scope. If the user has only requested a handoff, default to a briefing. Keep the prompt short enough to paste and free of secrets.

## Incoming Director

1. Read the user's current request, the [current handoff](../../../../docs/director-handoff.md#current-handoff), the [roadmap](../../../../docs/roadmap.md) and the linked plan or report. Check the phase, prerequisites, first open item, decision history and evidence. Search [findings](../../../../docs/findings.md) for the decision or symptom. The plan owns stage status. The user sets the scope for this chat.
2. Inspect the actual checkout and compare it with the recorded baseline. Use `git merge-base --is-ancestor <revision> HEAD` when ancestry matters. Inspect later changes and local files before concluding a revision is missing. Preserve unrelated edits. If a required file is absent, locate the intended checkout or revision before rebuilding anything.
3. Verify only the environment needed for the claim. Follow the [experiment guidelines](experiment-guidelines.md#choose-checks-that-support-the-claim) for installed or live checks. Keep a development build away from a live database during routine resumption. A fresh connection cannot establish the build loaded in another chat.
4. Reconcile outstanding work through authorized observations. Check the assignment, receipt, actual files and process state separately. If delivery is uncertain, hold that action until its effects are known. Continue independent work where possible. Never assume a board identity, pair as a reviewer or repeat a paid request to find out what happened.
5. Briefly state what is verified, discrepancies or decisions that matter, and the next safe action. A saved prompt or earlier approval summary alone grants no authority. Respect valid approvals within their scope. Desktop creation and messaging require direct user authorization in the acting chat. For a briefing, stop there. For execution, follow the [approved plan procedure](development-lifecycle.md#execute-an-approved-plan).

## Fresh-chat check

Read only the current entry and its linked records. Can you explain the objective, last verified result, remaining uncertainty, available checkout, active work, permissions and first safe step? If any answer depends on recollection, repair the entry or name the unknown and how to resolve it.

Check a conflicting case too. If the checkout predates the recorded implementation, locate the missing work before relying on it. If a Worker saved a patch but no report, follow the [completion finding](../../../../docs/findings.md#worker-completion-and-harness-shutdown) before deciding whether to retry. This check can be performed from repository files without opening another chat.
