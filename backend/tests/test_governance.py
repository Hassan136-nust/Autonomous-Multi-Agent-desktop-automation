# -*- coding: utf-8 -*-
"""
Integration Tests for Governance, Policy-as-Code & Egress Allow-List API
"""

from fastapi.testclient import TestClient
from app.main import app
from tests.operator_session import register_operator


def test_governance_policies_and_egress_allowlist():
    with TestClient(app) as client:
        register_operator(client)
        # 1. List YAML policies
        pol = client.get("/api/v1/governance/policies")
        assert pol.status_code == 200
        assert len(pol.json()["rules"]) >= 3

        # 2. Reload YAML policies
        rel = client.post("/api/v1/governance/policies/reload")
        assert rel.status_code == 200
        assert rel.json()["status"] == "reloaded"

        # 3. Approve new egress domain & verify rejection of malformed domain
        bad = client.post("/api/v1/governance/egress/approve", json={"domain": "https://bad.com"})
        assert bad.status_code == 400

        ok = client.post("/api/v1/governance/egress/approve", json={"domain": "api.stripe.com"})
        assert ok.status_code == 200
        assert "api.stripe.com" in ok.json()["allowed_domains"]


def test_governance_blast_radius_endpoints():
    with TestClient(app) as client:
        register_operator(client)
        active = client.get("/api/v1/governance/blast-radius/active")
        assert active.status_code == 200
        data = active.json()
        assert "volumetric_radius" in data
        assert "nodes" in data
        assert len(data["nodes"]) >= 1

        custom = client.post(
            "/api/v1/governance/blast-radius",
            json={
                "target_resource": "auth/session.py",
                "risk_score": 78.0,
                "risk_level": "CRITICAL",
                "dependent_resources": ["api/auth.py", "tests/test_auth_cookies.py"],
            },
        )
        assert custom.status_code == 200
        c_data = custom.json()
        assert c_data["risk_level"] == "CRITICAL"
        assert c_data["total_impacted_nodes"] == 3
