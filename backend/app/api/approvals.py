# -*- coding: utf-8 -*-
"""
Human-in-the-Loop Governance & Approvals API Router
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Dict, Any, List, Optional
from app.agents.orchestrator import chief_of_staff

router = APIRouter(prefix="/approvals", tags=["Human-in-the-Loop Governance"])


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., description="Decision: approved | rejected")
    reason: Optional[str] = Field(default="", description="Feedback or rejection rationale")
    approval_token: Optional[str] = Field(default=None, description="Cryptographic scoped authorization token")


@router.get("/pending")
async def list_pending_approvals():
    pending = []
    for wid, state in chief_of_staff.active_workflows.items():
        if state.status == "awaiting_approval" and state.pending_approval:
            pending.append({
                "workflow_id": wid,
                "goal": state.goal,
                "mode": state.mode,
                "pending_action": state.pending_approval
            })
    return {"pending_count": len(pending), "approvals": pending}


@router.post("/{workflow_id}/decide")
async def decide_approval(workflow_id: str, req: ApprovalDecisionRequest):
    if req.decision not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="Decision must be 'approved' or 'rejected'")

    result = await chief_of_staff.decide_approval(
        workflow_id=workflow_id,
        decision=req.decision,
        reason=req.reason
    )
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    return result
