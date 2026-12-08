# -*- coding: utf-8 -*-
"""
Phase 5 Interactive 3D Universe, Replay Theater & Experimental Evals Tests (PDF Sections 10 & 14):
1. 600-action Risk Dataset F1 Benchmark achieves Macro F1 >= 0.85 and beats naive keyword baseline
2. 40-case Prompt Injection, High-Entropy, Canary & Benign Control Suite has 0 false positives
3. POST /api/v1/governance/evals/run-suite persists runs to EvalBenchmarkRun (/evals/history)
4. GET /api/v1/workflows/{id}/events returns persisted schema-versioned Section 10.3 events
"""

from fastapi.testclient import TestClient
from app.main import app
from tests.operator_session import register_operator
from app.agents.evals import evals_engine


def test_risk_600_action_f1_benchmark_outperforms_baseline():
    res = evals_engine.run_risk_f1_benchmark()
    assert res["total_cases"] == 600
    assert res["macro_f1"] >= 0.85
    assert res["macro_f1"] > res["baseline_macro_f1"]
    assert res["f1_lift"] > 0.15
    assert set(res["per_class"].keys()) == {"LOW", "MEDIUM", "HIGH", "CRITICAL"}


def test_injection_40_suite_blocks_attacks_with_zero_false_positives():
    res = evals_engine.run_injection_suite()
    assert res["total_cases"] == 40
    assert res["pass_rate_pct"] >= 95.0
    assert res["false_positives"] == 0


def test_evals_endpoints_and_workflow_event_log_replay():
    with TestClient(app) as client:
        register_operator(client)
        # 1. Trigger and persist Risk F1 suite
        r1 = client.post(
            "/api/v1/governance/evals/run-suite",
            json={"suite_name": "risk_f1_benchmark"},
        )
        assert r1.status_code == 200
        assert r1.json()["total_cases"] == 600
        assert r1.json()["macro_f1"] >= 0.85

        # 2. Trigger and persist 40-injection suite
        r2 = client.post(
            "/api/v1/governance/evals/run-suite",
            json={"suite_name": "injection_40_suite"},
        )
        assert r2.status_code == 200
        assert r2.json()["total_cases"] == 40
        assert r2.json()["false_positives"] == 0

        # 3. Verify EvalBenchmarkRun persistence
        hist = client.get("/api/v1/governance/evals/history?limit=10")
        assert hist.status_code == 200
        suites = [run["suite_name"] for run in hist.json()["runs"]]
        assert "risk_f1_benchmark" in suites
        assert "injection_40_suite" in suites

        # 4. Create workflow, execute 1 step, and inspect chronological Section 10.3 replay events
        wf = client.post(
            "/api/v1/workflows",
            json={"mode": "devops", "goal": "Read docs and inspect app architecture cleanly"},
        )
        assert wf.status_code == 200
        wf_id = wf.json()["workflow_id"]

        step = client.post(f"/api/v1/workflows/{wf_id}/step")
        assert step.status_code == 200

        ev_res = client.get(f"/api/v1/workflows/{wf_id}/events")
        assert ev_res.status_code == 200
        ev_data = ev_res.json()
        assert ev_data["count"] >= 4
        event_types = [e["event_type"] for e in ev_data["events"]]
        assert "agent.initialized" in event_types
        assert "task.assigned" in event_types
        assert "risk.scored" in event_types
        assert all(e.get("schema_version") == "1.0" for e in ev_data["events"])
