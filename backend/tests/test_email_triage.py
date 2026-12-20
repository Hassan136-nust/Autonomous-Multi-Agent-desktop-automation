# -*- coding: utf-8 -*-
import os
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.mail_profiles import mail_profile_store


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(mail_profile_store, "store_path", str(tmp_path / "profiles.json"))
    with TestClient(app) as actor:
        actor.post("/api/v1/auth/register", json={
            "email": f"{uuid4().hex}@example.org", "password": uuid4().hex,
        }).raise_for_status()
        yield actor


def test_email_triage_end_to_end_hitl_flow(client):
    # 1. Run inbox triage (demo inbox)
    res = client.post(
        "/api/v1/email-triage/run",
        json={"source_mode": "demo", "tone": "professional"},
    )
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["status"] == "awaiting_approval"
    assert len(data["briefing_bullets"]) == 5
    assert data["counts"]["Urgent"] >= 1
    assert data["counts"]["Client"] >= 1
    assert data["counts"]["Invoice"] >= 1
    assert data["counts"]["Spam"] >= 1
    assert data["injections_blocked"] >= 1
    assert data["risk_verdict"]["requires_approval"] is True
    assert data["cost_governor"]["tokens_saved"] > 0
    assert len(data["drafts"]) >= 2

    run_id = data["run_id"]
    first_draft = data["drafts"][0]
    second_draft = data["drafts"][1]

    # 2. Modify first draft tone & body before approval
    mod_res = client.post(
        f"/api/v1/email-triage/runs/{run_id}/drafts/{first_draft['draft_id']}/modify",
        json={"tone": "concise", "body": "Hi, confirmed for 1:30 PM today. Best, Hassan"},
    )
    assert mod_res.status_code == 200, mod_res.text
    modified = mod_res.json()["draft"]
    assert modified["tone"] == "concise"
    assert "confirmed for 1:30 PM" in modified["body"]

    # 3. Approve first draft -> writes sandbox outbox receipt
    app_res = client.post(
        f"/api/v1/email-triage/runs/{run_id}/drafts/{first_draft['draft_id']}/decide",
        json={"decision": "approved", "reason": "Verified reply"},
    )
    assert app_res.status_code == 200, app_res.text
    app_data = app_res.json()
    assert app_data["draft"]["status"] == "sent"
    assert app_data["draft"]["delivery_mode"] == "sandbox_outbox"
    assert os.path.exists(app_data["draft"]["receipt_path"])

    # 4. Reject remaining drafts -> external send blocked & workflow completes
    for d in data["drafts"][1:]:
        rej_res = client.post(
            f"/api/v1/email-triage/runs/{run_id}/drafts/{d['draft_id']}/decide",
            json={"decision": "rejected", "reason": "Will reply manually"},
        )
        assert rej_res.status_code == 200, rej_res.text
        assert rej_res.json()["draft"]["status"] == "rejected"

    status_res = client.get("/api/v1/email-triage/status")
    assert status_res.status_code == 200
    assert status_res.json()["latest_run"]["status"] == "completed"


def test_email_triage_schedule_configuration(client):
    client.post("/api/v1/email-triage/mail-config", json={
        "email": "schedule@example.org", "app_password": uuid4().hex,
    }).raise_for_status()
    res_9am = client.post(
        "/api/v1/email-triage/schedule",
        json={"enabled": True, "schedule_type": "daily_9am", "source_mode": "demo", "tone": "professional"},
    )
    assert res_9am.status_code == 200, res_9am.text
    s1 = res_9am.json()
    assert s1["enabled"] is True
    assert s1["schedule_type"] == "daily_9am"
    assert s1["next_run_at"] is not None

    res_2h = client.post(
        "/api/v1/email-triage/schedule",
        json={"enabled": True, "schedule_type": "every_2h", "source_mode": "demo", "tone": "concise"},
    )
    assert res_2h.status_code == 200, res_2h.text
    assert res_2h.json()["schedule_type"] == "every_2h"

    res_custom = client.post(
        "/api/v1/email-triage/schedule",
        json={
            "enabled": True,
            "schedule_type": "custom_time",
            "custom_time": "14:30",
            "source_mode": "imap",
            "tone": "professional",
        },
    )
    assert res_custom.status_code == 200, res_custom.text
    assert res_custom.json()["schedule_type"] == "custom_time"
    assert res_custom.json()["custom_time"] == "14:30"
    assert res_custom.json()["next_run_at"] is not None

    status_res = client.get("/api/v1/email-triage/status")
    assert status_res.status_code == 200
    mail_cfg = status_res.json()["mail_config"]
    assert mail_cfg["smtp_configured"] is True
    assert mail_cfg["imap_configured"] is True
    assert "password" not in mail_cfg
    assert "smtp_pass" not in mail_cfg

    res_manual = client.post(
        "/api/v1/email-triage/schedule",
        json={"enabled": False, "schedule_type": "manual"},
    )
    assert res_manual.status_code == 200
    assert res_manual.json()["enabled"] is False
    assert res_manual.json()["next_run_at"] is None


def test_per_user_mail_profile_save_persist_and_edit(client):
    alice = {"email": f"{uuid4().hex}@example.org", "password": uuid4().hex}
    bob = {"email": f"{uuid4().hex}@example.org", "password": uuid4().hex}
    client.post("/api/v1/auth/register", json=alice).raise_for_status()
    s0 = client.get("/api/v1/email-triage/status").json()["mail_config"]
    assert s0["owner_key"] == alice["email"]
    assert s0["imap_configured"] is False

    # 2. Alice saves her email + App Password
    save_res = client.post(
        "/api/v1/email-triage/mail-config",
        json={
            "email": "alice.work@gmail.com",
            "app_password": "abcd efgh ijkl mnop",
            "from_name": "Alice Work",
            "imap_host": "imap.gmail.com",
            "smtp_host": "smtp.gmail.com",
        },
    )
    assert save_res.status_code == 200, save_res.text
    saved = save_res.json()["mail_config"]
    assert saved["configured_email"] == "alice.work@gmail.com"
    assert saved["has_password"] is True
    assert "abcdefghijklmnop" not in str(saved)

    # 3. Bob logs in -> Bob does NOT see Alice's email
    client.post("/api/v1/auth/register", json=bob).raise_for_status()
    bob_status = client.get("/api/v1/email-triage/status").json()["mail_config"]
    assert bob_status["owner_key"] == bob["email"]
    assert bob_status["imap_configured"] is False

    # 4. Alice logs back in -> her saved config persists and can be edited without re-entering password
    client.post("/api/v1/auth/login", json=alice).raise_for_status()
    alice_back = client.get("/api/v1/email-triage/status").json()["mail_config"]
    assert alice_back["configured_email"] == "alice.work@gmail.com"
    assert alice_back["from_name"] == "Alice Work"

    edit_res = client.post(
        "/api/v1/email-triage/mail-config",
        json={
            "email": "alice.work@gmail.com",
            "from_name": "Alice Exec",
            "imap_host": "imap.gmail.com",
            "smtp_host": "smtp.gmail.com",
        },
    )
    assert edit_res.status_code == 200, edit_res.text
    assert edit_res.json()["mail_config"]["from_name"] == "Alice Exec"
    assert edit_res.json()["mail_config"]["has_password"] is True

    # 5. Cleanup Alice's profile
    del_res = client.delete("/api/v1/email-triage/mail-config")
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
    client.cookies.clear()

