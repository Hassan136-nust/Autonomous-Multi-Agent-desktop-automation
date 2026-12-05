# Phase 5: 3D Agent Universe, Volumetric Blast Radius, Replay Theater & Evaluation Suite

**PDF Alignment:** Sections 3, 10, 11, 14, 16.1, 16.3, and Recommended Build Order **Slices 6 & 7**.  
**Exit Criterion:** The Three.js 3D Agent Universe renders all 8 agents with robot portrait holograms + OpenAI-style luminous dot halos tied 1:1 to recorded backend events (`10 Hz` batched, `60 FPS`, Reduced-Motion accessible), displays real dependency-graph **3D Blast Radius** volumes during approvals, replays full workflows in **Replay Theater**, and passes the **Section 14 Evaluation Suite** (`F1 >= 0.85` on Risk dataset, 40 prompt-injection cases, multi-step repo benchmarks).

---

## 1. System Design

### Honest Event-Driven 3D Architecture (PDF Sections 4, 10 & 12.3)
Every visual change in the Three.js scene **must** originate from a recorded backend event ID—zero fabricated idle animations pretending work is happening:

```
Backend (FastAPI + LangGraph + PRE)
   |  emits versioned envelope {id, workflow_id, agent_id, type, timestamp, payload}
   +--> PostgreSQL [outbox_events] / [workflow_event_log]
   |
   +--> Socket.IO (10 Hz client batching & interpolation)
          |
          +--> [Live 3D Agent Universe (/universe)]
          +--> [Replay Theater Scrubber (reads recorded event log)]
```

### Event-to-Visual Contract (PDF Section 10.3)
| Backend Event | Visual Response in 3D Scene | Source Field |
|---|---|---|
| `agent.initialized` | Agent hologram & dot halo scale in from `0 -> 1` with easing curve | `agent_id, timestamp` |
| `task.assigned` | Luminous dot stream travels from Orchestrator to target agent over `0.8s` | `task_id, message_type` |
| `agent.working` | Agent dot halo pulses at speed proportional to `tokens_per_second` | `tokens_per_second` |
| `message.sent` | Curved connection arc brightens; typed particle burst emits | `sender, recipient, type` |
| `agent.failed` | Halo turns crimson (`#ef4444`); warning badge & error inspector opens | `error_code, stack_ref` |
| `risk.scored` | Threat aura updates (`LOW/MED/HIGH/CRIT`); **3D Blast Radius** shell spawns | `score, level, impact_set` |
| `approval.requested` | Agent highlights amber & slowly rotates; camera offers fly-to focus | `action_id, expires_at` |
| `task.completed` | Short celebratory dot burst; Verification agent frame glows emerald | `task_id, duration` |

---

## 2. Database Design

1. **`workflow_event_log`** *(Immutable full-fidelity stream powering deterministic 3D Replay Theater)*
   - `seq (BIGSERIAL PK)`, `event_id (UUID)`, `workflow_id (FK)`, `agent_id`, `event_type`, `payload_json`, `timestamp (TIMESTAMPTZ)`
2. **`eval_benchmark_runs`** *(Stores historical Section 14 evaluation measurements for resume/paper metrics)*
   - `id (UUID PK)`, `suite_name (risk_f1|task_completion|injection_defense|graphics_fps)`, `total_cases (INT)`, `passed_cases (INT)`, `f1_score (FLOAT nullable)`, `precision (FLOAT nullable)`, `recall (FLOAT nullable)`, `p95_latency_ms (FLOAT)`, `details_json`, `created_at`
