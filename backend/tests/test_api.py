# -*- coding: utf-8 -*-
"""
Automated Test Suite: FastAPI REST & Gesture Endpoints
"""

import pytest
from uuid import uuid4
from app.database.session import init_db
from httpx import AsyncClient, ASGITransport
from app.main import app


@pytest.mark.asyncio
async def test_health_check_endpoint():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/api/v1/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert "predictive_risk_engine" in data["modules"]


@pytest.mark.asyncio
async def test_workflow_api_flow():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        await init_db()
        login = await client.post("/api/v1/auth/register", json={
            "email": f"{uuid4().hex}@example.org", "password": uuid4().hex,
        })
        login.raise_for_status()
        # 1. Create workflow
        create_res = await client.post("/api/v1/workflows", json={
            "mode": "business_ops",
            "goal": "Extract invoice details and input into corporate ERP"
        })
        assert create_res.status_code == 200
        wf_data = create_res.json()
        wid = wf_data["workflow_id"]
        assert wf_data["mode"] == "business_ops"

        # 2. Step workflow
        step_res = await client.post(f"/api/v1/workflows/{wid}/step")
        assert step_res.status_code == 200
        step_data = step_res.json()
        assert step_data["current_step"] == 1


@pytest.mark.asyncio
async def test_touchless_gesture_approval_api():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        await init_db()
        login = await client.post("/api/v1/auth/register", json={
            "email": f"{uuid4().hex}@example.org", "password": uuid4().hex,
        })
        login.raise_for_status()
        # 1. Create workflow
        create_res = await client.post("/api/v1/workflows", json={
            "mode": "chief_of_staff",
            "goal": "Send daily executive emails"
        })
        wid = create_res.json()["workflow_id"]

        # Step until awaiting approval (Step 4 is High Risk)
        for _ in range(4):
            await client.post(f"/api/v1/workflows/{wid}/step")

        # 2. Trigger touchless Thumbs-Up approval (dwell time >= 1.5s)
        gesture_res = await client.post("/api/v1/gestures/event", json={
            "workflow_id": wid,
            "gesture_type": "thumbs_up",
            "dwell_time_seconds": 1.6
        })
        assert gesture_res.status_code == 200
        assert gesture_res.json()["status"] == "approved_via_gesture"
