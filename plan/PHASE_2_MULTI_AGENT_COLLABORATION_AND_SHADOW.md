# Phase 2: 8-Agent LangGraph Orchestrator, Typed Protocol & Shadow Workspace

**PDF Alignment:** Sections 5, 6, 9.1, 21.4, and Recommended Build Order **Slices 2 & 3**.  
**Exit Criterion:** A real engineering/automation goal triggers the **8-agent LangGraph state machine**, exchanges **typed message envelopes**, runs **Testing ↔ Coding auto-retry loops** inside the **Copy-on-Write Shadow Workspace**, escalates unresolved conflicts via **`PROPOSAL` cards**, and produces an atomic reversible diff.

---

## 1. System Design

### Multi-Agent Collaboration Topology (PDF Section 21.4)
Unlike a single ReAct prompt wrapper, every node is an explicit LangGraph state transition owning designated fields in shared state:

```
User Goal
   |
   v
[1. Orchestrator] -------------------------------+
   |                                             |
   v                                             |
[2. Planner] (read-only DAG + step risk tags)    |
   |                                             |
   +--> [3. Research] (files, code search, RAG)  |
   |                                             |
   v                                             |
[4. Coding / Worker] (writes ONLY in Shadow CoW) |<--+
   |                                             |   | (Tests fail & retries < N)
   v                                             |   |
[5. Testing] (runs allow-listed test commands) --+---+
   | (Tests pass)
   v
[6. Security] (AST + Semgrep + diff review)
   |--- Conflict with Coding? --> [Conflict Resolution Protocol: 2 PROPOSALS -> Human]
   |--- Risk >= 50 (High/Crit)? -> [Phase 3 Risk Gate -> Human Approval]
   v
[7. Execution] (promotes Shadow diff / runs approved external action)
   |
   v
[8. Verification] (compares expected vs actual outcome -> Final Report)
```

---

## 2. Database Design

Extend PostgreSQL schema for agent collaboration and overlay tracking:

1. **`agent_messages`** *(Persisted typed message envelopes for replay & audit)*
   - `id (UUID PK)`, `workflow_id (FK)`, `task_id (FK)`, `sender`, `recipient`, `message_type (TASK_ASSIGN|RESULT|FINDING|ERROR_REPORT|REVIEW_REQUEST|RISK_QUERY|PROPOSAL|VERDICT)`, `payload_json`, `confidence (FLOAT)`, `evidence_ref (TEXT)`, `created_at`
2. **`shadow_checkpoints`** *(Git/overlay snapshots before promotion)*
   - `id (UUID PK)`, `workflow_id (FK)`, `overlay_path`, `diff_summary`, `files_changed_json`, `status (STAGED|TESTED_PASS|TESTED_FAIL|PROMOTED|DISCARDED)`, `created_at`
3. **`workflow_conflicts`**
   - `id (UUID PK)`, `workflow_id (FK)`, `agent_a`, `agent_b`, `proposal_a_json`, `proposal_b_json`, `resolution_status (OPEN|RESOLVED_AUTO|RESOLVED_HUMAN)`, `verdict_json`

---

## 3. AI / Multi-Agent Layer (`backend/app/agents/`)

### 3.1 The 8 Specialist Agents (Strict Least-Privilege Tooling)
1. **`orchestrator.py` (Orchestrator):** Owns workflow state, dispatches `TASK_ASSIGN`, enforces step caps (`max_iterations`) and retry budgets (`max_coding_retries = 3`), emits `VERDICT`.
2. **`planner.py` (Planner):** Read-only tools (`list_workspace_files`, `rag_memory_lookup`). Outputs ordered `PlanDAG` steps with `step_type` (`read | edit | test | shell | browser`) and explicit dependencies.
3. **`research.py` (Research):** Read-only (`read_workspace_file`, `code_symbol_search`, `web_search_tool`, `rag_memory_lookup`). Returns ranked findings with **file path / URL citations**.
4. **`worker.py` (Coding / Worker):** **Forbidden from writing to live disk.** Must use `stage_shadow_file_tool` (writes patches + rationale inside Shadow Workspace only).
5. **`tester.py` *(New `Testing` agent)*** Runs allow-listed test runners (`pytest`, `npm test`, `tsc --noEmit`) **against the Shadow Workspace overlay**, parses failures into `ERROR_REPORT` with stack trace, and triggers retry back to `Coding`!
6. **`security.py` (Security):** Read-only static analyzer over Shadow diffs & proposed shell commands; emits `REVIEW_REQUEST` / `SECURITY_ALERT` with severity & suggested fix.
7. **`executor.py` *(Execution agent)*** Executes *only* approved action records (promotes Shadow diff atomically or runs approved command/browser step).
8. **`validator.py` (Verification):** Compares original goal + acceptance checks + test pass/fail + approval records to emit a deterministic **Completion Verdict & Markdown Report**.

