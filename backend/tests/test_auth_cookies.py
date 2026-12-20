# -*- coding: utf-8 -*-
"""
Integration tests for revocable browser sessions.
"""

import uuid
from datetime import timedelta
from app.core import browser_sessions
from fastapi.testclient import TestClient
from app.main import app
from app.core.browser_sessions import COOKIE
from app.config import settings


def test_register_login_me_and_logout_httponly_cookies():
    with TestClient(app) as client:
        unique_email = f"op_{uuid.uuid4().hex[:8]}@orrery.ai"
        password = "StrongPassword123!"

        # 1. Register a user
        reg = client.post("/api/v1/auth/register", json={
            "email": unique_email,
            "password": password,
            "organization_name": "Gravitas Test Org",
        })
        assert reg.status_code == 200
        assert reg.json()["authenticated"] is True
        token = reg.cookies[COOKIE]
        assert token not in reg.text
        header = reg.headers["set-cookie"].lower()
        assert "httponly" in header and "samesite=lax" in header and "path=/" in header
        assert "max-age=" in header
        assert "refresh_token" not in reg.cookies

        # 2. Verify /me works via HttpOnly cookie
        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert me.json()["user"]["email"] == unique_email

        # 3. Logout clears cookies
        out = client.post("/api/v1/auth/logout")
        assert out.status_code == 200
        assert out.json()["authenticated"] is False
        assert COOKIE not in client.cookies
        assert client.get("/api/v1/auth/me").status_code == 401
        assert client.post("/api/v1/auth/logout").status_code == 200
        client.cookies.set(COOKIE, token)
        for path in ("auth/me", "github/status", "email-triage/status"):
            assert client.get("/api/v1/" + path).status_code == 401
        client.cookies.clear()

        # 4. Wrong password rejected with 401
        bad_login = client.post("/api/v1/auth/login", json={
            "email": unique_email,
            "password": "WrongPassword999",
        })
        assert bad_login.status_code == 401

        # 5. Valid login re-issues HttpOnly cookies
        good_login = client.post("/api/v1/auth/login", json={
            "email": unique_email,
            "password": password,
        })
        assert good_login.status_code == 200
        assert good_login.cookies[COOKIE] != token
        assert "httponly" in good_login.headers["set-cookie"].lower()
        assert good_login.cookies[COOKIE] not in good_login.text
        assert client.get("/api/v1/auth/me").status_code == 200
        assert client.post("/api/v1/auth/logout", headers={"Origin": "https://other.example"}).status_code == 403
        assert client.get("/api/v1/auth/me").status_code == 200


def test_production_session_rotation_and_isolated_logout(monkeypatch):
    monkeypatch.setattr(settings, "APP_ENV", "production")
    credentials = {"email": f"{uuid.uuid4().hex}@example.org", "password": uuid.uuid4().hex}
    with TestClient(app, base_url="https://testserver") as client:
        first = client.post("/api/v1/auth/register", json=credentials)
        assert "secure" in first.headers["set-cookie"].lower()
        old = client.cookies[COOKIE]
        rotated = client.post("/api/v1/auth/login", json=credentials).cookies[COOKIE]
        assert rotated != old
        client.cookies.clear()
        client.cookies.set(COOKIE, old)
        assert client.get("/api/v1/auth/me").status_code == 401
        client.cookies.clear()
        client.post("/api/v1/auth/login", json=credentials).raise_for_status()
        client.post("/api/v1/auth/logout").raise_for_status()
        client.cookies.set(COOKIE, rotated)
        assert client.get("/api/v1/auth/me").status_code == 200


def test_session_renews_across_browser_restarts_until_logout(monkeypatch):
    monkeypatch.setattr(settings, "BROWSER_SESSION_DAYS", 365)
    now = browser_sessions.utc_now_naive()
    monkeypatch.setattr(browser_sessions, "utc_now_naive", lambda: now)
    with TestClient(app) as client:
        result = client.post("/api/v1/auth/register", json={
            "email": f"{uuid.uuid4().hex}@example.org", "password": uuid.uuid4().hex,
        })
        result.raise_for_status()
        token = client.cookies[COOKIE]
        assert "Max-Age=31536000" in result.headers["set-cookie"]
        client.cookies.jar.clear_session_cookies()
        now += timedelta(hours=2)
        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert "set-cookie" not in me.headers
        now += timedelta(days=300)
        renewed = client.get("/api/v1/auth/me")
        assert renewed.status_code == 200
        assert "Max-Age=31536000" in renewed.headers["set-cookie"]
        assert "HttpOnly" in renewed.headers["set-cookie"]
        now += timedelta(days=120)
        assert client.get("/api/v1/auth/me").status_code == 200
        client.post("/api/v1/auth/logout").raise_for_status()
        client.cookies.set(COOKIE, token)
        assert client.get("/api/v1/auth/me").status_code == 401


def test_expired_cookie_and_legacy_tokens_cannot_authenticate(monkeypatch):
    with TestClient(app) as client:
        result = client.post("/api/v1/auth/register", json={
            "email": f"{uuid.uuid4().hex}@example.org", "password": uuid.uuid4().hex,
        })
        result.raise_for_status()
        future = browser_sessions.utc_now_naive() + timedelta(days=401)
        monkeypatch.setattr(browser_sessions, "utc_now_naive", lambda: future)
        token = result.headers["set-cookie"].split(";", 1)[0].split("=", 1)[1]
        client.cookies.clear()
        client.cookies.set(COOKIE, token)
        assert client.get("/api/v1/auth/me").status_code == 401
        client.cookies.clear()
        client.cookies.set("access_token", "old")
        client.cookies.set("refresh_token", "old")
        assert client.get("/api/v1/auth/me").status_code == 401
        out = client.post("/api/v1/auth/logout")
        deleted = out.headers.get_list("set-cookie")
        for key in (COOKIE, "access_token", "refresh_token"):
            assert any(value.startswith(key + "=") and "Max-Age=0" in value for value in deleted)

