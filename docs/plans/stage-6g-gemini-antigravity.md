---
id: "6G"
title: Local Gemini Workers through Antigravity ACP
status: proposed
owner: director
depends_on: ["6D"]
current_phase: "6G.1"
---

# Stage 6G · Local Gemini Workers through Antigravity ACP

## Objective and scope

Let a Coordinator or Orchestrator in Codex Desktop assign work to a Gemini Worker running through Google's official Antigravity CLI on the same Mac. The reviewer should be able to monitor progress, handle a blocker, request a retry and verify a submitted patch through the existing board.

Use a single operator's Antigravity subscription. Keep SQLite, worktrees, review and integration local. Prompts, tool descriptions, tool results and assigned file contents may reach Google. Begin with synthetic text on disposable boards. No cloud gateway or [Stage 6F](stage-6f-on-demand-cloud-workers.md) setup is required.

**Boundary with 6H.** Make the smallest changes needed for Antigravity and the existing OpenCode path to coexist. Record which assumptions differ between them. Reserve general support for other compatible ACP harnesses, adapter registration and reusable compatibility tests for 6H.

## Acceptance criteria

- A local reviewer can select Gemini, launch and monitor an authorized attempt, handle a follow-up and review its evidence without the Director relaying Worker prompts. A repeated request cannot launch a second Worker.
- The selected model and any requested thinking level are verified against the actual session. Unsupported settings stop delivery. The board distinguishes unavailable observations from a confirmed setting.
- A Worker can use only its assigned tools and files. Cancellation, expiry, replacement or loss of the runner prevents stale writes. A committed receipt survives an interrupted ACP turn.
- Subscription use stays within the approved scope. No API key, paid credit fallback, credential export or silent provider switch is allowed. If the billing path cannot be verified, keep live execution disabled.
- A reviewer verifies a mixed team's combined result from the installed candidate on disposable data. Existing Codex and OpenCode workflows, grants and MiniMax accounting still pass. Installing the candidate leaves Gemini disabled by default.

## Research and proposed design

### What the research established

