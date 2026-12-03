# -*- coding: utf-8 -*-
"""
Integration Tests for Hardened PostgreSQL Auth + HttpOnly Cookies
"""

import uuid
from fastapi.testclient import TestClient
from app.main import app


def test_register_login_me_and_logout_httponly_cookies():
    with TestClient(app) as client:
        unique_email = f"op_{uuid.uuid4().hex[:8]}@orrery.ai"
        password = "StrongPassword123!"

        # 1. Register user in PostgreSQL
        reg = client.post("/api/v1/auth/register", json={
            "email": unique_email,
            "password": password,
            "organization_name": "Gravitas Test Org",
        })
        assert reg.status_code == 200
        assert reg.json()["authenticated"] is True
        assert "access_token" in reg.cookies
        assert "refresh_token" in reg.cookies

        # 2. Verify /me works via HttpOnly cookie
        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert me.json()["user"]["email"] == unique_email

        # 3. Logout clears cookies
        out = client.post("/api/v1/auth/logout")
        assert out.status_code == 200
        assert out.json()["authenticated"] is False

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
        assert "access_token" in good_login.cookies
