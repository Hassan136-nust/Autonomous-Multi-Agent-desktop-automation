# -*- coding: utf-8 -*-
"""
Integration Tests for Governance, Policy-as-Code & Egress Allow-List API
"""

from fastapi.testclient import TestClient
from app.main import app


def test_governance_policies_and_egress_allowlist():
    with TestClient(app) as client:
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
