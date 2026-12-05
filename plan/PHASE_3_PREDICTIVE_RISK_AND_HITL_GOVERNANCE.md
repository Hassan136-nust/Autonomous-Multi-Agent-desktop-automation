# Phase 3: Predictive Risk Engine (PRE) & Human-in-the-Loop Governance

**PDF Alignment:** Sections 7, 8, 16.2, 21.5, and Recommended Build Order **Slice 4**.  
**Exit Criterion:** Every consequential agent action passes through the 5-stage Predictive Risk Engine (`< 60 ms`), generates a **5-Question What-If Impact Preview**, supports all **7 HITL Control Operations** (including `Modify` and `Request Info`), enforces **Three-Tier Kill Switches**, updates **Earned Autonomy** trust scores, and integrates **MediaPipe Touchless Gesture Approvals** with 1.5s dwell-time safety.

---

## 1. System Design

### Single Policy Enforcement Gateway (Deny-by-Default)
All side-effecting tool calls route through one deterministic checkpoint. The LLM **never** bypasses or self-approves this gate.

```
[ProposedActionEnvelope]
   |
   v
[1. Action Classification] --> operation x object_type
   |
   v
[2. Permission & Earned Autonomy Check] --> hard deny if role/YAML forbids
   |
   v
[3. Dependency & AST Impact Analysis] --> import graph + file tree -> blast set
   |
   v
[4. 5-Factor Risk Formula (+ Optional ML Blend)]
   |     Score = 100*(0.30*Sev + 0.25*Irrev + 0.20*Scope + 0.15*Sens + 0.10*Uncert)
   v
[5. Policy Enforcement Thresholds]
   |-- 0..24   LOW      --> Auto-Allow + Audit Log
   |-- 25..49  MEDIUM   --> Run in Shadow Workspace + Require Testing/Security Pass
   |-- 50..74  HIGH     --> Pause Workflow + What-If Preview + 3D Blast Radius + HITL
   |-- 75..100 CRITICAL --> Block by Default; Scoped Master Override Required
```

### Action State Machine (PDF Section 8.1)
`PROPOSED -> CLASSIFIED -> SCORED -> (AUTO_ALLOWED | BLOCKED | AWAITING_APPROVAL) -> APPROVED -> EXECUTING -> VERIFIED -> (COMPLETED | FAILED)`
- **Modify loop:** `AWAITING_APPROVAL --(Modify params)--> PROPOSED` (re-runs AST + PRE scoring!).
- **Reject loop:** `AWAITING_APPROVAL --(Reject + reason)--> Planner` (with rejection feedback attached).

---

## 2. Database Design

1. **`proposed_actions`**
   - `id (UUID PK)`, `workflow_id (FK)`, `agent_role`, `operation_type`, `object_type`, `target_path_or_url`, `params_json`, `risk_score (FLOAT)`, `ml_score (FLOAT nullable)`, `risk_level`, `factors_json`, `what_if_preview_json`, `status`, `created_at`
2. **`approvals`**
   - `id (UUID PK)`, `action_id (FK)`, `workflow_id (FK)`, `decided_by (FK user_id)`, `decision (approved|rejected|modified|request_info)`, `reason`, `modified_params_json`, `scoped_grant_token`, `expires_at (TIMESTAMPTZ, 30 min max)`, `created_at`
3. **`agent_trust_records`** *(Bonus Section 16.2: Earned Autonomy)*
   - `id (UUID PK)`, `tenant_id (FK)`, `agent_role`, `action_class`, `success_count`, `rejection_count`, `rollback_count`, `trust_score (FLOAT 0..1)`, `granted_tier`, `expires_at`, `updated_at`
4. **`approval_fatigue_rules`** *(Section 8.4)*
   - `id (UUID PK)`, `user_id (FK)`, `workflow_id (FK)`, `action_pattern`, `remaining_uses`, `expires_at`

---

## 3. AI / Predictive Risk & Earned Autonomy Layer (`backend/app/risk_engine/`)

### 3.1 Real Code Impact Analyzer (`impact_analyzer.py` — New Module)
- Parse Python/TypeScript imports (`ast.parse` for Python + regex/tree-sitter for JS/TS) across `project.root_path` to build an adjacency graph.
- When `Coding` proposes editing `file_a.py`, compute **true reverse dependencies** (which services, routers, and tests import `file_a.py`) so `Scope` and `BlastRadiusCalculator` reflect real architecture impact instead of static placeholders.

