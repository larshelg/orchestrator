---
id: "6F"
title: On-demand cloud Workers
status: proposed
owner: director
depends_on: ["6E"]
current_phase: "6F.1"
---

# Stage 6F · On-demand cloud Workers

**Proposal only.** Cloud stays off. No implementation, provisioning, credential use, chat creation or live board access is approved by this plan.

## Objective and scope

Let the local Coordinator bring the gateway up for an authorized cloud assignment and stop it when the last assignment finishes. After one-time setup, routine jobs should need neither a Director operating the tunnel nor a manual app refresh on every run.

Keep the Coordinator, SQLite, reviewer decisions and integration on the Mac. Only the assigned Worker runs in the cloud. Local tasks must keep working with cloud disabled or unavailable. Hosting the Coordinator, sharing the connection and enabling a permanent background service are outside this proposal.

## Findings and proposed design

The [6E installed check](../reports/stage-6e-cloud-workers.md#installed-release-and-cloud-check) verified build `52b455f31b1b` on a disposable board. The Director operated the gateway, borrowed Studio’s key by file reference and temporarily refreshed a marker app. The [installed gateway](../architectur.md#installed-cloud-gateway) already checks the session, proof and approved attempt. Its [operator commands](../../README.md#operate-one-reviewer-gateway) are the starting point and manual recovery path.

**One-time setup.** Give Coordinator its own Secure MCP Tunnel, runtime key and permanent, unshared custom MCP app. Store only a reference to the protected key outside the repository. Keep Studio and the probe independent. Retain the app registration between runs with its seven Worker tools. Refresh after a contract or mode change and [verify discovery in a fresh Worker](../findings.md#cloud-tool-discovery-after-an-upgrade).

**Routine assignment.** Prefer on-demand startup over an always-running tunnel. A local reviewer requests cloud work under an explicit operator policy. Check the selected release, board, reviewer, client health and catalog before granting work. Keep startup, approval and shutdown controls local. Match the public challenge to the intended thread and attempt before approval. Starting the gateway grants no Worker access by itself.

**Shutdown and recovery.** Revoke each finished or cancelled attempt. Keep the gateway available to other active assignments in the same scope. Stop only the client this run owns after the last assignment. If connectivity or a receipt is uncertain, inspect the attempt and reconcile side effects before retrying. A restart requires fresh approval. An operator must be able to stop access immediately.

## Decisions before implementation

- Which board, reviewers and data may use the private connection? Private mode provides no account identity. Revisit OAuth before sharing or hosting.
- Who may start the gateway, and which steps still require the operator? Preserve local control of grants and direct authorization for chat creation and messaging.
- Where should the dedicated key live, how will it rotate, and how should the gateway handle idle time, sleep and simultaneous requests from different reviewers?

## Acceptance criteria

Demonstrate two consecutive authorized runs with the same registered app and unchanged catalog. The Coordinator should manage startup and shutdown without Director intervention. Verify one accepted result per assignment, explicit denial after revocation, no remaining tunnel process after the last job, and uninterrupted local operation. Record any human steps. A failed call alone cannot establish why access was denied.

## Decision history

| Date | Decision or proposal | Reason and effect | Authority |
| --- | --- | --- | --- |
| 2026-12-20 | Propose 6F after the 6E installation. | Separate routine operation from the temporary verification setup. Leave cloud off and Stage 7 independent. | User requested a proposal only. |

## Development checklist

### 6F.1 · Define the operating policy

- [ ] Agree on reviewer authority, data boundaries, credential storage, shutdown rules and recovery. Document the local controls and the steps that require a person.

### 6F.2 · Manage the gateway locally

- [ ] On disposable fixtures with a simulated tunnel, check startup, status, concurrent assignments, cancellation, last-job shutdown and emergency stop.
- [ ] Exercise missing credentials, stale builds, conflicting scopes, client loss and restart. Verify no stale grant, duplicate receipt or interruption to local work.

### 6F.3 · Establish a dedicated private connection

- [ ] With separate authorization, provision the tunnel, key and private app. Verify the seven tools and current schema from a fresh Worker on disposable data. Check rotation and revocation without using Studio or the probe.

### 6F.4 · Verify routine operation and recovery

- [ ] Run the two-job acceptance check against the installed release on disposable data. Include overlapping work, a lost response and a changed catalog that requires refresh.
- [ ] Record independent reviewer decisions, operator interventions, cleanup and rollback. Decide separately whether to enable an agreed production scope.

## Evidence

No 6F work has started. [Stage 6E](../reports/stage-6e-cloud-workers.md) supplies the baseline only.
