# Project Rebuild Master Plan (Aligned with Full_Project_Proposal_Original_v1.0.pdf)

This folder (`plan/`) breaks down the full rebuild of **HUNTR** (Human-Governed Autonomous Multi-Agent Desktop Automation Platform) into **5 sequential engineering phases**.

Every phase file includes **all five technical layers** required to rebuild and ship cleanly:
1. **System Design** (Architecture, state machines, contracts, security boundaries)
2. **Database** (PostgreSQL 16 + `pgvector` schemas, checkpoints, outbox, audit chain)
3. **AI / Multi-Agent Layer** (LangGraph graphs, 8 specialist agents, typed envelopes, PRE, tools)
4. **Backend** (FastAPI routers, services, Socket.IO real-time dispatcher, sandboxing, pytest suites)
5. **Frontend** (Next.js App Router pages, UI modules, Three.js 3D Agent Universe, MediaPipe Wasm)

---

## Phase Roadmap & PDF Mapping

| Phase | Document | PDF Sections Covered | Primary Deliverable |
|---|---|---|---|
| **Phase 1** | [PHASE_1_FOUNDATION_AUTH_AND_DATA.md](./PHASE_1_FOUNDATION_AUTH_AND_DATA.md) | Sections 4, 12.2, 21.8, 21.12, Slice 1 | Multi-tenant Auth, Project Root Registry, Persistent Checkpoints, Outbox + SHA-256 Audit Ledger, Core Shell |
| **Phase 2** | [PHASE_2_MULTI_AGENT_COLLABORATION_AND_SHADOW.md](./PHASE_2_MULTI_AGENT_COLLABORATION_AND_SHADOW.md) | Sections 5, 6, 9.1, 21.4, Slices 2–3 | 8-Agent LangGraph Graph (`Coding ↔ Testing` retry loop), 8 Typed Envelopes, Conflict Resolution (`PROPOSAL`), Real CoW Shadow Workspace |
| **Phase 3** | [PHASE_3_PREDICTIVE_RISK_AND_HITL_GOVERNANCE.md](./PHASE_3_PREDICTIVE_RISK_AND_HITL_GOVERNANCE.md) | Sections 7, 8, 16.2, 21.5, Slice 4 | 5-Stage PRE + Import-Graph Impact + ML Blend, 5-Question What-If Preview, Approval Center (`Approve/Reject/Modify/Request Info`), Earned Autonomy, 3-Tier Kill Switch, MediaPipe Dwell Gate |
| **Phase 4** | [PHASE_4_EXECUTION_SANDBOX_AND_BROWSER_COMPANION.md](./PHASE_4_EXECUTION_SANDBOX_AND_BROWSER_COMPANION.md) | Sections 9, 13, 21.6, 21.9, Slice 5 | Filesystem Canonicalizer (blocks `.env`/symlinks), AST Terminal Runner, Playwright Untrusted-Content Profile, Rootless Docker Sandbox, Companion Device Pairing, Cost Governor |
| **Phase 5** | [PHASE_5_3D_AGENT_UNIVERSE_REPLAY_AND_EVALS.md](./PHASE_5_3D_AGENT_UNIVERSE_REPLAY_AND_EVALS.md) | Sections 10, 11, 14, 16, Slices 6–7 | Three.js 3D Agent Universe (Robot Avatars + OpenAI Dot Halos), Live Event-to-Visual Mapping, Real-Repo 3D Blast Radius, Replay Theater Scrubber, 600-Action / 40-Injection Evaluation Suite |

---

## Global Non-Negotiable Invariants (Across All 5 Phases)
1. **Single Policy Gateway (Deny-by-Default):** No agent tool may bypass PRE (`Action Classification -> Permission Check -> Impact Analysis -> Risk Scoring -> Policy Enforcement`).
2. **Reversibility by Default:** File mutations happen only inside the Copy-on-Write Shadow Workspace and promote atomically only after Testing, Security, and Human Approval pass.
3. **Typed Message Envelopes:** Agents never pass raw unvalidated text alone; every handoff uses structured envelopes (`sender`, `recipient`, `task_id`, `message_type`, `payload`, `confidence`, `evidence_ref`).
4. **Honest Visualization:** Every 2D/3D visual state change maps 1:1 to a recorded backend Socket.IO / audit event ID (`Replay Theater` guarantees deterministic replay).
5. **Measured Verification:** Every phase ends with concrete automated `pytest` + `tsc --noEmit` + integration verification gates before starting the next phase.
