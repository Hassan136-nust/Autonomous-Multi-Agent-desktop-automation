# Phase 4: Hardened Execution Plane — Filesystem, AST Shell, Playwright, Docker & Companion

**PDF Alignment:** Sections 9, 13, 21.6, 21.9, and Recommended Build Order **Slice 5**.  
**Exit Criterion:** Agents execute real browser tasks, scoped file operations, and allow-listed shell/Docker commands strictly behind the Policy Gateway—with `.env`/secret files blocked, Playwright HTML tagged as untrusted data, cost/token caps enforced, and optional local Companion Device pairing working over an outbound WebSocket.

---

## 1. System Design

### Zero-Trust Execution Boundaries (PDF Sections 9 & 21.6)
The Execution Layer is the **only** layer permitted to touch real disks, shells, containers, or external portals:

```
ApprovedActionRecord (validates scoped token + expiry)
   |
   +--> [Filesystem Service]  --> canonicalizes symlinks, enforces Project root allow-list, denies .env/*.pem
   +--> [AST Terminal Runner] --> shlex/AST parse -> allow-list only -> restricted env vars + timeout
   +--> [Playwright Pool]     --> ephemeral profile (no cookies) -> HTML tagged role="data" -> form submit = HIGH RISK
   +--> [Rootless Docker]     --> --network=none, --read-only, --memory=256m, --cpus=0.5, seccomp
   +--> [Desktop Companion]   --> Tauri 2 outbound-only WSS + Ed25519 signed commands (no open host ports)
```

---

## 2. Database Design

1. **`paired_devices`** *(Sections 3.1 & 21.12)*
   - `id (UUID PK)`, `user_id (FK)`, `device_name`, `public_key_ed25519 (TEXT)`, `pairing_code_hash`, `pairing_expires_at`, `device_token_hash`, `status (PENDING|PAIRED|REVOKED)`, `last_seen_at`
2. **`workflow_budgets`** *(Bonus Section 16: Cost Governor)*
   - `workflow_id (PK, FK)`, `max_tokens (INT)`, `used_tokens (INT)`, `max_duration_sec (INT)`, `model_tier_routing (BOOL)`, `budget_exceeded (BOOL)`
3. **`egress_allowlist`**
   - `id (UUID PK)`, `tenant_id (FK)`, `domain (TEXT)`, `approved_by (FK)`, `created_at`

---

## 3. AI & Cost Governor Integration (`backend/app/agents/`)

1. **Playwright Tool (`browse_and_extract_tool`) in `tools.py`:**
   - Exposes `BrowserDriver.fetch_page` + `BrowserDriver.submit_form_guarded` to `Research` / `Execution`.
   - Wraps returned DOM text with explicit **Untrusted Content Delimiters** (`<untrusted_web_data source="...">...</untrusted_web_data>`) AND scans via `SecurityAgent.scan_for_injections()` so hidden instructions on websites can never hijack goals.
   - Any form submission or external `POST` automatically classifies as `HIGH` risk and pauses for Approval Center review with a preview of the exact form fields.
2. **Containerized Test Tool (`run_docker_sandbox_tool`) in `tools.py`:**
   - Mounts the workflow's Shadow Workspace overlay read-only/tmpfs inside `RootlessDockerSandbox` (`--network=none`) for untrusted code or test suites.
3. **Cost Governor (`app/agents/cost_governor.py`):**
   - Tracks prompt + completion tokens across every LangGraph step; routes simple classification/formatting nodes to fast/cheap models and **halts cleanly (`BUDGET_EXCEEDED`)** if `used_tokens >= max_tokens` or `elapsed >= max_duration_sec`.

---

## 4. Backend Implementation (`backend/`)

1. **`app/execution/filesystem.py` *(New Hardened Service)***:
   - Canonicalizes `os.path.realpath()` on every read/list/write to prevent symlink escapes outside `project.root_path`.
   - Hard-denies `.env`, `*.key`, `*.pem`, `.ssh/`, `.git/config`, and credential stores unless an explicit master override grant is attached.
2. **`app/execution/browser_driver.py`**:
   - Add Playwright ephemeral context pool, URL/SSRF guard (blocks private IPs/localhost/metadata `169.254.169.254`), Egress domain allow-list check against `egress_gateway`, screenshot artifact capture for the UI **Execution Monitor**, and DOM extraction through `UntrustedContentShield`.
3. **`app/execution/terminal.py` & `app/execution/sandbox.py`**:
   - Enforce restricted `env` (strip `GROQ_API_KEY`, `DATABASE_URL`, `JWT_SECRET` from child subprocesses so executed commands never inherit server secrets!).
   - Integrate `RootlessDockerSandbox` with graceful fallback telemetry if Docker daemon is absent on host.
4. **`app/execution/companion_ipc.py` & `app/api/auth.py` (Device Pairing)**:
   - Implement real Ed25519 challenge-response verification on `POST /api/v1/devices/pair`, scoped WebSocket channel `/ws/companion` verifying signatures on outbound companion execution receipts.

### Phase 4 Verification Tests
- `tests/test_security_threat_model.py`: Cover PDF Section 13 threat table end-to-end:
  - Symlink / `.env` read blocked
  - Subprocess env-var secret stripping verified (`echo $GROQ_API_KEY` outputs empty)
  - SSRF URL (`http://169.254.169.254/latest/meta-data`) blocked by `BrowserDriver`
  - Unapproved outbound egress domain triggers `HIGH` approval gate
  - Cost Governor aborts runaway loop when `max_tokens` cap is reached

---

## 5. Frontend Implementation (`web/`)

1. **Execution Monitor View (`/monitor` or tab in `/workflows`, PDF Section 11.1):**
   - Live streaming **Terminal Output** (AST verdict badge + stdout/stderr), **Browser Preview** (captured Playwright screenshot + extracted untrusted-data shield badge), **Shadow File Change Feed**, and **Per-Agent Token/Cost Meter** (`used_tokens / max_tokens`).
2. **Integrations, Companion Pairing & Egress (`/settings`):**
   - Generate 6-digit pairing code, view paired companion device status (`last_seen`, Ed25519 fingerprint, revoke button), manage **Egress Domain Allowlist**, and tune **Cost Governor Budgets** (`max_tokens`, `max_duration_sec`).
