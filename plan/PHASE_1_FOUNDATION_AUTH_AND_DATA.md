# Phase 1: Foundation, Multi-Tenant Auth, Project Registry & Audit Persistence

**PDF Alignment:** Sections 4, 12.2, 12.3, 21.8, 21.12, and Recommended Build Order **Slice 1**.  
**Exit Criterion:** Operator registers/signs in with HttpOnly JWT, creates/selects a scoped **Project** (repository root + policy profile), runs a persistent workflow whose state survives server restarts, and inspects a cryptographically verified SHA-256 Audit Chain + real-time Socket.IO event envelope.

---

## 1. System Design

### Architectural Role
Establish the control-plane foundation separating **Identity & Tenancy**, **Project Workspace Scoping**, **Workflow State Persistence**, **Transactional Outbox Event Delivery**, and **Tamper-Evident Audit Logging**.

```
[Next.js Web Client] -- HTTPS (HttpOnly Cookies) --> [FastAPI Control Plane]
       ^                                                    |
       | Socket.IO (workflow:{id} room)                     +--> [Auth & Tenant Guard]
       |                                                    +--> [Project & Policy Registry]
[Outbox Relay Worker] <-- polls OutboxEvent table -- [PostgreSQL 16 + pgvector]
                                                            +--> [SHA-256 Audit Chain]
```

### Shared Event Envelope Contract (PDF Section 12.3)
Every Socket.IO and Audit event conforms to one strict schema so Backend, AI, and 3D Universe never drift:
- `id` (UUID)
- `workflow_id` (UUID)
- `agent_id` (string: `orchestrator | planner | research | coding | testing | security | execution | verification`)
- `type` (versioned string: `agent.initialized`, `task.assigned`, `agent.working`, `message.sent`, `agent.failed`, `risk.scored`, `approval.requested`, `task.completed`)
- `schema_version` (`"1.0"`)
- `timestamp` (ISO-8601 UTC)
- `payload` (structured JSON)

---

## 2. Database Design (PostgreSQL 16 + `pgvector`)

Ensure `backend/app/database/models.py` includes multi-tenant keys (`tenant_id`) from day one (PDF Section 21.12):

1. **`tenants`**
   - `id (UUID PK)`, `name`, `plan_tier (free|pro|team|enterprise)`, `created_at`
2. **`users`**
   - `id (UUID PK)`, `tenant_id (FK)`, `email (unique)`, `password_hash (PBKDF2-SHA256)`, `role (operator|admin|auditor)`, `created_at`
3. **`projects`** *(New — Missing from current codebase)*
   - `id (UUID PK)`, `tenant_id (FK)`, `name`, `root_path` (sandboxed host/repo directory), `repo_url`, `policy_id (FK)`, `allowed_commands_json`, `created_at`
4. **`workflows`**
   - `id (UUID PK)`, `tenant_id (FK)`, `project_id (FK)`, `user_id (FK)`, `mode`, `goal`, `status (CREATED|PLANNED|AWAITING_APPROVAL|EXECUTING|PAUSED|COMPLETED|FAILED|ROLLED_BACK)`, `budget_tokens_max`, `budget_tokens_used`, `checkpoint_json`, `created_at`, `updated_at`
5. **`tasks`**
   - `id (UUID PK)`, `workflow_id (FK)`, `step_index`, `assigned_agent`, `description`, `dependencies_json`, `risk_level`, `status`, `result_json`
6. **`outbox_events`**
   - `id (UUID PK)`, `workflow_id (FK)`, `agent_id`, `event_type`, `payload_json`, `published (bool)`, `created_at`
7. **`audit_records`** *(Persist SHA-256 chain in DB, not only in Python memory)*
   - `index (INT PK)`, `workflow_id`, `event_type`, `actor`, `payload_json`, `prev_hash (CHAR(64))`, `hash (CHAR(64))`, `created_at`
8. **`rag_documents`**
   - `doc_id (TEXT PK)`, `project_id (FK nullable)`, `title`, `category`, `content`, `metadata_json`, `embedding (vector(384))`, `created_at` (with HNSW index `idx_rag_docs_hnsw`)

---

## 3. AI / Multi-Agent Layer

- **LangGraph Persistent Checkpointer:** Replace Python-dict-only workflow state (`chief_of_staff.active_workflows`) with PostgreSQL-backed state persistence (`WorkflowPersistenceService` + LangGraph checkpoint serialization after every node).
- **Project-Scoped Context Loading:** On workflow initialization, load the selected `project_id`'s `root_path`, YAML policy profile, and `pgvector` memories into initial workflow state (`ChiefOfStaffState`) so every agent starts grounded in that project.
- **Trace ID Propagation:** Thread `workflow_id` and `trace_id` through every LangGraph node invocation, tool call, and LLM request.

---

## 4. Backend Implementation (`backend/`)

### Modules to Build / Refactor
1. **`app/api/auth.py`** — Verify PBKDF2-SHA256 login/register, short-lived HttpOnly JWT access cookie + refresh rotation, `/api/v1/auth/me` returning `tenant_id` and `role`.
2. **`app/api/projects.py`** *(New router)* — `POST /api/v1/projects`, `GET /api/v1/projects`, `PATCH /api/v1/projects/{id}/policy` to bind a workflow target directory (sandboxed/validated) and YAML policy ruleset.
3. **`app/services/workflow_service.py`** — Persist and hydrate full `WorkflowState` (`plan_dag`, `current_step`, `pending_approval`, `token_usage`) from PostgreSQL so server restarts do **not** wipe paused workflows.
4. **`app/core/audit_ledger.py` & `app/api/audit.py`** — Flush each hash-chained entry to `audit_records` in PostgreSQL alongside in-memory cache; expose `GET /api/v1/audit/ledger?workflow_id=...` and `GET /api/v1/audit/verify`.
5. **`app/workers/outbox_relay.py`** — Poll `outbox_events` and emit versioned envelopes onto Socket.IO rooms (`workflow:{id}` and `global:3d_universe`).

### Phase 1 Verification Tests
- `tests/test_auth_cookies.py`: Register/login/cookie isolation across two tenants.
- `tests/test_persistence_restart.py`: Create workflow -> pause -> re-instantiate service from DB -> assert state & pending approval intact.
- `tests/test_audit_hash.py`: Verify `GENESIS` -> `Head` SHA-256 chain verification detects 1-byte payload tampering.

---

## 5. Frontend Implementation (`web/`)

1. **Auth & Session Guard (`src/app/login`, `src/app/signup`, `src/lib/api.ts`)**: Keep clean split-pane login/signup UI; add automatic session check on dashboard routes and workspace header badge showing signed-in user & active **Project**.
2. **Project Selector & Workspace Switcher (`src/components/layout/ProjectSelector.tsx`)**: Allow operator to create or switch active Project (`name`, `root_path`, `policy_id`) before creating workflows.
3. **Command Center (`/dashboard`)**: Display live KPIs (`System Health`, `Persisted Workflows`, `Audit Ledger Integrity`, `Socket.IO Latency`), active Project, and real-time event feed.
4. **Audit Ledger Viewer (`/audit`)**: Filterable by `workflow_id` and `actor`, showing `HASH`, `PREV_HASH`, payload, and one-click `Verify SHA-256 Integrity`.

**Frontend Gate:** `npx tsc --noEmit` exits `0`; all 4 core routes return `200 OK`.