**20 December 2026.** Google [announced the consumer transition](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/) from Gemini CLI to Antigravity. The [Antigravity terms](https://antigravity.google/terms/) and [FAQ](https://antigravity.google/docs/faq/) describe using the unmodified agent through supported interfaces, including ACP. Keep authentication inside Antigravity. Never extract a Google token for OpenCode, pool personal accounts or turn the harness into a model proxy.

The [ACP guide](https://antigravity.google/docs/ide/extensions/acp/) documents ACP v1 over stdio, `--process-per-session`, terminal sandboxing, cancellation, permission prompts and session options. The CLI can reuse its own sign-in. Antigravity settings and hooks can also affect the session. A separate process alone cannot enforce file ownership.

The [plans](https://antigravity.google/docs/plans/) and [CLI credit controls](https://antigravity.google/docs/cli/credits/) describe variable quota use and optional credit fallback. One ACP prompt can involve several internal requests. Coordinator can bound launches, turns, elapsed time and concurrency. Exact provider request counts and guaranteed parallel capacity remain unverified.

**Observed on this Mac.** The research found Antigravity Desktop 2.42.0. The shell and standard installation paths did not reveal a standalone `agy` executable. CLI version, sign-in, model availability, subscription settings and ACP behavior are unverified. No Gemini session ran.

### How Gemini fits the existing runner

| Responsibility | Proposed approach |
| --- | --- |
| Launch and monitoring | Reuse the [foreground runner](../architectur.md#installed-runner-lifecycle) and [ACP driver](../../src/acp-driver.ts). Start one Antigravity process per attempt in a clean directory. Test `agy acp --process-per-session --sandbox` against the actual binary. |
| Session settings | Discover the account's available models. Translate a reviewer's effort request to Antigravity's optional `thought_level` and verify the response. Keep execution mode separate. [OpenCode](../../src/opencode.ts) currently expects `effort`. |
| Reporting and edits | Test the [ACP session setup](https://agentclientprotocol.com/protocol/v1/session-setup) with the existing [Worker MCP server](../../src/acp-worker.ts). Evaluate a [custom agent](https://antigravity.google/docs/subagents/) for restricting built-in tools. Verify the actual capabilities before exposing project data. |
| Authority and cost | Bind the harness, model, data scope and limits to the reviewer and attempt. Keep Antigravity permission separate from [MiniMax approvals](../../src/acp-provider.ts). Preserve the MiniMax relay and its [request accounting](../findings.md#provider-request-accounting). |
| Recovery | Use the [board receipt and harness status](../findings.md#worker-completion-and-harness-shutdown) to decide whether to wait, review or replace. Keep the ACP session ID separate from the Worker UUID. Resume and fork grant no board authority. |

## Decision history

| Date | Decision or proposal | Reason and effect | Authority |
| --- | --- | --- | --- |
| 2026-12-20 | Formalize Gemini through Antigravity first. Reserve broader ACP compatibility for 6H. | Test a second real harness before choosing a general interface. | User requested the 6G plan first. |
| 2026-12-20 | Start with a supervised subscription-only pilot. | Establish authentication, tool isolation and quota behavior before managed edits. | Director recommendation pending approval. |

## Development checklist

### 6G.1 · Verify the local CLI and authentication path

- [ ] Locate the official CLI or agree on installation. Record its absolute path, version and supported ACP flags. Check the protocol handshake and behavior without authentication before sending a prompt.
- [ ] Verify the intended personal sign-in, available Gemini models and credit fallback setting without reading or storing credentials. Stop if the account, billing route or inherited configuration is ambiguous.

### 6G.2 · Complete one synthetic text assignment

- [ ] With authorization, run one bounded attempt in an empty directory on a disposable board. Supply only `update_progress`, `report_blocker`, `complete_task` and `fail_task`. Confirm a real native tool call reaches the intended attempt.
- [ ] Exercise a blocker and follow-up. Require one terminal receipt, an independent review and clean shutdown. Record any manual intervention.

### 6G.3 · Prove permission and subscription boundaries

- [ ] Use harmless fixtures to check inherited hooks, skills, plugins, unrelated MCP servers, shell, browser, subagents and out-of-scope file access. Deny unexpected requests and check actions that may run without prompting.
- [ ] Exercise missing authorization, expiry, quota exhaustion and disabled credit fallback with simulations first. Confirm there is no paid fallback or automatic retry. Distinguish observed usage from enforced limits. Keep managed edits blocked if isolation is unresolved.

### 6G.4 · Integrate Antigravity alongside OpenCode

- [ ] Add explicit harness selection to launch, status and follow-up. Bind the choice to the run. Reject mismatched approvals, unsupported settings and duplicate delivery. Preserve existing jobs and reviewer permissions.
- [ ] Verify both paths independently. Gemini must work without MiniMax credentials. OpenCode must still work when `agy` is missing. Record reusable differences for 6H.

### 6G.5 · Verify managed worktrees and patch submission

- [ ] Add scoped `read_file` and `submit_changes` for approved paths. Verify base, content hashes, sealed submission and independent integration in a disposable repository.
- [ ] Reject cross-attempt reads, out-of-scope writes and stale submissions. Exercise two isolated assignments and check that neither can alter the other's work or the source checkout.

### 6G.6 · Verify reasoning, cancellation and recovery

- [ ] Compare requested and reported settings. Test an unsupported option and a reviewer-directed retry at a higher supported level. Preserve the first attempt and its evidence.
- [ ] Interrupt before and after a report, restart the runner and replay an uncertain request. Verify stale writes fail, no turn is silently resent and the reviewer can recover without duplicate acceptance.

### 6G.7 · Run a mixed local team

- [ ] With separate chat and provider authorization, have a local reviewer coordinate Codex, OpenCode with MiniMax and Antigravity with Gemini on one synthetic objective. Record actual concurrency, costs where observable and any Director intervention.
- [ ] Require separate ownership, independent review, a verified combined result and cleanup. Distinguish a queued job from one actually running.

### 6G.8 · Package and rehearse the release

- [ ] Run `pnpm check` and exercise the packaged runner outside the checkout in a temporary installation. Verify both adapters, disabled defaults, failure handling, recovery and compatibility with existing boards.
- [ ] Verify a fresh Desktop connection and a real Gemini assignment against the isolated installation. Update setup, role guidance, architecture, findings and handoff. Record deployment status separately. Live activation needs its own decision.

## Evidence

Research only. No implementation or acceptance trial has started. Record each phase's build, CLI version, participants, observations, failures, interventions and cleanup here. Link the dated result beside each completed check. Keep credentials, private transcripts and raw reasoning out of the record.
