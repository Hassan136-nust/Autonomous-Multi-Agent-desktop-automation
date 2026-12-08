# -*- coding: utf-8 -*-
"""
Phase 1 Foundation Integration Tests:
1. Scoped Project Registry API & traversal/system-root guards
2. Persistent Workflow Checkpoint Hydration (Restart Simulation)
3. Persistent SHA-256 Audit Chain & workflow_id filtering
"""

from fastapi.testclient import TestClient
from app.main import app
from tests.operator_session import register_operator
from app.agents.orchestrator import chief_of_staff

client = TestClient(app)


def test_projects_registry_crud_and_validation():
    with TestClient(app) as c:
        register_operator(c)
        listed = c.get("/api/v1/projects")
        assert listed.status_code == 200
        assert listed.json()["total"] >= 1

        # Reject path traversal and sensitive system directories
        bad_trav = c.post("/api/v1/projects", json={"name": "Bad", "root_path": "../../etc"})
        assert bad_trav.status_code == 400

        bad_sys = c.post("/api/v1/projects", json={"name": "Sys", "root_path": "/etc"})
        assert bad_sys.status_code == 400

        created = c.post(
            "/api/v1/projects",
            json={
                "name": "Phase 1 Test Repo",
                "root_path": "./sandbox/phase1_repo",
                "policy_profile": "strict-audit",
            },
        )
        assert created.status_code == 200
        pid = created.json()["id"]

        deleted = c.delete(f"/api/v1/projects/{pid}")
        assert deleted.status_code == 200


def test_workflow_restart_hydration_and_audit_filter():
    with TestClient(app) as c:
        register_operator(c)
        wf = c.post(
            "/api/v1/workflows",
            json={"mode": "it_admin", "goal": "Phase 1 persistent restart recovery check"},
        )
        assert wf.status_code == 200
        wid = wf.json()["workflow_id"]

        # Simulate server restart by clearing orchestrator in-memory dict
        chief_of_staff.active_workflows.clear()

        fetched = c.get(f"/api/v1/workflows/{wid}")
        assert fetched.status_code == 200
        assert fetched.json()["workflow_id"] == wid

        stepped = c.post(f"/api/v1/workflows/{wid}/step")
        assert stepped.status_code == 200

        filtered_audit = c.get(f"/api/v1/audit/ledger?workflow_id={wid}")
        assert filtered_audit.status_code == 200
        assert filtered_audit.json()["total_records"] >= 1
        assert all(e["workflow_id"] == wid for e in filtered_audit.json()["chain"])

        verified = c.get("/api/v1/audit/verify")
        assert verified.status_code == 200
        assert verified.json()["valid"] is True
