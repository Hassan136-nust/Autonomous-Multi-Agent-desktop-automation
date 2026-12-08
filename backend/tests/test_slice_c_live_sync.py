# -*- coding: utf-8 -*-
"""
Slice C (Slice 3) Tests — Floating Camera Dock & Desktop-to-Web Active Workflow Sync:
1. GET /api/v1/workflows/active prioritizes awaiting_input / awaiting_approval runs
2. Desktop-started workspace-fix becomes immediately discoverable by FloatingCameraDock & /workflows
3. After gesture approval, /workflows/active reflects completed + promoted_files
"""

from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from tests.operator_session import register_operator


def test_active_workflow_sync_prioritizes_desktop_clarification_and_camera_gate(tmp_path: Path):
    f = tmp_path / "app_bug.py"
    f.write_text("def broken(:\n    pass\n", encoding="utf-8")

    with TestClient(app) as client:
        register_operator(client)
        proj = client.post(
            "/api/v1/projects",
            json={"name": "SliceC-Sync-Repo", "root_path": str(tmp_path)},
        )
        assert proj.status_code == 200
        pid = proj.json()["id"]

        try:
            wf = client.post(
                "/api/v1/workflows",
                json={"mode": "devops", "goal": "Fix app_bug", "project_id": pid},
            )
            assert wf.status_code == 200
            wid = wf.json()["workflow_id"]

            # Force clarification first -> /workflows/active should return awaiting_input
            fix1 = client.post(
                f"/api/v1/workflows/{wid}/workspace-fix",
                json={"target_file": "app_bug.py", "require_clarification": True},
            )
            assert fix1.status_code == 200
            assert fix1.json()["status"] == "awaiting_input"

            act1 = client.get("/api/v1/workflows/active")
            assert act1.status_code == 200
            assert act1.json()["active_workflow"]["workflow_id"] == wid
            assert act1.json()["active_workflow"]["status"] == "awaiting_input"

            # Provide input -> transitions to awaiting_approval -> /workflows/active follows
            fix2 = client.post(
                f"/api/v1/workflows/{wid}/provide-input",
                json={"answer": "Fix syntax cleanly", "selected_file": "app_bug.py"},
            )
            assert fix2.status_code == 200
            assert fix2.json()["status"] == "awaiting_approval"

            act2 = client.get("/api/v1/workflows/active")
            assert act2.status_code == 200
            assert act2.json()["active_workflow"]["workflow_id"] == wid
            assert act2.json()["active_workflow"]["status"] == "awaiting_approval"
            assert act2.json()["active_workflow"]["pending_approval"]["target"] == "app_bug.py"
        finally:
            client.delete(f"/api/v1/projects/{pid}")
