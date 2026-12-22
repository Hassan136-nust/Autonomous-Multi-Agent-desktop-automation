# -*- coding: utf-8 -*-
"""
Phase 4 Hardened Execution & Threat-Model Tests (PDF Sections 9 & 13):
1. FilesystemService blocks .env/secret files and path traversal/symlinks
2. SafeTerminalRunner strips sensitive API/DB environment variables from child shells
3. BrowserDriver enforces SSRF private/metadata IP blocking and domain egress allowlist
4. CostGovernor enforces token ceiling and exposes /api/v1/governance/budgets
5. Ed25519 Companion Device pairing, fingerprint generation, listing, and revocation
"""

import os
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.execution.filesystem import FilesystemService
from app.execution.terminal import SafeTerminalRunner
from app.execution.browser_driver import BrowserDriver
from app.execution.shadow_ws import shadow_workspace
from app.agents.cost_governor import cost_governor


def test_filesystem_blocks_secrets_and_traversal():
    for secret_path in [".env", ".env.local", ".ssh/id_rsa", "secrets.json", "../backend/.env"]:
        with pytest.raises(PermissionError):
            FilesystemService.resolve_safe_path(shadow_workspace.base_dir, secret_path)


@pytest.mark.asyncio
async def test_terminal_strips_secrets_from_subprocess_env():
    os.environ["TEST_DUMMY_GROQ_KEY"] = "secret_value_should_not_leak"
    try:
        sanitized = SafeTerminalRunner.sanitized_env()
        assert "TEST_DUMMY_GROQ_KEY" not in sanitized
        assert "GROQ_API_KEY" not in sanitized
        assert "DATABASE_URL" not in sanitized
    finally:
        os.environ.pop("TEST_DUMMY_GROQ_KEY", None)


def test_browser_driver_blocks_ssrf_and_unlisted_egress():
    for bad_url in [
        "file:///etc/passwd",
        "http://169.254.169.254/latest/meta-data",
        "http://127.0.0.1:8000/api/v1/health",
        "http://10.0.0.5/internal",
    ]:
        with pytest.raises(ValueError):
            BrowserDriver.validate_url(bad_url)

    with pytest.raises(PermissionError):
        BrowserDriver.validate_url("https://unlisted-exfil-site.example.org/upload")


def test_cost_governor_and_companion_device_pairing_endpoints():
    budget = cost_governor.init_workflow("wf-cost-test", max_tokens=1000)
    assert budget["budget_exceeded"] is False
    over = cost_governor.record_usage("wf-cost-test", 1200)
    assert over["budget_exceeded"] is True

    with TestClient(app) as client:
        from tests.operator_session import register_operator
        assert client.get("/api/v1/auth/devices").status_code == 401
        register_operator(client)
        upd = client.post(
            "/api/v1/governance/budgets",
            json={"max_tokens": 15000, "max_duration_sec": 120, "model_tier_routing": True},
        )
        assert upd.status_code == 200
        assert upd.json()["max_tokens"] == 15000

        req_pair = client.post(
            "/api/v1/auth/pair/request",
            json={"user_id": "op-1", "device_name": "Test-Workstation"},
        )
        assert req_pair.status_code == 200
        code = req_pair.json()["pairing_code"]

        confirm = client.post(
            "/api/v1/auth/pair/confirm",
            json={"pairing_code": code, "public_key": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITestKeyMaterial"},
        )
        assert confirm.status_code == 200
        dev_id = confirm.json()["device"]["device_id"]
        assert confirm.json()["device"]["fingerprint"].startswith("ed25519:")

        devs = client.get("/api/v1/auth/devices")
        assert devs.status_code == 200
        assert any(d["device_id"] == dev_id for d in devs.json()["devices"])

        assert confirm.json()["device"]["user_id"] != "op-1"
        owner = dict(client.cookies)
        client.cookies.clear()
        register_operator(client)
        assert client.get("/api/v1/auth/devices").json()["devices"] == []
        assert client.post(f"/api/v1/auth/devices/{dev_id}/revoke").status_code == 404
        client.cookies.clear()
        client.cookies.update(owner)
        rev = client.post(f"/api/v1/auth/devices/{dev_id}/revoke")
        assert rev.status_code == 200
        assert rev.json()["status"] == "revoked"
