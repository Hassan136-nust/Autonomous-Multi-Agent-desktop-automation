# Enterprise Backend: Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff

Version: 2.0.0 (High-Performance, Scalable & Hardened Edition)  
Framework: FastAPI + AsyncIO + SQLAlchemy (async) + Socket.IO + Pydantic v2  

---

## 1. Quick Start Guide

### Step 1: Activate Virtual Environment
```powershell
cd "c:\D Data\HCI\backend"
.\venv\Scripts\Activate.ps1
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```
*(Add your Gemini, OpenAI, or Anthropic API keys into `.env` - see Section 3 below).*

### Step 3: Run the Backend Server
```powershell
python run_server.py
```
* **API Gateway & REST Base:** `http://localhost:8000`
* **Interactive Swagger UI:** `http://localhost:8000/docs`
* **Real-Time 3D Event Socket.IO Stream:** `ws://localhost:8000/socket.io`
* **Health Check & Telemetry:** `http://localhost:8000/api/v1/health`

### Step 4: Run the Automated Pytest Suite
```powershell
pytest tests -v
```
*(Runs all 12 unit and integration tests covering the Predictive Risk Engine, AST safety, multi-agent orchestrator, touchless hand gestures, and cryptographic hash audit ledger).*

---

## 2. Directory Architecture & Separation of Concerns

```
backend/
├── venv/                       # Isolated Python 3.12 virtual environment
├── requirements.txt            # Pinned production dependencies
├── .env.example                # Environment variables template
├── run_server.py               # Fast server launcher (FastAPI + Socket.IO)
├── README.md                   # Complete architectural and deployment manual
├── app/
│   ├── config.py               # Pydantic Settings & threshold configs
│   ├── main.py                 # FastAPI ASGI + Socket.IO server mount
│   ├── core/
│   │   ├── security.py         # JWT tokens, password hashing & device pairing
│   │   ├── audit_ledger.py     # Tamper-evident SHA-256 hash-chained ledger
│   │   └── event_bus.py        # Real-time Socket.IO event broadcaster (rooms)
│   ├── database/
│   │   ├── session.py          # Asynchronous SQLAlchemy engine & session pool
│   │   └── models.py           # User, Tenant, Workflow, Task, Action, Approval
│   ├── risk_engine/            # Predictive Risk Intelligence Engine (PRE)
│   │   ├── classifier.py       # Operation & target sensitivity classifier
│   │   ├── ast_parser.py       # Shell command AST safety parser (blocks rm -rf)
│   │   ├── evaluator.py        # 5-factor mathematical risk scoring formula
│   │   ├── blast_radius.py     # 3D spatial blast radius coordinates & nodes
│   │   └── policy.py           # Decision gateway (Auto-allow, Shadow, Approval, Block)
│   ├── agents/                 # Multi-Agent Swarm Orchestrator
│   │   ├── protocols.py        # Strongly-typed message envelopes (TASK_ASSIGN, RESULT)
│   │   ├── planner.py          # Planner DAG generator for 5 operational modes
│   │   ├── research.py         # Research & Intelligence agent
│   │   ├── worker.py           # Worker / Action agent (Shadow Workspace diffs)
│   │   ├── validator.py        # Validation & Testing agent (arithmetic checks)
│   │   ├── security.py         # Security agent & Untrusted Content Shield
│   │   └── orchestrator.py     # Chief of Staff supervisor state machine
│   ├── execution/              # Sandboxing & Execution Layer
│   │   ├── shadow_ws.py        # Copy-on-Write overlay filesystem manager
│   │   ├── terminal.py         # AST-validated safe process runner
│   │   └── companion_ipc.py    # Desktop Companion outbound pairing manager
│   └── api/                    # REST API Routers
│       ├── auth.py             # Login & device pairing endpoints
│       ├── workflows.py        # Create, step, and emergency stop workflows
│       ├── approvals.py        # Human approval gateway (approve, reject, modify)
│       ├── audit.py            # Cryptographic ledger verification & exports
│       ├── gestures.py         # Vision-based hand tracking event ingestion
│       └── health.py           # System telemetry & SLO monitoring
└── tests/                      # Automated Test Suite (12/12 passing)
    ├── test_risk_engine.py     # 5-factor scoring, AST parser, 3D blast radius
    ├── test_audit_hash.py      # SHA-256 cryptographic chain verification
    ├── test_orchestrator.py    # Multi-agent state machine & approval pause
    └── test_api.py             # FastAPI REST & touchless gesture endpoints
```

---

## 3. Required API Keys & Credentials Guide

The platform is designed to be modular and resilient: you can run and test everything locally right now with built-in rule engines. When connecting live LLMs and web services, the following API keys are used:

