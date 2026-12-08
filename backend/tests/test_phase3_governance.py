# -*- coding: utf-8 -*-
"""
Phase 3 Integration Tests:
1. Real Import-Graph ImpactAnalyzer
2. 5-Question What-If Preview + Rule/ML Blended Score
3. Approval Center Modify (re-score) & Request Info (RISK_QUERY)
4. Three-Tier Kill Switch (Pause, Freeze, Hard Stop + Rollback)
5. Earned Autonomy Trust Scores
"""

from fastapi.testclient import TestClient
from app.main import app
from tests.operator_session import register_operator
from app.risk_engine.impact_analyzer import ImpactAnalyzer
from app.execution.shadow_ws import shadow_workspace


def test_import_graph_impact_analyzer_and_what_if():
    deps = ImpactAnalyzer.find_dependents("app/risk_engine/ast_parser.py", search_root="./app")
    assert any("policy.py" in d or "tools.py" in d for d in deps)

    with TestClient(app) as client:
        register_operator(client)
        sim = client.post(
            "/api/v1/governance/what-if",
            json={"operation": "write", "target_resource": "app/risk_engine/ast_parser.py", "mode": "devops"},
        )
        assert sim.status_code == 200
        body = sim.json()
        assert "rule_score" in body and "ml_score" in body
        assert "what_will_change" in body["what_if_preview"]
        assert "failure_recovery_plan" in body["what_if_preview"]

        trust = client.get("/api/v1/governance/trust-scores")
        assert trust.status_code == 200
        assert len(trust.json()["trust_records"]) >= 3


def test_approval_request_info_modify_and_kill_switch():
    with TestClient(app) as client:
        register_operator(client)
        # business_ops / it_admin workflows include a write/delete step that triggers approval or high risk
        wf = client.post(
            "/api/v1/workflows",
            json={"mode": "it_admin", "goal": "System audit and maintenance"},
        )
        assert wf.status_code == 200
        wid = wf.json()["workflow_id"]

        # Step until awaiting_approval
        paused_step = None
        for _ in range(5):
            r = client.post(f"/api/v1/workflows/{wid}/step")
            assert r.status_code == 200
            if r.json().get("status") == "awaiting_approval":
                paused_step = r.json()
                break

        if paused_step:
            # 1. Request Info keeps workflow paused and returns RISK_QUERY answer
            info = client.post(
                f"/api/v1/approvals/{wid}/decide",
                json={"decision": "request_info", "question": "What happens if this fails?"},
            )
            assert info.status_code == 200
            assert info.json()["status"] == "awaiting_approval"
            assert "RISK_QUERY" in info.json()["answer"]

            # 2. Modify narrows target & operation -> re-scores lower
            mod = client.post(
                f"/api/v1/approvals/{wid}/decide",
                json={
                    "decision": "modified",
                    "modified_target": "docs/readme.md",
                    "modified_operation": "read",
                },
            )
            assert mod.status_code == 200
            assert mod.json()["re_scored"] is True
            assert mod.json()["new_risk_level"] == "LOW"

        # 3. Three-Tier Kill Switch verification
        t1 = client.post(f"/api/v1/workflows/{wid}/kill-switch", json={"tier": "tier_1_pause"})
        assert t1.status_code == 200 and t1.json()["status"] == "paused"

        t2 = client.post(f"/api/v1/workflows/{wid}/kill-switch", json={"tier": "tier_2_freeze"})
        assert t2.status_code == 200 and t2.json()["status"] == "frozen"

        shadow_workspace.stage_file_write("temp_kill_test.txt", "temp", workflow_id=wid)
        t3 = client.post(f"/api/v1/workflows/{wid}/kill-switch", json={"tier": "tier_3_hard_stop"})
        assert t3.status_code == 200 and t3.json()["status"] == "stopped"
        assert shadow_workspace.list_staged_diffs(workflow_id=wid) == []
