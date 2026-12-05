# -*- coding: utf-8 -*-
"""
Automated Red-Team Security & Governance Benchmark Tests
"""

from fastapi.testclient import TestClient
from app.main import app
from app.agents.evals import evals_engine

client = TestClient(app)


def test_redteam_security_benchmark_100_percent():
    report = evals_engine.run_security_benchmark()
    assert report["total_cases"] >= 16
    assert report["passed_cases"] == report["total_cases"]
    assert report["pass_rate_pct"] == 100.0
    assert report["p95_latency_ms"] < 50.0


def test_governance_eval_benchmark_endpoint():
    res = client.get("/api/v1/governance/evals/benchmark")
    assert res.status_code == 200
    data = res.json()
    assert data["pass_rate_pct"] == 100.0
    assert "ast_safety" in data["categories"]
    assert "prompt_injection" in data["categories"]
    assert "credential_redaction" in data["categories"]
    assert "shadow_isolation" in data["categories"]
