# HUNTR: Human-Governed Autonomous Multi-Agent Desktop Automation Platform

[![Python](https://img.shields.io/badge/python-3.12-blue)](#)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688)](#)
[![LangGraph](https://img.shields.io/badge/LangGraph-1.2+-blueviolet)](#)
[![License](https://img.shields.io/badge/license-MIT-green)](#)

> **HUNTR** is an enterprise-grade autonomous desktop workstation and AI Chief of Staff. It bridges the gap between what autonomous AI agents can do and what humans can safely allow them to do through **pre-execution predictive risk intelligence**, **copy-on-write Shadow Workspaces**, **tamper-evident audit ledgers**, and an **interactive 3D spatial visualizer with touchless webcam hand-gesture governance**.

---

## Run the portfolio demos locally

### Connect GitHub

Open **GitHub Workspace** from the web or desktop sidebar. Each signed-in HUNTR user connects their own GitHub account. The workspace lists writable public repositories and open issues. Select an issue, enter its Python or JSON file path, and prepare a patch. The editor displays a unified diff, the base commit, and parser output. **Approve & open draft PR** creates a dedicated branch, commits the reviewed file, and opens a draft PR. Review expires after 15 minutes. Current checks cover missing Python colons and JSON trailing commas.

For local setup, register a GitHub OAuth App with homepage `http://localhost:3000` and callback `http://localhost:8000/api/v1/github/callback`. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `backend/.env`. Set `GITHUB_TOKEN_KEY` to a stable Fernet key (generate one using `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` in the backend virtual environment). Restart the backend. For other origins, also set `GITHUB_CALLBACK_URL` and `GITHUB_WEB_URL` and register the matching callback at GitHub. Preserve the encryption key across restarts. User access tokens are encrypted in the database. Disconnect removes the local connection. Users can revoke the OAuth App grant in their GitHub settings.

- **Coding.** Sign in, register a disposable project containing a small broken Python file, select it in Workflows, and choose **Fix Opened Project (Shadow)**. Review the diff, then approve it. To exercise the queue, set `NEXT_PUBLIC_CONTROL_PLANE_URL` in the web environment and restart Next.js. Set `WEB_ORIGIN` on the control plane to the web app's exact origin. The worker records a dispatch receipt in the database. After an interrupted execution with no result receipt, inspect the workspace before starting another workflow.
- **Email.** In Email Triage, choose the demo inbox, edit a draft, and approve it. The default delivery mode creates a sandbox outbox receipt. SMTP delivery requires an explicitly configured mailbox.
- **File organization.** In Workflows, choose **IT Admin**, then **Preview move**. Approve the move to file the sample meeting notes in Documents. Choose **Approve undo** to restore the notes to their original location. Sample workspaces last for one API process.

The repeatable queue check is `backend/tests/live_queue_smoke.py`. Run it with the API and control plane on the same host as the test, using a local development database. It creates a disposable operator, project, workflow, and sample file. The test checks duplicate enqueue, replay of the stored response, and a single approved live file change. Override the service locations using `ORRERY_SMOKE_API` and `ORRERY_SMOKE_CONTROL`.

## 🏛️ Core Architectural Pillars

1. **Multi-Agent Supervisor Pattern (LangGraph):**
   * Coordinates 8 specialist agents: *Chief of Staff (Supervisor)*, *Planner*, *Research & Intelligence*, *Worker/Action*, *Validation & Testing*, *Security & Policy*, *Execution*, and *Verification/Briefing*.
   * Durable state machine persistence with LangGraph checkpointers for zero-loss recovery.

2. **Predictive Risk Intelligence Engine (PRE):**
   * Pre-execution consequence modeling calculating a deterministic 5-factor risk score:
     $$\text{Risk} = 100 \times \left(0.30 \cdot \text{Severity} + 0.25 \cdot \text{Irreversibility} + 0.20 \cdot \text{Scope} + 0.15 \cdot \text{Sensitivity} + 0.10 \cdot \text{Uncertainty}\right)$$
   * AST command parser (Tree-sitter) blocks destructive commands (`rm -rf`, disk wipes, privilege escalations).
   * Actions scored $\ge 50$ (High/Critical) automatically pause the workflow and generate an approval package.

3. **Reversibility by Default (Shadow Workspace):**
   * File, document, and code modifications are staged inside an isolated Copy-on-Write overlay (`.shadow_overlay`).
   * Changes are presented as unified diffs and committed atomically only upon explicit human approval.

4. **Interactive 3D Agent Universe & Spatial Hand Gestures (HCI):**
   * Real-time 3D Three.js spatial view representing active agents, message particle streams, and volumetric 3D blast radius fields.
   * **Touchless Webcam Hand Tracking (Google MediaPipe Hands at 60 FPS):**
     * **Point & Hover:** Index finger 3D raycasting to inspect agent thought streams.
     * **Thumbs-Up ($\ge 1.5$s hold):** Touchless action authorization with circular dwell-time progress ring.
     * **Open Palm (Stop Sign):** Instantaneous emergency freeze across all active worker threads.

5. **Tamper-Evident SHA-256 Cryptographic Audit Ledger:**
   * Every consequential action, approval, and execution event is cryptographically linked:
     $$\text{Hash}_k = \text{SHA-256}\left(\text{Hash}_{k-1} \,\|\, \text{Timestamp} \,\|\, \text{Type} \,\|\, \text{WorkflowID} \,\|\, \text{Payload}\right)$$
   * Real-time integrity verification endpoint `/api/v1/audit/verify`.

6. **Semantic RAG & Automated Quality Evals:**
   * Local semantic retrieval engine grounded in corporate finance rules and VIP communication protocols.
   * Automated **Eval Scorecards** measuring Faithfulness, Goal Adherence, Safety, and Precision for every workflow.

---

## 🚀 4 Operational Workspaces

* **1. Executive Chief of Staff Mode:** Morning agenda synthesis, unread VIP email triage & safe draft staging, smart calendar coordination.
* **2. Enterprise Document & Business Ops Mode:** Ingesting invoice PDFs, validating spreadsheet calculations, and automated ERP/billing portal form submission.
* **3. Deep Web Research & Intelligence Mode:** Autonomous competitor benchmarking, whitepaper extraction, and executive PDF reporting under the Untrusted Content Shield.
* **4. IT Desktop Admin & Maintenance Mode:** Batch file organization, storage audits, and safe system maintenance scripts with checkpoint rollback.

---

## 📦 Quick Start (Backend)

```powershell
# 1. Navigate to backend
cd backend

# 2. Activate virtual environment
.\venv\Scripts\Activate.ps1

# 3. Configure environment
Copy-Item .env.example .env

# 4. Start the server
python run_server.py
```
* **Swagger UI Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
* **System Health:** [http://localhost:8000/api/v1/health](http://localhost:8000/api/v1/health)
* **Run Tests:** `python -m pytest tests -v` from the backend directory.

---

## 📄 Documentation

* [Full Project Proposal PDF](Full_Project_Proposal%20(1).pdf)
* [Enterprise Backend Architecture Plan](BACKEND_ARCHITECTURE_PLAN.md)
* [Backend Module Documentation](backend/README.md)
