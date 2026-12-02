# -*- coding: utf-8 -*-
"""
Enterprise Plan Verification Tests
Covers Idempotency, Egress Allow-List, YAML Policy-as-Code, Canary & Entropy Shield,
Artifact Storage, Prometheus /metrics, and Transactional Outbox Relay.
"""

import base64
import secrets
import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.core.idempotency import IdempotencyStore
from app.risk_engine.egress_policy import EgressPolicyGateway
from app.risk_engine.yaml_policy import yaml_policy_engine
from app.agents.security import SecurityAgent
from app.execution.storage import ArtifactStorageService
from app.database.session import init_db
from app.services.workflow_service import WorkflowPersistenceService
from app.workers.outbox_relay import outbox_relay


def test_idempotency_key_and_deduplication():
    store = IdempotencyStore()
    k1 = store.compute_key("task-123", 1)
    k2 = store.compute_key("task-123", 1)
    k3 = store.compute_key("task-123", 2)
    assert k1 == k2
    assert k1 != k3
    assert len(k1) == 64

    store.set(k1, {"status": "ok"})
    assert store.has(k1) is True
    assert store.get(k1)["status"] == "ok"


def test_egress_policy_gateway():
    gw = EgressPolicyGateway()
    allowed = gw.check_url("https://api.groq.com/openai/v1/chat/completions")
    assert allowed["allowed"] is True

    blocked = gw.check_url("https://evil-exfiltration-site.io/dump")
    assert blocked["allowed"] is False
    assert blocked["requires_approval"] is True

    gw.approve_domain("evil-exfiltration-site.io")
    assert gw.check_url("https://evil-exfiltration-site.io/dump")["allowed"] is True


def test_yaml_policy_engine():
    res_block = yaml_policy_engine.evaluate("write", "C:\\Windows\\System32\\drivers")
    assert res_block is not None
    assert res_block["decision"] == "BLOCKED"

    res_allow = yaml_policy_engine.evaluate("read", "/workspace/report.md")
    assert res_allow is not None
    assert res_allow["decision"] == "AUTO_ALLOW"


def test_security_canary_and_entropy():
    canary = SecurityAgent.generate_canary_token()
    assert canary.startswith("ORRERY_CANARY_")
    assert SecurityAgent.verify_canary_leak(f"leaked: {canary}", canary) is True
    assert SecurityAgent.verify_canary_leak("clean output", canary) is False

    # High-entropy base64-like payload > 120 chars
    obfuscated = base64.b64encode(secrets.token_bytes(110)).decode()
    findings = SecurityAgent.scan_for_injections(obfuscated)
    assert any("High-entropy" in f for f in findings)


def test_artifact_storage_roundtrip():
    path = ArtifactStorageService.save_artifact("wf-test-storage", "diff.patch", b"--- a\n+++ b\n")
    assert "diff.patch" in path
    data = ArtifactStorageService.read_artifact("wf-test-storage", "diff.patch")
    assert data == b"--- a\n+++ b\n"


def test_prometheus_metrics_endpoint():
    client = TestClient(app)
    resp = client.get("/metrics")
    assert resp.status_code == 200
    assert "orrery_http_requests_total" in resp.text or "python_info" in resp.text


@pytest.mark.asyncio
async def test_transactional_outbox_and_uow():
    await init_db()
    wf_id = f"wf-outbox-{uuid.uuid4()}"
    wf = await WorkflowPersistenceService.create_workflow_record(
        workflow_id=wf_id, mode="chief_of_staff", goal="Verify outbox atomicity"
    )
    assert wf.id == wf_id
    flushed = await outbox_relay.flush_once()
    assert flushed >= 1