### 3.2 Conflict Resolution Engine (PDF Section 6.3)
- When `Coding` proposes a patch that `Security` rejects:
  1. Both agents submit structured `PROPOSAL` envelopes with evidence.
  2. Orchestrator evaluates objective criteria (test pass rate, risk score, YAML policy).
  3. If unresolved, sets workflow status to `AWAITING_CONFLICT_RESOLUTION` and surfaces both proposals side-by-side in the UI.

---

## 4. Backend Implementation (`backend/`)

1. **`app/agents/protocols.py`**: Expand `MessageType` enum to include all 8 proposal message types: `TASK_ASSIGN`, `RESULT`, `FINDING`, `ERROR_REPORT`, `REVIEW_REQUEST`, `RISK_QUERY`, `PROPOSAL`, `VERDICT` with Pydantic validation for `evidence_ref`.
2. **`app/execution/shadow_ws.py`**: Upgrade from single-file staging into true **per-workflow copy-on-write overlay (`sandbox/overlays/{workflow_id}/`)**:
   - Copy/mirror target files from `project.root_path` into the overlay on demand.
   - Generate unified Git-style diffs across multiple files (`git diff --no-index` or Python `difflib`).
   - Save a rollback snapshot before atomic `promote_to_live()`.
   - Run `Testing` commands inside the overlay directory so tests validate proposed code *before* live promotion!
3. **`app/api/workflows.py`**:
   - `POST /api/v1/workflows/{id}/plan` — Generates editable Draft Plan DAG (`PLANNED` state).
   - `PUT /api/v1/workflows/{id}/plan` — Allows operator to edit/reorder/drop steps in the Studio before clicking Execute.
   - `POST /api/v1/workflows/{id}/run` — Runs the full 8-agent LangGraph graph with live typed Socket.IO streaming (`message.sent`, `agent.working`, `agent.failed`).
   - `POST /api/v1/workflows/{id}/resolve-conflict` — Submits human `VERDICT` between competing `PROPOSAL`s.

### Phase 2 Verification Tests
- `tests/test_coding_testing_loop.py`: Inject a buggy Python file -> verify `Coding` stages fix in Shadow -> `Testing` runs `pytest`, fails on iteration 1 (`ERROR_REPORT`), retries `Coding`, passes on iteration 2 -> `Verification` confirms pass before live disk changes.
- `tests/test_conflict_resolution.py`: Trigger `Coding` vs `Security` disagreement -> assert both `PROPOSAL` envelopes stored and escalated without silent override.

---

## 5. Frontend Implementation (`web/`)

1. **Workflow Studio (`/workflows`):**
   - **Editable Draft Plan DAG Editor:** After clicking **Draft Plan Only**, let users inspect, toggle, or edit step descriptions before clicking **Execute Swarm**.
   - **Live 8-Agent Collaboration Graph:** Upgrade circular topology to display all 8 roles with **typed message badges** (`TASK_ASSIGN`, `ERROR_REPORT`, `PROPOSAL`, `VERDICT`) on the active edge trace.
   - **Retry Loop Indicator:** Visually highlight `Testing -> Coding` retry cycles (`Retry 1/3`) when tests fail.
2. **Multi-File Shadow Diff Viewer (`ShadowAndDocsPanel.tsx`):**
   - Color-coded `+added` / `-removed` unified diff lines per file, **Test Status Badge** (`Testing: PASSED in Shadow`), and **Promote All Atomically** / **Discard Overlay** buttons.
3. **Side-by-Side Conflict Card:** When two agents disagree, render `Proposal A (Coding)` vs `Proposal B (Security)` side by side with human **Choose A / Choose B** buttons.
