# -*- coding: utf-8 -*-
"""
Automated Test Suite: Chief of Staff & Multi-Agent Swarm Orchestrator
"""

import pytest
from app.agents.orchestrator import ChiefOfStaffOrchestrator


@pytest.mark.asyncio
async def test_workflow_lifecycle_and_governance():
    orchestrator = ChiefOfStaffOrchestrator()

    # 1. Create Chief of Staff workflow
    state = orchestrator.create_workflow(
        mode="chief_of_staff",
        goal="Triage unread VIP emails and prepare daily executive agenda"
    )
    assert state.workflow_id is not None
    assert state.status == "planned"
    assert state.total_steps == 4

    wid = state.workflow_id

    # 2. Execute Step 1 (Research: Read calendar/inbox) -> Safe / Auto-Allowed
    res1 = await orchestrator.execute_step(wid)
    assert res1["current_step"] == 1

    # 3. Execute Step 2 (Worker: Write daily memo in workspace) -> Allowed
    res2 = await orchestrator.execute_step(wid)
    assert res2["current_step"] == 2

    # 4. Execute Step 3 (Security audit) -> Allowed
    res3 = await orchestrator.execute_step(wid)
    assert res3["current_step"] == 3

    # 5. Execute Step 4 (Deliver VIP email replies) -> High Risk -> PAUSES FOR APPROVAL
    res4 = await orchestrator.execute_step(wid)
    assert res4["status"] == "awaiting_approval"
    assert state.status == "awaiting_approval"
    assert state.pending_approval is not None
    assert state.pending_approval["risk_score"] >= 50.0

    # 6. Human approves action
    approval_res = await orchestrator.decide_approval(wid, decision="approved", reason="Verified by operator")
    assert approval_res["status"] in ("executing", "completed")
    assert state.status == "completed"


@pytest.mark.asyncio
async def test_emergency_stop():
    orchestrator = ChiefOfStaffOrchestrator()
    state = orchestrator.create_workflow(mode="it_admin", goal="Clean disk caches")
    wid = state.workflow_id

    stop_res = await orchestrator.emergency_stop(wid, reason="Operator clicked emergency stop")
    assert stop_res["status"] == "stopped"
    assert state.status == "stopped"
