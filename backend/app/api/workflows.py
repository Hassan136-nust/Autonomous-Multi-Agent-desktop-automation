# -*- coding: utf-8 -*-
"""
Workflows & Multi-Agent Swarm API Router
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Dict, Any, Optional
from app.agents.orchestrator import chief_of_staff

router = APIRouter(prefix="/workflows", tags=["Workflows & Multi-Agent Execution"])


class CreateWorkflowRequest(BaseModel):
    mode: str = Field(
        default="chief_of_staff",
        description="Mode: chief_of_staff | business_ops | deep_research | it_admin | devops"
    )
    goal: str = Field(..., description="Natural language objective or executive task")


class EmergencyStopRequest(BaseModel):
    reason: str = Field(default="Emergency stop triggered by human operator")


@router.post("")
async def create_workflow(req: CreateWorkflowRequest):
    valid_modes = ["chief_of_staff", "business_ops", "deep_research", "it_admin", "devops"]
    if req.mode not in valid_modes:
        raise HTTPException(status_code=400, detail=f"Invalid mode. Choose from: {valid_modes}")

    state = chief_of_staff.create_workflow(mode=req.mode, goal=req.goal)
    return {
        "workflow_id": state.workflow_id,
        "mode": state.mode,
        "goal": state.goal,
        "status": state.status,
        "total_steps": state.total_steps,
        "plan_dag": state.plan_dag
    }


@router.get("/{workflow_id}")
async def get_workflow(workflow_id: str):
    state = chief_of_staff.active_workflows.get(workflow_id)
    if not state:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return state.model_dump()


@router.post("/{workflow_id}/step")
async def execute_workflow_step(workflow_id: str):
    result = await chief_of_staff.execute_step(workflow_id)
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    return result


@router.post("/{workflow_id}/stop")
async def emergency_stop_workflow(workflow_id: str, req: Optional[EmergencyStopRequest] = None):
    reason = req.reason if req else "Emergency stop triggered"
    result = await chief_of_staff.emergency_stop(workflow_id, reason)
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    return result
