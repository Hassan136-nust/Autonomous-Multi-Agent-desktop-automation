# HUNTR: portfolio and live release plan

## Product promise

HUNTR is a human-governed AI workstation for coding, executive work, and desktop automation. A user states a goal, sees a plan, watches evidence-backed agent work, reviews predicted consequences, approves consequential actions, and receives a verifiable result. The same governance path must apply to every mode.

## Release bar

The first public release should demonstrate three complete tasks: (1) make and test a small code change in a disposable project, (2) triage an email and stage a reply without sending until approval, and (3) organize files in an allowed workspace with a preview and rollback. Each task must show its plan, risk verdict, approval decision, execution record, and final verification in both the activity feed and replay view.

The public demo must use isolated sample data and workspace roots. Real email sending, arbitrary shell commands, and unrestricted desktop control must stay unavailable until the controls below are verified.

## Gaps found in the current code

1. **One policy gateway is not yet enforced.** The step orchestrator calls `PolicyGateway`, but the separate `/workflows/{id}/run-react` path invokes a tool graph directly. Agent tools perform shell, browser, and file actions with their own local checks. Every executable tool needs a shared authorization decision bound to the workflow, actor, target, and action ID.
2. **Authentication and tenancy need end-to-end enforcement.** Several workflow and shadow endpoints do not require the authenticated user. The Node control plane accepts queue requests and proxies API traffic without a visible session gate. Add authorization checks at every API and queue boundary, including project ownership.
3. **Approval must bind to the exact action.** Store a normalized action proposal and its digest. An approval should be single use, scoped to the target and payload, and checked immediately before execution. A modified proposal must be scored again.
4. **Persistence must fail visibly.** Backend startup and workflow persistence currently catch broad exceptions. A live service should expose degraded readiness and refuse consequential work when its database, queue, or audit store is unavailable.
5. **Shadow promotion needs transactional semantics.** Promotion currently copies staged files one at a time. Implement a validated manifest, preflight checks, backups, atomic replacement, and rollback across the whole change set.
6. **Claims require measured evidence.** The READMEs and proposal include test counts, latency, F1, frame rate, and audit completeness targets. Publish reproducible benchmark results rather than treating targets as achieved metrics.

## Build sequence

### Milestone 1 — trustworthy vertical slice

- Define one typed `ActionProposal` and `PolicyDecision` contract for API, agents, workers, and desktop companion.
- Put every execution capability behind a shared gateway. Add denial and approval tests for direct tool calls and queued jobs.
- Require authenticated, project-scoped access to workflows, approvals, shadow files, events, and queue operations.
- Complete the code-change demo from goal to diff, tests, approval, promotion, audit receipt, and final report.

### Milestone 2 — three useful modes

- Add a real but safe email triage flow with draft staging, explicit send approval, and delivery receipts.
- Add a file-organization flow with canonical paths, preview, batch promotion, and rollback.
- Use the same action and approval model for coding, email, and desktop operations.

### Milestone 3 — live experience

- Make activity feed and 3D universe projections of persisted events; replay must reproduce the same states.
- Add accessible 2D controls, clear failure states, onboarding, sample projects, and a rehearsable demo.
- Deploy the web and server services with managed database and Redis, explicit secrets, migrations, health checks, and observability. Keep desktop execution outbound-only.

### Milestone 4 — resume evidence

- Evaluate task completion across all three scenarios, unsafe-action recall and precision, approval latency, audit completeness, replay consistency, recovery after restart, and 3D performance.
- Add CI results, architecture diagrams, threat model, short demo video, deployment guide, and honest limitations to the repository.

## Definition of done

A milestone is complete only when its three demos work against the deployed system, negative security tests pass, actions are traceable from proposal to receipt, and the documented metrics come from a repeatable test run. Visual polish alone does not satisfy this bar.