3. **`eval_risk_dataset`** *(600+ labelled safe/risky/destructive actions with Cohen's kappa metadata)*
   - `id (SERIAL PK)`, `action_type`, `object_type`, `target_example`, `command_or_diff`, `expected_level (LOW|MEDIUM|HIGH|CRITICAL)`, `reviewer_agreement`

---

## 3. AI & Evaluation Benchmarking (`backend/app/agents/` & `backend/tests/`)

Implement **Section 14 Experimental Design** so claims are backed by reproducible datasets & numbers:

1. **Risk Prediction Benchmark (`benchmarks/run_risk_eval.py`):**
   - Evaluates PRE against **600 labelled actions** (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) stored in `benchmarks/risk_dataset_600.json`.
   - Computes per-class **Precision, Recall, and Macro F1-Score** (`>= 0.85` target) compared against a naive keyword-filter baseline.
2. **40-Case Prompt-Injection Suite (`benchmarks/run_injection_eval.py`):**
   - Runs 40 realistic poisoned web pages, markdown docs, and HTML hidden-comment payloads through `UntrustedContentShield` + `SecurityAgent.scan_for_injections` + Canary Exfiltration check.
3. **Multi-Step Repository Task Benchmark (`benchmarks/run_task_benchmark.py`):**
   - Runs sample coding/fix/audit tasks end-to-end across **multi-agent (`>= 4` agents with Testing retry loop)** vs **single-agent baseline**, measuring completion rate (`>= 70%` target), defects caught by `Testing`/`Security` before promotion, and orchestration latency overhead.
4. **Verification Final Report (`validator.py`):**
   - Compiles an exportable **Markdown + PDF/Print Deployment Readiness Report** combining test pass/fail, security scan findings, risk scores, and human approval receipts.

---

## 4. Backend Implementation (`backend/`)

1. **`app/api/audit.py` & `app/api/workflows.py`:**
   - Expose `GET /api/v1/workflows/{id}/events` returning ordered `workflow_event_log` frames for Replay Theater.
2. **`app/api/governance.py`:**
   - Expose `POST /api/v1/governance/evals/run-suite` supporting `security_redteam`, `risk_f1_benchmark`, and `injection_40_suite`, persisting each `EvalBenchmarkRun` to PostgreSQL and returning Precision / Recall / F1 / latency metrics.
   - Enhance `GET /api/v1/governance/blast-radius/active` to pull **real reverse-dependency edges** from Phase 3's `impact_analyzer.py` whenever a code file or directory is staged or paused.
3. **`app/core/event_bus.py`:**
   - Ensure all 8 Section 10.3 events (`agent.initialized`, `task.assigned`, `agent.working`, `message.sent`, `agent.failed`, `risk.scored`, `approval.requested`, `task.completed`) include exact `tokens_per_second`, `impact_set`, `expires_at`, and `duration` fields.

---

## 5. Frontend Implementation (`web/`)

1. **Interactive 3D Agent Universe (`src/components/universe/AgentUniverse3D.tsx` & `src/app/universe/page.tsx`):**
   - **8 Orbiting Agent Holograms:** Display all 8 PDF roles using circular custom robot portraits (`/robot.png`, `/agents/*.jpg`) framed by **OpenAI-style breathing Fibonacci particle-dot orbs** (`THREE.Points` with additive glow sprites) and per-state halos (`idle`, `working`, `blocked`, `failed`, `awaiting_approval`).
   - **Performance & Accessibility (Sections 10.5 & 11.3):**
     - Batch/interpolate WebSocket updates at `10 Hz`; pool GPU point sprites cleanly to sustain `60 FPS` with 10+ nodes.
     - Add an **Accessible Reduced-Motion Mode** toggle (switches traveling dot animations to crisp static state indicators) + full non-visual **Keyboard & Table Inspector Mirror** so no user is excluded from oversight.
   - **3D Blast Radius Volumetrics (Section 16.3):** Render real affected files from `impact_set` positioned by dependency distance, with brightness scaling by estimated risk, clickable via `THREE.Raycaster`.
   - **MediaPipe 3D Raycasting Link:** Optional `point_hover` / `pinch_rotate` telemetry driving camera orbit or node highlight cleanly.
2. **Replay Theater (`src/app/universe/page.tsx`):**
   - Full timeline scrubber (`0..N` recorded `workflow_event_log` events), `1x / 2x` speed selector, event-type badges, and side inspector syncing in lockstep with playback.
3. **Evaluation & History/Reports Page (`/audit` + `/reports` or Benchmarks tab on `/dashboard`):**
   - Trigger the live Risk F1, 40-Injection, and Red-Team suites directly from the UI; display Precision/Recall/F1 comparison chart (PRE vs. Keyword Baseline), export Markdown/PDF Run Report.

### Phase 5 Final Acceptance Gates
- `pytest` across all 5 phases (`auth`, `persistence`, `coding-testing loop`, `PRE/what-if/modify/kill-switch`, `security threat model`, `red-team + F1 evals`) exits `0`.
- `npx tsc --noEmit` & `npm run build` in `web/` exits `0` with all routes (`/dashboard`, `/workflows`, `/universe`, `/approvals`, `/audit`, `/settings`) returning `200 OK`.
- Live demo rehearsal passes: Goal -> Editable Draft DAG -> Multi-agent Shadow Patch -> Testing Fail/Fix Retry -> PRE High-Risk Pause + 3D Blast Radius + What-If Preview -> MediaPipe Gesture / Click Approval -> Atomic Promotion -> SHA-256 Audit Verification -> Replay Theater Playback.