### 3.2 Deterministic + Optional ML Blended Scoring (`evaluator.py`)
- Compute deterministic `rule_score` (`0..100`) and 5 factors (`Severity`, `Irreversibility`, `Scope`, `Sensitivity`, `Uncertainty`).
- Record labelled human decisions (`approved`, `rejected`, `rolled_back`) to optionally blend a lightweight `scikit-learn` / gradient-boosted classifier (`ml_score`), **always reporting both `rule_score` and `ml_score` separately** (PDF Section 7.5).

### 3.3 5-Question What-If Impact Preview Generator (`what_if.py`)
For every `HIGH` or `CRITICAL` action, generate a structured JSON answering all 5 PDF questions (Section 7.4):
1. `what_will_change`: Concrete summary / command / diff stats.
2. `affected_files_and_services`: Exact list from `impact_analyzer.py`.
3. `what_could_go_wrong`: Specific failure mode (e.g., auth regression, data loss, downtime).
4. `is_reversible`: Whether Shadow Workspace checkpoint / rollback covers it.
5. `failure_recovery_plan`: Exact steps if execution stops midway.

### 3.4 Earned Autonomy & Approval Fatigue Protection
- Update `agent_trust_records` after every `Verification` outcome (passes increase score; rejections/rollbacks decrease it).
- Eligible `Medium`-risk actions inside test directories can graduate to `Auto-Allow (Scoped)` until `expires_at`; `Critical` actions **never** auto-approve.

---

## 4. Backend Implementation (`backend/app/api/`)

1. **`app/api/approvals.py`**:
   - `GET /api/v1/approvals/pending` — Returns queued actions with `what_if_preview`, 5-factor breakdown, `rule_score` vs `ml_score`, and `blast_radius`.
   - `POST /api/v1/approvals/{action_id}/decide` — Supports:
     - `approve` (issues 30-min scoped token; optional `approve_similar_in_workflow` for narrow `HIGH` scope)
     - `reject` (requires `reason`, re-routes back to `Planner`)
     - `modify` (accepts `modified_params`, re-runs PRE scoring before allowing execution)
     - `request_info` (dispatches `RISK_QUERY` to agent and attaches answer to the approval card)
2. **`app/api/workflows.py` — Three-Tier Kill Switch (Bonus Section 16)**:
   - `POST /api/v1/workflows/{id}/kill-switch` with `tier`:
     - `tier_1_pause`: Finish in-flight step, pause at next checkpoint.
     - `tier_2_freeze`: Freeze all network egress & write tools immediately; read-only inspection stays open.
     - `tier_3_hard_stop`: Immediate abort + automatic rollback to last Shadow/Git checkpoint.
3. **`app/api/gestures.py`**:
   - `thumbs_up` (`>= 1.5s` dwell) -> Server-verified `approve`.
   - `open_palm_stop` (`0s` dwell) -> Triggers `tier_3_hard_stop` via Socket.IO.
   - `point_hover` / `pinch_rotate` -> Broadcasts `gesture.spatial_hover` to 3D Universe.

### Phase 3 Verification Tests
- `tests/test_pre_what_if.py`: Assert auth/payment path edits score `HIGH`/`CRITICAL`, compute real dependent files, and return all 5 What-If fields.
- `tests/test_approval_modify_loop.py`: Submit `rm` on broad dir (`CRITICAL`) -> `Modify` to narrow subdir -> assert PRE re-scores lower and permits scoped execution.
- `tests/test_kill_switch_tiers.py`: Verify Tier 1, Tier 2 (blocks network/writes), and Tier 3 (aborts + triggers rollback checkpoint).

---

## 5. Frontend Implementation (`web/`)

1. **Approval Center (`/approvals`):**
   - **Action Queue + Batching:** List pending `HIGH`/`CRITICAL` actions with Risk Score breakdown bar (`0..24`, `25..49`, `50..74`, `75..100`) and `"Approve similar in this workflow"` checkbox when eligible.
   - **5-Question What-If Impact Card + Inline Diff Viewer.**
   - **4 Action Buttons:** `Approve` | `Modify Parameters` (inline JSON/path editor that re-scores live) | `Request Info` (asks agent a question right inside the card) | `Reject` (with required reason input).
   - **Live 21-Landmark MediaPipe Webcam Panel:** Keeps 1.5s circular dwell-progress HUD for Thumbs Up + instant Open Palm emergency freeze, synced to the currently selected pending `action_id`.
2. **Three-Tier Kill Switch Bar (`workflows` & `approvals` headers):** Replace single stop button with clean `Pause`, `Freeze Writes & Net`, and `Hard Stop + Rollback`.
3. **Risk Intelligence & Earned Autonomy View (`/risk` or tab on `/dashboard`):** Score distribution histogram, per-agent Trust Score cards (`Earned Autonomy`), YAML Policy editor, and What-If Simulator.
