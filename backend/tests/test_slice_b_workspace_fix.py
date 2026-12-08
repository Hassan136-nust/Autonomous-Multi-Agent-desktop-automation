# -*- coding: utf-8 -*-
"""
Slice B End-to-End Integration Tests:
1. Opened real project folder with multiple broken files triggers `awaiting_input` clarification
2. `provide-input` resumes CodingAgent -> stages repaired code inside CoW Shadow Workspace (real file untouched)
3. `TestingAgent` validates overlay passes compilation
4. Touchless Camera `thumbs_up` (`POST /api/v1/gestures/event`) atomically promotes diff to real folder on disk
"""

from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.execution.error_scanner import WorkspaceErrorScanner


def test_slice_b_clarification_shadow_fix_and_camera_promote(tmp_path: Path):
    file_a = tmp_path / "broken_a.py"
    file_b = tmp_path / "broken_b.py"
    file_a.write_text("def compute(x):\n    return (x + 1\n", encoding="utf-8")
    file_b.write_text("def other(\n    return 2\n", encoding="utf-8")

    with TestClient(app) as client:
        from uuid import uuid4
        login = client.post("/api/v1/auth/register", json={"email": f"{uuid4().hex}@orrery.ai", "password": "DemoPassword123!"})
        assert login.status_code == 200
        proj = client.post(
            "/api/v1/projects",
            json={"name": "SliceB-Repo", "root_path": str(tmp_path)},
        )
        assert proj.status_code == 200
        pid = proj.json()["id"]

        try:
            wf = client.post(
                "/api/v1/workflows",
                json={"mode": "devops", "goal": "Fix broken code", "project_id": pid},
            )
            assert wf.status_code == 200
            wid = wf.json()["workflow_id"]

            # Step 1: Multiple errors triggers interactive clarification (`awaiting_input`)
            fix1 = client.post(f"/api/v1/workflows/{wid}/workspace-fix", json={})
            assert fix1.status_code == 200
            d1 = fix1.json()
            assert d1["status"] == "awaiting_input"
            cands = d1["clarifying_prompt"]["candidate_files"]
            assert "broken_a.py" in cands
            assert "broken_b.py" in cands

            # Real file must remain untouched while clarifying / staged in Shadow
            assert "return (x + 1\n" in file_a.read_text(encoding="utf-8")

            # Step 2: Provide clarifying user input selecting broken_a.py
            fix2 = client.post(
                f"/api/v1/workflows/{wid}/provide-input",
                json={"answer": "Fix broken_a.py first", "selected_file": "broken_a.py"},
            )
            assert fix2.status_code == 200
            d2 = fix2.json()
            assert d2["status"] == "awaiting_approval"
            assert d2["target_file"] == "broken_a.py"
            assert d2["test_results"]["passed"] is True
            assert "return (x + 1)" in d2["staged"]["diff"]

            # Real file is STILL untouched before human/camera approval!
            assert "return (x + 1\n" in file_a.read_text(encoding="utf-8")

            # An expired review must leave the exact live file untouched.
            from app.agents.orchestrator import chief_of_staff
            pending = chief_of_staff.active_workflows[wid].pending_approval
            expiry = pending["expires_at"]
            pending["expires_at"] = "2000-01-01T00:00:00+00:00"
            expired = client.post(f"/api/v1/approvals/{wid}/decide", json={"decision": "approved"})
            assert expired.status_code == 400 and "expired" in expired.json()["detail"]
            assert file_a.read_text() == "def compute(x):\n    return (x + 1\n"
            pending["expires_at"] = expiry

            # Step 3: Approve promotion via Live Camera Thumbs-Up gesture (1.5s dwell)
            gest = client.post(
                "/api/v1/gestures/event",
                json={
                    "workflow_id": wid,
                    "gesture_type": "thumbs_up",
                    "dwell_time_seconds": 1.5,
                },
            )
            assert gest.status_code == 200
            gdata = gest.json()
            assert gdata["status"] == "approved_via_gesture"
            assert "broken_a.py" in gdata["details"]["promoted_files"]

            # Real file on disk is NOW cleanly repaired and compiles!
            updated_text = file_a.read_text(encoding="utf-8")
            compile(updated_text, str(file_a), "exec")
            rescan = WorkspaceErrorScanner.scan_static(str(tmp_path))
            a_errors = [d for d in rescan["diagnostics"] if d["file"] == "broken_a.py" and d["severity"] == "error"]
            assert len(a_errors) == 0
        finally:
            client.delete(f"/api/v1/projects/{pid}")
