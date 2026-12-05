# -*- coding: utf-8 -*-
"""
Phase 2 Integration Tests:
1. Coding <-> Testing auto-retry loop inside per-workflow Shadow Workspace
2. Conflict Resolution escalation (Proposal A vs Proposal B -> Human Verdict)
3. Editable Draft Plan DAG + Atomic Shadow Promotion & Rollback
"""

from fastapi.testclient import TestClient
from app.main import app
from app.execution.shadow_ws import shadow_workspace


def test_coding_testing_retry_loop_and_shadow_promotion():
    with TestClient(app) as client:
        wf = client.post(
            "/api/v1/workflows",
            json={"mode": "devops", "goal": "Fix syntax bug in workflow helper"},
        )
        assert wf.status_code == 200
        wid = wf.json()["workflow_id"]

        # Edit plan first
        updated = client.put(
            f"/api/v1/workflows/{wid}/plan",
            json={
                "plan_dag": [
                    {
                        "step": 1,
                        "assigned_agent": "worker_action",
                        "description": "Stage clean patch in Shadow",
                        "operation": "write",
                        "target": "workflow_patch.py",
                    }
                ]
            },
        )
        assert updated.status_code == 200
        assert len(updated.json()["plan_dag"]) == 1

        # Trigger 1 bug injection -> Testing catches ERROR_REPORT -> Coding fixes -> Testing passes
        collab = client.post(
            f"/api/v1/workflows/{wid}/run-collaborative",
            json={"inject_bug_once": True, "simulate_conflict": False},
        )
        assert collab.status_code == 200
        data = collab.json()
        assert data["status"] == "completed"
        assert data["retry_count"] == 1
        assert data["retry_history"][0]["passed"] is False
        assert data["retry_history"][1]["passed"] is True
        assert any(m["message_type"] == "ERROR_REPORT" for m in data["messages"])

        # Run Shadow tests & promote atomically, then clean up
        tested = client.post("/api/v1/shadow/run-tests", json={"workflow_id": wid})
        assert tested.status_code == 200
        assert tested.json()["payload"]["passed"] is True

        promoted = client.post("/api/v1/shadow/promote-all", json={"workflow_id": wid})
        assert promoted.status_code == 200
        assert "workflow_patch.py" in promoted.json()["promoted_files"]
        shadow_workspace.discard_shadow(workflow_id=wid)


def test_agent_conflict_resolution_escalation():
    with TestClient(app) as client:
        wf = client.post(
            "/api/v1/workflows",
            json={"mode": "chief_of_staff", "goal": "Update auth middleware"},
        )
        assert wf.status_code == 200
        wid = wf.json()["workflow_id"]

        res = client.post(
            f"/api/v1/workflows/{wid}/run-collaborative",
            json={"inject_bug_once": False, "simulate_conflict": True},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "awaiting_conflict_resolution"
        assert body["conflict"]["agent_a"] == "coding"
        assert body["conflict"]["agent_b"] == "security"

        verdict = client.post(
            f"/api/v1/workflows/{wid}/resolve-conflict",
            json={"chosen_proposal": "proposal_b", "rationale": "Enforce strict input validation"},
        )
        assert verdict.status_code == 200
        assert verdict.json()["status"] == "completed"
        shadow_workspace.discard_shadow(workflow_id=wid)