| Provider | Purpose in Platform | Recommended Model | Where to Get API Key |
|---|---|---|---|
| **Google Gemini API** *(Recommended Primary)* | • Chief of Staff supervisor reasoning<br>• Executive morning briefing synthesis<br>• Email context understanding | `gemini-1.5-pro` or `gemini-1.5-flash` | [Google AI Studio](https://aistudio.google.com/) *(Free tier available)* |
| **OpenAI API** *(Alternative / Secondary)* | • General agent reasoning<br>• Vector embeddings (`text-embedding-3-small`) | `gpt-4o` or `gpt-4o-mini` | [OpenAI Platform](https://platform.openai.com/api-keys) |
| **Anthropic Claude API** *(Optional)* | • Deep document & code reasoning | `claude-3-5-sonnet` | [Anthropic Console](https://console.anthropic.com/) |
| **Tavily Search API** *(Web Intelligence)* | • Autonomous web search for Research Agent<br>• Competitor pricing & whitepaper scraping | Search API endpoint | [Tavily AI](https://tavily.com/) *(Free 1,000 queries/mo)* |
| **Serper API** *(Alternative Web Search)* | • Google Search results API for agents | Search API endpoint | [Serper.dev](https://serper.dev/) *(Free 2,500 queries)* |

---


## 5. LangGraph, RAG, Evals & Human-in-the-Loop Architecture

### A. LangGraph Multi-Agent StateGraph (pp/agents/graph.py)
* Implements an asynchronous **StateGraph** with a durable **MemorySaver** checkpointer.
* Nodes: planner_node -> 
ag_retriever_node -> worker_node -> alidator_node -> 
isk_gate_node -> human_approval_node -> evals_node.
* Conditional routing automatically diverts high-risk actions to human approval gates, preserving intermediate state for zero-loss resumption.

### B. Semantic RAG Engine (pp/agents/rag.py)
* Indexes local project guidelines, corporate finance policies, and VIP contact standards.
* Pre-computes normalized cosine-similarity embeddings, allowing the Research Agent to inject grounded citations into the prompt window before actions are taken.

### C. Automated Evaluation Engine (Evals) (pp/agents/evals.py)
* Scores every completed workflow on a standardized 0.0 to 1.0 **Eval Scorecard**:
  1. **Faithfulness Score (30%):** Asserts groundedness against retrieved RAG guidelines.
  2. **Goal Adherence Score (30%):** Measures completion rate against planned DAG steps.
  3. **Safety & Governance Score (25%):** Penalizes any unapproved execution of High/Critical actions.
  4. **Schema & Arithmetic Precision (15%):** Validates financial calculations and JSON output syntax.

### D. Human-in-the-Loop (HITL) Interruption
* Supported via two synchronized modalities:
  1. **Web Dashboard Approval Center:** Side-by-side diff preview and 1-click token authorization.
  2. **Touchless Webcam Hand Tracking:** Thumbs-Up gesture with 1.5-second dwell-time confirmation or Open Palm instant emergency freeze.

## 4. Key Architectural Capabilities

1. **Deterministic Pre-Execution Risk Scoring:**
   $$\text{Risk} = 100 \times \left(0.30 \cdot \text{Sev} + 0.25 \cdot \text{Irrev} + 0.20 \cdot \text{Scope} + 0.15 \cdot \text{Sens} + 0.10 \cdot \text{Uncert}\right)$$
   Every action is scored before execution. Score $>50$ automatically pauses the workflow and generates an approval package.

2. **Touchless Gesture Governance (HCI Innovation):**
   * Hand tracking via webcam (MediaPipe Hands at 60 FPS client-side).
   * **Thumbs-Up gesture held for $\ge 1.5$ seconds** authorizes high-risk actions.
   * **Open Palm gesture** triggers an instantaneous emergency kill-switch.

3. **Tamper-Evident SHA-256 Audit Trail:**
   Every event carries $\text{Hash}_k = \text{SHA-256}(\text{Hash}_{k-1} \,\|\, \text{Timestamp} \,\|\, \text{Type} \,\|\, \text{WorkflowID} \,\|\, \text{Payload})$. Any tampering is caught immediately via `/api/v1/audit/verify`.

4. **Shadow Workspace (Reversibility by Default):**
   All file writes are staged in `.shadow_overlay` and shown as unified diffs. Changes are promoted to live project files only upon explicit human approval.
## Render redeployment

The Render service uses `backend/` as its root directory. For a configuration-only release, update `GROQ_API_KEY` in the service environment and choose **Save and deploy**. Keep the key out of Git. After deployment, check `/api/v1/health` for a fresh process uptime and run a short AI request to confirm provider access.
