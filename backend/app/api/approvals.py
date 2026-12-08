# -*- coding: utf-8 -*-
"""
Human-in-the-Loop Governance & Approvals API Router
"""

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import Dict, Any, List, Optional
from app.api.workflows import require_workflow_access
from app.api.auth import get_current_user
from app.agents.orchestrator import chief_of_staff

router = APIRouter(prefix="/approvals", tags=["Human-in-the-Loop Governance"])


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., description="Decision: approved | rejected | modified | request_info")
    reason: Optional[str] = Field(default="", description="Feedback or rejection rationale")
    approval_token: Optional[str] = Field(default=None, description="Cryptographic scoped authorization token")
    modified_target: Optional[str] = Field(default=None, description="Narrowed target resource for modified decision")
    modified_operation: Optional[str] = Field(default=None, description="Adjusted operation type for modified decision")
    question: Optional[str] = Field(default=None, description="Question for agent RISK_QUERY")
    approve_similar: bool = Field(default=False, description="Allow narrow-scope fatigue protection in workflow")


@router.get("/pending")
async def list_pending_approvals(session: dict = Depends(get_current_user)):
    tenant = session["user"]["tenant_id"]
    pending = []
    seen = set()
    for wid, state in chief_of_staff.active_workflows.items():
        if state.tenant_id == tenant and state.status == "awaiting_approval" and state.pending_approval:
            seen.add(wid)
            pending.append({
                "workflow_id": wid,
                "goal": state.goal,
                "mode": state.mode,
                "pending_action": state.pending_approval
            })
    try:
        from app.services.workflow_service import WorkflowPersistenceService
        db_rows = await WorkflowPersistenceService.list_pending_approval_workflows()
        for row in db_rows:
            if row.tenant_id != tenant or row.id in seen:
                continue
            state = await chief_of_staff.get_or_hydrate_workflow(row.id)
            if state and state.status == "awaiting_approval" and state.pending_approval:
                pending.append({
                    "workflow_id": state.workflow_id,
                    "goal": state.goal,
                    "mode": state.mode,
                    "pending_action": state.pending_approval,
                })
    except Exception:
        pass
    return {"pending_count": len(pending), "approvals": pending}


@router.post("/{workflow_id}/decide")
async def decide_approval(workflow_id: str, req: ApprovalDecisionRequest, access=Depends(require_workflow_access)):
    if req.decision not in ("approved", "rejected", "modified", "request_info"):
        raise HTTPException(status_code=400, detail="Decision must be 'approved', 'rejected', 'modified', or 'request_info'")

    state = await chief_of_staff.get_or_hydrate_workflow(workflow_id)
    if not state:
        raise HTTPException(status_code=400, detail="Workflow not found")

    result = await chief_of_staff.decide_approval(
        workflow_id=workflow_id,
        decision=req.decision,
        reason=req.reason or "",
        modified_target=req.modified_target,
        modified_operation=req.modified_operation,
        question=req.question,
        approve_similar=req.approve_similar,
    )
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    await chief_of_staff.persist_state(state)
    return result
