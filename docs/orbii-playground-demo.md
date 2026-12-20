# Orbii Playground | Three-minute class demo

Open [Playground](http://localhost:3000/playground) after signing in. Use the sample so no personal data appears on the projector.

## Before class

- Make sure the frontend on port 3000 and API on 8000 are running. Open Playground and confirm the workspace shows four files. To start fresh, select **Load sample → Load project**. Identify the newest **Campus shop** checkpoint.
- Select **Gesture mode → Enable camera** and allow browser access. MediaPipe loads its model and WebAssembly over the internet. Test this on the classroom network. Keep one hand in frame with good lighting. Close any other camera app.
- Try pointing, then a short pinch on an agent. Check that the preview appears. Choose **Discard**. If tracking is unreliable, use the same flow with mouse clicks. The **How to play** panel pauses gesture commands while open.

## What to say and do

**0:00 – The problem.** “When I delegate work to an agent, I want to know what it will change, decide what to accept, and recover if I change my mind.”

Open **Project files → cart.py** and show `cart=[]`. Explain that a Python function creates that default list once. Two customers can accidentally share a cart. The sample settings file also has an extra comma.

**0:30 – Spatial Workspace.** Point at the orange folder until the mint cursor is over it. Pinch your thumb and index finger together, move to **Coder**, then release back to pointing. Alternatively drag with the mouse or click Coder.

**1:00 – Shadow Mode.** Show both proposed edits by scrolling the preview. Point out the red and green lines. The new function creates a fresh list when no cart is provided. JSON is checked by parsing, Python by compilation. These checks do not run a full application test suite. Show that the original file is still unchanged. Untick and retick a file to demonstrate selective control.

**1:30 – Human approval.** Hold a thumbs-up for 1.5 seconds or select **Apply selected (2)**. Show the new **Code repair** checkpoint. Click **Security** after the JSON is valid to inspect debug and TLS flags. Hold a still open palm for 0.65 seconds to discard that proposal. Click **Organizer** and approve its proposed moves. Show the new src, config and docs paths.

**2:10 – Time Machine.** Swipe left to compare a previous version, or click the starting **Campus shop** checkpoint. A comparison alone changes nothing. Inspect it, then use a fresh thumbs-up or click **Restore checkpoint**. Open cart.py to verify the previous content. Select **Sort files** on the timeline to show that the later version is still recoverable.

**2:50 – Closing.** “The interaction combines direct manipulation, preview, human authorization and reversible actions. I can correct a mistake without losing the next version.” Stop the camera.

## Questions to expect

- **What runs behind the scenes?** FastAPI authenticates the user. Three deterministic tools repair supported code patterns, organize files, and inspect basic JSON settings. The demo needs no LLM key. The server recomputes edits and checks the workspace revision before applying them.
- **What gets restored?** A private copy of the project stored in the database. Restoring adds a checkpoint. Only the latest 12 are retained. It cannot reverse external email, GitHub or operating-system actions.
- **Can I use my own files?** Import up to 12 non-sensitive .py, .json, .txt or .md files, 48 KB combined. Use simple names without spaces. Importing copies the files to the server. Export ZIP downloads the current version. Moving files may break references, so inspect paths first.
- **How can this be evaluated?** Give participants the same repair and restore task using mouse and gesture input in randomized order. Record completion time, unintended selections, successful restores and a 1–5 ease rating. Report measured results only.
