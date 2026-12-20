<div align="center">

<img src="web/public/orbii-crew.svg" width="76" alt="Orbii mascot">

# Orbii

[Deploy Orbii on Vercel and Render](DEPLOYMENT.md)

**Give a crew of animated agents a task. See what they propose. Decide what happens next.**

[Get started](#get-started) · [Meet the crew](#meet-the-crew) · [Explore the app](#explore-the-app) · [Gesture controls](#gesture-controls) · [Architecture](#architecture) · [Testing](#testing)

<img src="docs/media/agent-tools.gif" width="920" alt="Eight Orbii characters coordinating, planning, reading, coding, testing, checking security, executing and verifying">

*The eight role animations, shown together. In the app the working agent uses its own animated tool.*

</div>

Orbii is a human–computer interaction project built around a practical question. **How can someone understand and control an agent’s work before it changes anything important?** A student can turn a notice into a checklist. A developer can inspect a proposed fix before opening a pull request. A presenter can use a hand gesture to apply a change in a sandbox, then bring the earlier version back.

The web app combines **Next.js, FastAPI, LangGraph, MediaPipe and browser OCR**. An optional Windows companion connects desktop workflows. You can explore the core interaction without a webcam, a hosted database or a model subscription.

## Get started

These instructions use **Windows PowerShell**, Python 3.12 and Node.js 22 with npm. Start both terminals in the repository root. Use `localhost` consistently for the web app and API.

### 1. Prepare the API

```powershell
Set-Location backend
py -3.12 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m pip install email-validator PyJWT prometheus-client structlog redis PyYAML
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

The second install covers imports missing from the current requirements file. In `backend/.env`, replace the example `SECRET_KEY` with a unique value, set `DEBUG=false` and change `ALLOWED_WORKSPACE_ROOTS` to absolute folders you control. Use an empty practice folder first. Keep existing keys on subsequent launches.

Generate a new local signing value for a fresh installation with the following command. Save it only in the local environment file.

```powershell
.\venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
.\venv\Scripts\python.exe run_server.py
```

Check [API health](http://localhost:8000/api/v1/health) and [interactive API documentation](http://localhost:8000/docs). The example uses SQLite. The task queue can fall back to an in-process queue when Redis is unavailable.

### 2. Start the web app

```powershell
Set-Location web
npm ci
npm run dev
```

Open [Orbii](http://localhost:3000), [create an account](http://localhost:3000/signup) and visit the [dashboard](http://localhost:3000/dashboard). The frontend defaults to `http://localhost:8000`. To change it, set `NEXT_PUBLIC_API_URL` in `web/.env.local` and restart Next.js.

### 3. Try a complete task without an AI key

1. Open [Ghost Hand](http://localhost:3000/ghost-hand), select **Magic Lens** and start the lesson.
2. Upload the [class notice](docs/orbii-class-brief.png) or capture the [notice in a second tab](http://localhost:3000/orbii-class-brief.html). Select the four sentences and press **Read selection**.
3. Change Friday to another day in the extracted text. Choose **Run summarize**, then **Plant memory**. Name the note *Exhibition*.
4. In **Memory Garden**, select *Exhibition* and choose **Use in Air Canvas**.
5. Add **Clean text**, then **Find tasks**. Run the workflow. Check that the review deadline reflects your edit and that sending the plan is a separate task.
6. Save the flow, refresh and run it on the text below. The saved flow holds the sequence of operations. You supply the next input.

> Please send the poster by Tuesday. The room is blue. Prepare the guest list.

You should see two tasks. The sentence about the room is a useful check that the extractor can skip a statement.

**Presenting in class?** Follow the [three-minute Studio script in Roman Urdu](docs/orbii-studio-demo.md) or the [Playground walkthrough](docs/orbii-playground-demo.md).

## Meet the crew

![Selecting agents in the Orbii workflow orbit changes the central character and role description](docs/media/crew-orbit.gif)

Select a character or use the arrows to inspect its role. During a run, workflow events update the active character and handoff history. Selecting an agent only changes what you inspect. The animation alone does not establish that a check passed.

| Character | What to look for | Responsibility |
| --- | --- | --- |
| 🟣 Supervisor | Headset and moving sound bars | Coordinates handoffs and retries |
| 🟠 Planner | Pencil crossing a checklist | Breaks a request into steps for review |
| 🔵 Research | Scan line moving over a document | Looks for useful context and sources |
| 🟢 Coding | Code appearing on a laptop | Prepares proposed changes |
| 🩷 Testing | Bubbles rising from a flask | Runs supported checks and reports failures |
| 🟡 Security | A scanner passing over a lock | Flags risk and requests review |
| 🩵 Execution | Motion trails | Carries out permitted actions |
| 🟪 Verification | Checklist and confirmation stamp | Compares the outcome with the goal |

The crew represents roles in Orbii’s interface. A task may use a subset of them. **Run task** uses a model and tools. The separate **Practice a test retry** exercise deliberately stages a broken sample and demonstrates recovery.

<details>
<summary><strong>How the characters and motion are built</strong></summary>

- [AgentCrew](web/src/app/workflows/AgentCrew.tsx) positions portraits from the [character sheet](web/public/agents/huntr-crew.png). [AgentTools](web/src/app/workflows/AgentTools.tsx) layers SVG props over the hands and equipment. [Orbit styles](web/src/app/workflows/swarm.module.css) and [tool keyframes](web/src/app/workflows/tools.module.css) control movement.
- The [landing page](web/src/components/landing/) combines scrolling scenes, animated character cards and an interactive workbench. The [login and signup panel](web/src/components/auth/AuthSlidingShell.tsx) responds to form focus and mode changes.
- The [dashboard deck](web/src/app/dashboard/AgentDeck.tsx) brings the selected workspace forward. [Workspace companions](web/src/components/layout/WorkspaceAgent.tsx) illustrate GitHub, fixes, mail and meetings.
- [Playground stage effects](web/src/app/playground/StageEffects.tsx) show interactions with the project. [Studio](web/src/components/studio/Studio.tsx) uses a [separate set of four characters](web/public/agents/studio.png) for capture, guidance, memory and workflow building.
- The gallery above renders all eight tool animations together for comparison. The orbit recording shows manual selection in the running web app. For a still view, open the [crew artwork](web/public/agents/huntr-crew.png).

</details>

## Explore the app

### Dashboard and workflows

![Orbii dashboard showing the workspace deck, gesture controls, workflow history and pending decisions](docs/media/dash.png)

The [dashboard](http://localhost:3000/dashboard) brings together recent work, active workflows and decisions waiting for you. Select a workspace from the deck or open [Workflows](http://localhost:3000/workflows).

| If you want to… | Choose | What happens |
| --- | --- | --- |
| Get an answer or draft | **Run task** | Sends your request through the configured model and available tools. Copy the answer or expand technical details. |
| See a suggested approach | **Preview plan** | Produces a text plan without execution tools. Edit your original request before running it. |
| Inspect individual steps | **Project tools & practice → Open template** | Opens preset steps for a role. Review, edit and save before running a step. |
| Repair a local project | **Prepare a project fix** | Uses the selected project. Review proposed changes and any clarification or approval request. |
| Compare edits | **File changes** | Inspect staged files before accepting changes to the workspace. |
| Work with reference material | **Reference documents** | Manage documents used for retrieval. |

Start with a request that defines the expected output, such as *“Write a five-item checklist for a classroom software demo. Include one fallback for a network outage.”* A missing model, failed request or unfinished tool turn can leave a task incomplete. Check the error and any staged changes before retrying.

### Playground

![Playground with Coder, Organizer and Security around the project folder, a Shadow Mode preview and the Time Machine timeline](docs/media/play.png)

[Playground](http://localhost:3000/playground) lets you experiment in a sandbox. Try **Load sample → Load project** and open `cart.py`. The default empty list can carry items between calls.

1. **Spatial Workspace** — Drag the folder onto **Coder** or select the agent. **Organizer** proposes file organization. **Security** inspects supported settings.
2. **Shadow Mode** — Compare the old and new lines, choose which changes to keep and apply the selection. Python compilation and JSON parsing check syntax. They do not prove application behavior.
3. **Time Machine** — Compare the new checkpoint with the earlier one. Review the proposed restoration before applying it. Restoration creates another checkpoint in the Playground project.

### Studio

![Magic Lens capture area and text review controls with the blue detective mascot](docs/media/lens.png)

| Workspace | What it does |
| --- | --- |
| [Magic Lens](http://localhost:3000/magic-lens) | Takes one shared frame or an uploaded screenshot. English OCR runs in the browser. Check the text before submitting it to the API. |
| [Ghost Hand](http://localhost:3000/ghost-hand) | Highlights real controls in three guided lessons and saves completion when you perform the steps. |
| [Memory Garden](http://localhost:3000/memory-garden) | Stores notes and saved results you choose. Search, correct or delete them. A plant grows when you reuse its note. |
| [Air Canvas](http://localhost:3000/air-canvas) | Draw loops or use buttons to add up to six ordered operations. Drag nodes to reorder them, inspect intermediate results and save a reusable sequence. |

**Clean text, Summarize, Keywords, Find tasks and Outline** run on the backend without a model. Summaries rank sentences and task detection uses English keywords. **AI explain** requires provider consent for the run. A flow accepts one AI step and up to 12,000 input characters. Turning text into a checklist does not send messages or carry out the listed actions.

### GitHub and verified fixes

Connect your account from [GitHub Workspace](http://localhost:3000/github). Each signed-in user has their own connection. Use a disposable public repository for a first run.

| Goal | Workflow |
| --- | --- |
| Open a draft PR | Pick a writable repository and an open issue. Check the chosen file, proposed diff and validation output. **Approve & open draft PR** publishes a branch and draft pull request. |
| Review an existing PR | Select the pull request and inspect changed files. Analyze a screened diff, edit the review and choose a permitted decision. Posting a review is a separate action. |
| Test a review finding | Start from an analyzed Python diff and choose **Verify a finding**. Enter a supported function and 1–20 integer inputs with expected Boolean outputs. [Verified fixes](http://localhost:3000/github/verified-fix) compares the original and proposed behavior. |

Issue repair targets supported Python and JSON files. Protected paths and suspicious content can block analysis. The review is tied to the revision you inspected. Refresh the review if the branch changes. AI analysis can share screened content with the configured provider. Review it for sensitive information first. The [regression checker](backend/app/services/regression_check.py) evaluates a restricted class of predicates, so run the repository’s own tests too.

### Mail, meetings and desktop routines

- **[Email Triage](http://localhost:3000/email-triage)** — Inspect the demo inbox or a configured mailbox. Review the recipient, edit the draft and approve the chosen delivery mode. A sandbox outbox receipt stays local. SMTP can deliver real mail.
- **[Meeting Prep](http://localhost:3000/meeting-prep)** — Select related messages, trace brief items back to their sources and download an `.ics` draft. Review it in your calendar before inviting anyone.
- **[Desktop Routines](http://localhost:3000/routines)** — Pick a practice folder in a browser that supports directory access. Record file changes, save an example and preview a new folder. Use **Correct & teach** to improve a destination. Learning comes from examples and corrections you provide.

### Oversight and recovery

| Page | What to inspect |
| --- | --- |
| [Approvals](http://localhost:3000/approvals) | Pending action, target and risk before approving or rejecting |
| [3D Universe](http://localhost:3000/universe) | Agent relationships, handoffs and replay controls |
| [Audit](http://localhost:3000/audit) | Recorded events and integrity checks, also available through `GET /api/v1/audit/verify` |
| [Settings](http://localhost:3000/settings) | Companion pairing and access revocation |

Review the action on screen before confirming. Applying a local change, publishing a GitHub review and sending a real email have different consequences. A Playground checkpoint cannot reverse an external action.

## Gesture controls

Open **Gesture mode** or **Camera Gate** on the relevant page, enable the camera and allow browser access. Keep your hand in frame with even lighting. The tracker needs network access for its model and WebAssembly assets on first use. Mouse and button controls are available for the walkthroughs.

| Where | Gesture | Effect |
| --- | --- | --- |
| Dashboard | Swipe left or right · thumbs up · open palm | Browse the deck · open the selected page · pause or resume gesture navigation |
| Playground | Point, pinch, drag and release | Give the project to an agent |
| Playground preview | Thumbs up for 1.5 s · open palm for 0.65 s | Apply the selection · discard the proposal |
| Ghost Hand | Swipe · thumbs up | Choose a lesson · start it |
| Magic Lens | Pinch and drag · thumbs up · open palm | Select text · read the crop · reset the selection |
| Memory Garden | Swipe · thumbs up | Browse saved notes · send the selection to Air Canvas |
| Air Canvas | Swipe · pinch a closed loop · thumbs up | Choose a skill · add it · run the sequence |
| Camera Gate | Hold the pose shown in the prompt | Confirm or dismiss the current decision. Read the prompt first, especially before publishing. |

Open palm is context dependent. For example, it resets the Lens selection and cancels a Playground preview. Use the explicit workflow stop controls when you intend to stop work.

## Configuration

Keep private values in `backend/.env`. Anything prefixed `NEXT_PUBLIC_` is visible to browsers. Start with the [environment template](backend/.env.example) and restart the affected service after editing it.

| Capability | Configuration |
| --- | --- |
| Sessions | `SECRET_KEY`, `BROWSER_SESSION_DAYS` and `APP_ENV`. The template uses 365 days with renewal during use. |
| Model tasks and plan previews | `GROQ_API_KEY` and `GROQ_MODEL`, or `GEMINI_API_KEY` and `GEMINI_MODEL`. Install `langchain-google-genai` for Gemini. The [model factory](backend/app/agents/llm.py) tries Groq first. Clear unused placeholder keys. |
| Web research | `TAVILY_API_KEY`. A failed search can return an unavailable-source message. |
| GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_TOKEN_KEY`, `GITHUB_CALLBACK_URL`, `GITHUB_WEB_URL` |
| Mail | `IMAP_HOST`, `IMAP_PORT`, `IMAP_EMAIL`, `IMAP_PASS` for inbox access. `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_EMAIL`, `SMTP_PASS` and `SMTP_FROM` for delivery. |
| Storage and queue | `DATABASE_URL` for SQLite or PostgreSQL. Install `asyncpg` for PostgreSQL. `REDIS_URL` selects the Redis service. |
| Local projects | `ALLOWED_WORKSPACE_ROOTS` accepts comma-separated absolute roots. Limit access to the folders needed for your task. |
| Browser automation | Install `playwright` in the backend environment and run `python -m playwright install chromium` with that interpreter. Docker-backed execution also needs a running Docker engine. |

### Connect GitHub locally

1. Register an OAuth app with homepage `http://localhost:3000` and callback `http://localhost:8000/api/v1/github/callback`.
2. Save the client ID and secret in the backend environment. Generate a Fernet key once from the backend directory and store it as `GITHUB_TOKEN_KEY`.

   ```powershell
   .\venv\Scripts\python.exe -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```

3. Keep the encryption key stable across restarts. Set `GITHUB_WEB_URL=http://localhost:3000/github` and match `GITHUB_CALLBACK_URL` to the registered callback.
4. Restart the API, sign in to Orbii and connect GitHub. The OAuth flow requests `public_repo` access. Check the account and repository before publishing. Disconnect removes the stored connection. Revoke the app in GitHub settings to withdraw the grant.

### Windows desktop companion

Start the web app and API first. From the repository root, with Edge WebView2 available, run the following commands.

```powershell
.\backend\venv\Scripts\python.exe -m pip install pywebview pystray Pillow
.\backend\venv\Scripts\python.exe desktop\app.py
```

See the [desktop guide](desktop/README.md) for pairing, tray controls and the optional Tauri build. The launcher and some cookie and storage identifiers retain earlier project names for compatibility.

## Architecture

```mermaid
flowchart TD
  User["Browser or Windows companion"] --> Web["Next.js workspaces"]
  Camera["MediaPipe hand tracking"] --> Web
  OCR["Tesseract English OCR"] --> Web
  Web -->|HTTP requests| API["FastAPI"]
  API --> Sessions["Browser sessions and access checks"]
  API --> Studio["Studio and Playground services"]
  API --> Agents["Workflow orchestration and LangGraph"]
  Agents --> Tools["Model and task tools"]
  Tools --> Shadow["Staged file changes"]
  Shadow --> Review["Human review"]
  Review --> Project["Approved workspace changes"]
  API --> DB[("SQLite or PostgreSQL")]
  API --> Queue["Redis or local queue"]
  API -->|Socket.IO events| Web
```

**Session behavior.** The API issues a revocable HttpOnly cookie. The frontend checks `GET /api/v1/auth/me` and uses `POST /api/v1/auth/logout` for explicit sign-out. A session can expire or be revoked. Use HTTPS and the correct web origin when deploying.

**Data boundaries.** The browser handles screenshot OCR. Running a Studio operation sends the reviewed text to the backend. Optional model, search, GitHub and mail features can contact external services. Review shared text, diffs and recipients. Keep credentials, personal inbox data and sandbox output out of Git.

| Code | Entry points |
| --- | --- |
| Web routes and UI | [Pages](web/src/app/) · [Components](web/src/components/) · [API client](web/src/lib/api.ts) |
| Session and events | [Browser sessions](backend/app/core/browser_sessions.py) · [Event bus](backend/app/core/event_bus.py) |
| Agent execution | [Orchestrator](backend/app/agents/orchestrator.py) · [Model loop](backend/app/agents/react_agent.py) · [Tools](backend/app/agents/tools.py) |
| Review and storage | [Shadow workspace](backend/app/execution/shadow_ws.py) · [Audit ledger](backend/app/core/audit_ledger.py) · [Database](backend/app/database/) |
| Interactive features | [Playground API](backend/app/api/playground.py) · [Studio API](backend/app/api/studio.py) · [Hand tracker](web/src/components/gestures/MediaPipeHandTracker.tsx) |
| Integrations | [GitHub](backend/app/api/github.py) · [Email](backend/app/api/email_triage.py) · [Meetings](backend/app/api/meeting_prep.py) |

## Testing

Use a disposable database and workspace. From the repository root, the following commands run a focused backend suite and check frontend types.

```powershell
Set-Location backend
$env:DATABASE_URL = "sqlite+aiosqlite:///./data/orbii-tests.db"
.\venv\Scripts\python.exe -m pytest -q tests/test_auth_cookies.py tests/test_dashboard_history.py tests/test_email_triage.py tests/test_github_workspace.py tests/test_playground.py tests/test_studio.py tests/test_workflow_answer.py tests/test_agent_tools.py
Set-Location ..\web
npx tsc --noEmit
```

Run `python -m pytest tests` with the backend environment for wider coverage. Run `npm run build` inside `web` for a production build. For a separate queue deployment, [the live queue smoke check](backend/tests/live_queue_smoke.py) creates disposable records and exercises an approved file change. It requires a running API and control plane.

### Troubleshooting

| Symptom | First check |
| --- | --- |
| Sign-in keeps returning to login | Use the same hostname throughout. Check the API health endpoint and the response to `/api/v1/auth/me`. Verify the browser accepts the session cookie. |
| No model answer | Check provider configuration, the selected model and network availability. Try the key-free Studio walkthrough independently. |
| GitHub callback fails | Compare the registered callback, API port and web origin. Keep the Fernet key unchanged. |
| Camera does not start | Allow access on localhost or HTTPS, close competing camera apps and check the model download. |
| OCR misses a line | Use a sharper English screenshot, select the full sentence and correct the text before submitting. |
| Frontend reports `ENOSPC` | Free disk space, restart the development server and check both local URLs. |

## Further reading

[Original project proposal](Full_Project_Proposal_Original_v1.0.pdf) · [Architecture plan](BACKEND_ARCHITECTURE_PLAN.md) · [Backend notes](backend/README.md) · [Desktop guide](desktop/README.md) · [Studio walkthrough](docs/orbii-studio-demo.md) · [Playground walkthrough](docs/orbii-playground-demo.md)

The proposal and architecture plan describe project goals. The current routes, source files and tests above show what you can run today.
