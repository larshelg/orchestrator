# Organizational memory for Coordinator

**Design proposal · [Stage 7C use case](../plans/stage-7-skill-governance.md#7c--learn-from-reviewed-outcomes) · [Proposed Stage 8 trials](#proposed-stage-8-trials)**

When an Orchestrator starts a new chat, it should be able to ask, “What worked the last time we did something like this, and how do we know?” The answer should survive a Desktop restart, a change of reviewer and the loss of the original conversation.

**Make Workers replaceable while preserving what the team has learned.** A fresh cloud Worker should be able to draw on six months of relevant production experience without receiving six months of conversations. The same knowledge should remain useful if the next Worker runs locally, uses a different model or works through another agent harness.

Coordinator already stores tasks, attempts, evidence and review decisions in [SQLite](../../src/database.ts). We could build three layers of memory on that foundation. The frontend and Sofia Studio examples and the overnight report are hypothetical. Links to Coordinator trial reports identify observations from actual runs.

[Two MCP services](#two-mcp-services) · [Access by role](#access-by-role-and-assignment) · [Worker example](#how-a-new-worker-uses-memory) · [Promotion](#memory-promotion-and-demotion) · [Dream cycle](#the-directors-dream-cycle)

For one interrupted assignment, start with the [replacement handoff experiment](concord-comparison.md#replacement-handoff). The reviewer could send a specific next step through existing mail. Cross-project learning is a separate question.

## 1. Experience — what happened

At review time, record what the Worker actually used, what the checks showed and what the reviewer observed. Link each observation to the assignment and attempt so a later reviewer can inspect the evidence.

| Field | Example |
| --- | --- |
| Task category | Frontend development |
| Project context | Existing React application |
| Skill used | React best practices |
| Skill revision | `a81fc2` |
| Environment | Cloud Worker |
| Outcome | Accepted |
| Review cycles | 1 |
| Verification | 42 tests passed |
| Reviewer observation | The change avoided unnecessary rerenders when the parent component updated. |

Keep recommendations separate from actual use. Include failed attempts, rework and assignments completed without a specialist skill. When counting assignments, group retries under the original task so repeated attempts cannot inflate the sample.

## 2. Knowledge — what we learned

Periodically, the Coordinator could compare similar assignments and summarize recurring findings. Each lesson would retain its scope, supporting and conflicting evidence, confidence, review date and the skill versions involved.

> **Lesson 24 · Frontend development**
>
> Reviewers found React best practices helpful in 12 of 14 frontend assignments. On two assignments where Workers also used a design skill, reviewers asked them to remove unnecessary dependencies.
>
> **Recommendation** — Prefer React best practices when extending an existing application. Reserve the design skill for new applications until a trial shows where it helps in an established codebase.
>
> **Confidence** — Moderate for the React recommendation. The two dependency incidents warrant investigation. We have too little evidence to judge the design skill on new applications.

A passing suite establishes that the checks passed. To assess whether a skill helped, look at specific reviewer observations and compare similar work completed without it. A change in skill version, project architecture or contradictory evidence should prompt another review.

## 3. Application — how the next team benefits

Before planning a delegated objective, the Orchestrator could retrieve relevant lessons. The Coordinator could do the same for direct assignments. For an existing React dashboard, the reviewer might select the approved React skill, skip the design skill and ask the Worker to justify any new dependency. Record which lesson informed that choice so the next review can test it.

```mermaid
flowchart TD
    A[New objective] --> B[Retrieve relevant experience and lessons]
    B --> C[Plan the team and select skills]
    C --> D[Execute assignments]
    D --> E[Review results]
    E --> F[Record experience]
    F --> G[Consolidate and review lessons]
    G -->|For the next objective| B
```

## Two MCP services

Give every participating agent the same Memory MCP interface. Keep it independent of the model, the orchestration software and the storage provider. A Worker can look up a relevant lesson directly while its Orchestrator concentrates on planning and review.

| Coordinator MCP | Memory MCP |
| --- | --- |
| What are we doing? | What do we know about this kind of work? |
| Who owns the current attempt? | What have previous teams learned? |
| What is running? | What worked in comparable situations? |
| What requires approval? | What should we avoid and why? |
| What has completed? | Which reviewed procedures apply? |

```mermaid
flowchart TD
    U[User] --> C[Coordinator]
    C --> O[Orchestrator]
    O --> W[Local, cloud or other model Workers]
    C & O & W --> A[Coordinator MCP]
    C & O & W --> M[Memory MCP]
    A --> B[(Authoritative board)]
    A -->|Reviewed outcomes shared asynchronously| M
    D[Director dream cycle] -->|Development and shared evidence only| M
    M --> P[Check identity and scope]
    P --> L[(Lessons and observations)]
    P --> G[Versioned procedures in Git]
    P --> E[Authorized experiment and artifact references]
```

Coordinator owns the outcome of each attempt, including the review decision. After the decision commits, Memory can import the authorized evidence using the board, attempt and review event IDs to recognize a replay. If Memory is offline, the team can finish the task and retry the import later. A recalled summary cannot reopen a task, establish who is available or grant approval. Check the board for current state.

## Access by role and assignment

The service should derive access from the authenticated identity, project, board and active assignment on each call. A query may narrow the search. Supplying a different role, project or bank name cannot expand it. Apply the same checks to summaries, cached answers and evidence links.

| Memory | Coordinator | Orchestrator | Worker | Director |
| --- | --- | --- | --- | --- |
| Personal preferences | Relevant, authorized subset | Only preferences needed for the objective | None | None |
| Project knowledge | Read and maintain | Read and propose | Read relevant material | Explicitly shared material |
| Domain expertise | Read | Read | Read relevant material | Explicitly shared material |
| Experiment history | Read | Review team results | Submit own observations and read approved findings | Explicitly shared evidence |
| Validated procedures | Read | Read | Read applicable versions | Propose changes |
| Orchestration lessons | Read | Read | Read relevant guidance | Maintain development lessons |
| System improvements | Review | Propose | Propose | Develop and test |

If a separate user-facing listener handles conversations, keep personal preferences and conversation history there. It can give the Coordinator a relevant constraint such as a preference for minimal manual intervention. Each agent keeps its own temporary session notes. Neither a shared objective nor a shared model grants access to another agent's conversation.

When an attempt closes or a Worker is replaced, expire that attempt's access. A replacement receives a fresh grant and the reviewed checkpoint for its own assignment. Test that the old Worker can neither retrieve new material nor submit further observations. The [cloud pilot](../architectur.md#route-each-call-and-check-its-authority) provides a precedent for checking each call on a disposable board.

### Project memory and Director memory

Keep two kinds of knowledge separate. A project's conventions may be useful to every Worker on that project. A lesson about how to delegate work could improve Coordinator itself.

| | Project memory | Director memory |
| --- | --- | --- |
| Purpose | Help a team deliver work in one project | Improve how Coordinator manages work |
| Contents | Architecture, conventions and project decisions | Delegation, recovery, integration and agent behavior |
| Example | This project uses pnpm. | State permitted edits in the Worker's first prompt, as [Stage 5C.1](../reports/stage-5c-1.md) demonstrated. |

The [Director](../architectur.md#who-makes-each-decision) has no production board identity. A reflection cycle can use development trials and evidence explicitly shared for that purpose. Learning across projects requires explicit permission and removal of project-specific details before a lesson leaves its original scope. Keep the source evidence under its original access controls.

### Choosing memory banks

If we evaluate Hindsight, start with a small set of logical scopes. The service selects eligible banks before searching. These names illustrate organization, and each still needs an access policy.

| Example scope | Contents |
| --- | --- |
| `personal:<user>` | Private preferences and conversation context for the listener |
| `project:sofia` | Studio architecture, conventions and reviewed decisions |
| `experiments:sofia` | Test conditions, results and references to evidence |
| `domain:h3`, `domain:resolve`, `domain:krea`, `domain:weather` | Reviewed techniques cleared for the requesting project |
| `orchestration` | Reviewed planning, delegation and recovery lessons |

A Sofia experiment stays within Sofia until someone authorized to share it approves a generalized lesson. A domain label alone never makes its source prompt, identity references or media available to another project.

## How a new Worker uses memory

Consider three agents asking about “Sofia weather production.” The listener might retrieve the user's production goal and preferences. The Orchestrator might retrieve past plans, dependencies and recovery strategies. A Worker assigned to H3 might receive approved generation settings, identity reference requirements and findings about facial consistency. The Orchestrator still checks Coordinator for available Workers and active jobs.

Memory reaches the team at three points.

1. **At startup**, provide essential constraints, applicable procedures and a few relevant lessons within a token budget. Include the source, revision and uncertainty of each lesson.
2. **During execution**, let the Worker call `recall` for a specific problem. An empty result is acceptable. The Worker can proceed within scope or report a blocker.
3. **After review**, consolidate the outcome and compare it with prior experiments. A later Worker can benefit without contacting the original team.

For example, the Orchestrator might request this context after assigning a tracking task. The service checks it against the actual assignment before returning anything. The 4,000-token limit is an illustrative ceiling.

```json
{
  "task": "Improve TV screen tracking",
  "project": "sofia",
  "role": "worker",
  "domains": ["resolve", "tracking"],
  "memoryBudget": 4000
}
```

Suppose a Codex Worker investigates a tracking failure and records the conditions under which a fix worked. Three weeks later, a fresh Worker using another model such as DeepSeek or MiniMax could retrieve the reviewed finding, check whether the new shot has the same conditions and test the fix. Record whether it transferred successfully. The two Workers need never meet or share a transcript.

## Proposed Memory MCP tools

| Tool | Purpose | Who can use it |
| --- | --- | --- |
| `get_context` | Prepare a bounded startup package for an assignment | Assigned agent or its reviewer |
| `recall` | Find relevant knowledge with sources and confidence | Any agent within its scope |
| `get_procedure` | Fetch an approved procedure at a specific revision | Agents authorized for that procedure |
| `record_observation` | Attach conditions, findings and evidence to an attempt | Worker on its own active attempt or its reviewer |
| `propose_lesson` | Suggest a reusable conclusion for review | Contributors within scope |
| `reflect` | Compare authorized evidence and flag patterns or contradictions | Reviewers and the Director within their respective scopes |
| `review_lesson` | Validate, revise, demote or retire a lesson with a reason | Designated knowledge reviewer within scope |

These are proposed operations. Workers can contribute observations without publishing their own conclusions as trusted guidance. Recording an observation leaves task completion and acceptance with [Coordinator's existing review process](../architectur.md#ownership-and-review).

## Memory promotion and demotion

An observation describes one result. A candidate lesson proposes when that result might generalize. A validated lesson has supporting evidence and a review decision. Turning it into a procedure requires a separate change to the versioned instructions.

```mermaid
flowchart TD
    A[Observation and evidence] --> B[Candidate lesson]
    B --> C{Reviewer finds sufficient support?}
    C -->|No| D[Keep as observation]
    D -->|New evidence| B
    C -->|Yes| E[Validated knowledge]
    E --> F{Reusable procedure?}
    F -->|No| G[Available for scoped recall]
    F -->|Yes| H[Propose a skill or instruction change]
    H --> I[Test in isolation and review]
    I -->|Approved| J[Version procedure in Git]
    I -->|Revise| H
    G & J --> K[Measure future outcomes]
    K -->|Conflicting results or changed conditions| L[Reassess scope and confidence]
    L -->|Demote| B
    L -->|Retire| M[Preserve history and remove from routine recall]
    L -->|Reaffirm| E
```

For example, one H3 run might show better facial consistency. Keep its settings, model version, comparison method and output references together. Repeat the comparison across different shots and retain failures. A reviewer could validate the finding only for the conditions that held up. A later model update could trigger reassessment. If the team retires the lesson, flag any dependent Git procedure for separate review.

### What earlier trials could teach a new team

| Observed problem | Reusable guidance |
| --- | --- |
| [A read-only preflight blocked later edits](../reports/stage-5c.md#what-required-intervention) | State permitted edits and checks in the initial Worker prompt. |
| [Cloud dependency caches were incomplete](../reports/stage-5c.md#checks-and-limits) | [Prepare and verify reproducible dependencies](../reports/stage-5c-1.md#prepared-environment) before assignment. |
| [Workers changed overlapping files](../reports/stage-5e.md#results) | Inspect both submissions and verify the combined result in isolation. |
| [Desktop retained the prior build](../reports/stage-5e.md#installation-and-live-board-verification) | Verify the loaded build in the target chat after installation. |

## Storage and retrieval

Start with SQLite and structured MCP queries. Store observations against attempts, link lessons to their evidence and keep a history of revisions. Filter by project, task category, environment and skill version. Return a short recommendation with its confidence, review date and evidence the requesting reviewer is authorized to inspect.

Keep SQLite as the durable record of reviewed work. Put retrieval and consolidation behind a common interface so we can change memory providers without changing how teams record outcomes. Hindsight's [background consolidation](https://hindsight.vectorize.io/blog/2026/02/09/resolving-memory-conflicts) and [knowledge pages](https://hindsight.vectorize.io/1.0/developer/knowledge-pages) offer two approaches to evaluate.

| Component or pattern | Proposed use |
| --- | --- |
| SQLite | Keep the local board authoritative and establish a baseline for structured retrieval. |
| PostgreSQL | Reconsider the board database if we host Coordinator. Keep one authoritative record of tasks, experiments, jobs and outcomes. |
| Hindsight | Evaluate long-term retrieval and consolidation behind Memory MCP. |
| Git and Markdown | Review and version skills, procedures and instructions. |
| S3 or existing artifact storage | Store large images, video and logs when needed. Keep authorized references in memory. |
| Letta-inspired dreaming | Review accumulated evidence asynchronously after work finishes. |
| Mastra-inspired observational memory | Explore compact working notes for long sessions. Review findings before sharing them across sessions. |

We can test the last two ideas without operating additional frameworks. Add infrastructure only when the improvement justifies its ongoing maintenance.

Replay the same planning questions with no history, with SQLite queries and with Hindsight on a shared set of disposable examples. Compare useful lessons retrieved, misleading suggestions, maintenance time and cost. Consider semantic search and a vector database if structured queries routinely miss relevant lessons described in different terms.

## Beyond skills

The same approach could help answer broader planning questions.

- Which ways of dividing work lead to fewer integration conflicts?
- When do local Workers outperform cloud Workers on comparable assignments?
- Which verification strategies catch defects before integration?
- Which instructions repeatedly cause misunderstandings or rework?
- Which project-specific architecture decisions hold up across releases?

## The Director's dream cycle

A dream cycle is a review of completed work, separate from execution. The Director could run one after a batch of objectives or during an authorized overnight maintenance window. The goal is to handle routine memory maintenance and bring the user a short list of decisions.

```mermaid
flowchart TD
    A[Reviewed outcomes and shared evidence] --> B[Director reflection]
    B --> C[Find recurring patterns]
    B --> D[Group duplicate observations]
    B --> E[Investigate contradictions]
    B --> F[Flag outdated lessons]
    C --> G[Weigh supporting and conflicting evidence]
    D --> G
    E --> G
    F --> G
    G --> H[Recommend memory updates]
    G --> I[Propose a change to Coordinator]
    I --> J[Replay scenarios in isolation]
    H --> K[Report findings and decisions needed]
    J --> K
```

### What the Director would review

| Responsibility | Review question |
| --- | --- |
| Consolidation | Which observations describe the same incident, and which are independent examples? |
| Forgetting | Which lessons should leave routine retrieval while retaining their history and evidence? |
| Contradictions | Do opposite outcomes reflect different environments, changed versions or an unresolved disagreement? |
| Confidence | How much independent evidence supports the lesson, and what would change the assessment? |
| Skill evaluation | Which skills helped, caused rework or added no value? |
| Self-improvement | Which recurring problem warrants a change to a role skill or workflow? |
| Memory health | Are reviewers finding useful lessons as storage, retrieval cost and maintenance time grow? |

### Example overnight report

> **Director · Overnight reflection**
>
> Reviewed 23 assignments across four objectives.
>
> - Grouped 17 observations into three proposed lessons.
> - Flagged two outdated architectural assumptions.
> - Found a recurring integration failure and tested a revised Orchestrator instruction against six previous scenarios.
> - Identified one skill that repeatedly introduced unnecessary dependencies.
>
> **One decision requested.** Should we adopt the revised Orchestrator instruction? The replay results and proposed change are ready for review.

### From recommendations to automation

Run the first cycles in recommendation mode. Leave stored lessons and role instructions unchanged. Once reviewers can verify the results, consider authorizing reversible housekeeping such as grouping duplicates or hiding superseded lessons from routine retrieval. Record each change and how to undo it. Keep behavioral changes subject to explicit review.

**Lessons inform decisions. They never grant authority.** A recommendation cannot approve an installation, change file ownership, expand permissions or rewrite [role instructions](../architectur.md#who-makes-each-decision).

For a proposed role change, replay earlier scenarios on disposable boards. Compare the current and proposed instructions against the same acceptance criteria. Measure rework, missed defects and unnecessary skill use. Record regressions as well as improvements before deciding whether to adopt the change.

This would make the improvement process used in [Stage 5D](../reports/stage-5d.md) and [Stage 5E](../reports/stage-5e.md) repeatable. We observed how teams handled isolated edits, formalized the procedure and replayed the trial to see whether the team could manage the work itself.

## Proposed Stage 8 trials

The [roadmap](../roadmap.md#open-stages) puts local OpenCode trials ahead of skill discovery and governance. Stage 7C could supply the first memory experiment. Can a fresh reviewer cite a previous assignment to reuse a helpful skill and avoid a poor fit?

The following sequence is a proposal for later development. Each trial would use disposable data and record the first point where a person had to intervene.

| Trial | Focus | Evidence to collect |
| --- | --- | --- |
| 8A | Independent Memory MCP and scoped access | The same query produces appropriate results for different roles. A forged scope and a superseded attempt both fail. An outage leaves board review available. |
| 8B | Startup context and cross-Worker retrieval | A fresh Worker retrieves a useful finding within budget, verifies it on a new task and cannot read the original private conversation. |
| 8C | Promotion and evidence-based learning | One observation stays provisional. Independent evidence supports promotion. A conflicting result triggers reassessment and a recorded decision. |
| 8D | Director dream cycles | A recommendation-only pass finds duplicates, stale guidance and contradictions without changing active lessons, skills or permissions. |
| 8E | Controlled self-improvement | Compare equivalent tasks with and without memory. Replay a proposed instruction change and report quality, rework, regressions, retrieval cost and maintenance time. |

The test of success is whether a fresh team makes better decisions with less intervention while preserving the user's control over what it can see and change.
