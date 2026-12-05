# -*- coding: utf-8 -*-
"""
Workflows & Multi-Agent Swarm API Router
"""

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional
from app.agents.orchestrator import chief_of_staff
from app.agents.react_agent import run_react_workflow
from app.core.security import decode_jwt_token
from app.services.workflow_service import WorkflowPersistenceService
from app.observability.metrics import ACTIVE_WORKFLOWS, logger

router = APIRouter(prefix="/workflows", tags=["Workflows & Multi-Agent Execution"])


class CreateWorkflowRequest(BaseModel):
    mode: str = Field(
        default="chief_of_staff",
        description="Mode: chief_of_staff | business_ops | deep_research | it_admin | devops"
    )
    goal: str = Field(..., description="Natural language objective or executive task")
    project_id: Optional[str] = Field(default=None, description="Target scoped project ID")


class EmergencyStopRequest(BaseModel):
    reason: str = Field(default="Emergency stop triggered by human operator")


class UpdatePlanRequest(BaseModel):
    plan_dag: List[Dict[str, Any]]


class CollaborativeRunRequest(BaseModel):
    inject_bug_once: bool = False
    simulate_conflict: bool = False


class ResolveConflictRequest(BaseModel):
    chosen_proposal: str = Field(..., description="proposal_a | proposal_b")
    rationale: str = Field(default="")


class KillSwitchRequest(BaseModel):
    tier: str = Field(..., description="tier_1_pause | tier_2_freeze | tier_3_hard_stop")
    reason: str = Field(default="")


class WorkspaceFixRequest(BaseModel):
    target_file: Optional[str] = Field(default=None)
    require_clarification: bool = Field(default=False)
    user_input: Optional[str] = Field(default=None)


class ProvideInputRequest(BaseModel):
    answer: str = Field(..., min_length=1, description="Human clarification answer")
    selected_file: Optional[str] = Field(default=None)


@router.post("")
async def create_workflow(req: CreateWorkflowRequest, request: Request):
    valid_modes = ["chief_of_staff", "business_ops", "deep_research", "it_admin", "devops"]
    if req.mode not in valid_modes:
        raise HTTPException(status_code=400, detail=f"Invalid mode. Choose from: {valid_modes}")

    tenant_id: Optional[str] = None
    token = request.cookies.get("access_token")
    if token:
        payload = decode_jwt_token(token)
        if payload:
            tenant_id = payload.get("tenant_id")

    state = chief_of_staff.create_workflow(
        mode=req.mode,
        goal=req.goal,
        project_id=req.project_id,
        tenant_id=tenant_id,
    )
    ACTIVE_WORKFLOWS.inc()
    try:
        await WorkflowPersistenceService.create_workflow_record(
            workflow_id=state.workflow_id,
            mode=state.mode,
            goal=state.goal,
            project_id=state.project_id,
            tenant_id=state.tenant_id,
            checkpoint_state=state.model_dump(),
        )
    except Exception as exc:
        logger.warning("db_persist_skipped", workflow_id=state.workflow_id, reason=str(exc))

    return {
        "workflow_id": state.workflow_id,
        "project_id": state.project_id,
        "mode": state.mode,
        "goal": state.goal,
        "status": state.status,
        "total_steps": state.total_steps,
        "plan_dag": state.plan_dag
    }


@router.get("")
async def list_workflows():
    """List active workflows persisted in the database."""
    try:
        rows = await WorkflowPersistenceService.list_active_workflows()
        return {
            "workflows": [
                {
                    "id": w.id,
                    "mode": w.mode,
                    "goal": w.goal,
                    "status": w.status,
                    "project_id": w.project_id,
                }
                for w in rows
            ]
        }
    except Exception:
        return {"workflows": [w.model_dump() for w in chief_of_staff.active_workflows.values()]}


@router.post("/{workflow_id}/run-react")
async def run_workflow_react(workflow_id: str):
    """Execute a workflow goal using the real LangGraph ReAct + Groq tool-calling loop."""
    state = await chief_of_staff.get_or_hydrate_workflow(workflow_id)
    if not state:
        raise HTTPException(status_code=404, detail="Workflow not found")

    result = await run_react_workflow(workflow_id=workflow_id, goal=state.goal)
    state.status = "completed"
    state.artifacts["react_output"] = result
    ACTIVE_WORKFLOWS.dec()
    await chief_of_staff.persist_state(state)
    return result


@router.get("/active")
async def get_active_workflow_summary():
    """Returns the currently active / paused workflow for Desktop <-> Web synchronization."""
    active = await chief_of_staff.get_active_summary()
    return {"active_workflow": active}


@router.get("/{workflow_id}")
async def get_workflow(workflow_id: str):
    state = await chief_of_staff.get_or_hydrate_workflow(workflow_id)
    if not state:
        raise HTTPException(status_code=404, detail="Workflow not found")
    return state.model_dump()


@router.post("/{workflow_id}/step")
async def execute_workflow_step(workflow_id: str):
    state = await chief_of_staff.get_or_hydrate_workflow(workflow_id)
    if not state:
        raise HTTPException(status_code=400, detail="Workflow not found")
    result = await chief_of_staff.execute_step(workflow_id)
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    await chief_of_staff.persist_state(state)
    return result


@router.post("/{workflow_id}/stop")
async def emergency_stop_workflow(workflow_id: str, req: Optional[EmergencyStopRequest] = None):
    state = await chief_of_staff.get_or_hydrate_workflow(workflow_id)
    if not state:
        raise HTTPException(status_code=400, detail="Workflow not found")
    reason = req.reason if req else "Emergency stop triggered"
    result = await chief_of_staff.emergency_stop(workflow_id, reason)
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    await chief_of_staff.persist_state(state)
    return result


@router.put("/{workflow_id}/plan")
async def update_workflow_plan(workflow_id: str, req: UpdatePlanRequest):
    res = await chief_of_staff.update_plan(workflow_id, req.plan_dag)
    if "error" in res:
        raise HTTPException(status_code=404, detail=res["error"])
    return res


@router.post("/{workflow_id}/run-collaborative")
async def run_collaborative_workflow(
    workflow_id: str,
    req: Optional[CollaborativeRunRequest] = None,
):
    inject = req.inject_bug_once if req else False
    conflict = req.simulate_conflict if req else False
    res = await chief_of_staff.run_collaborative_cycle(
        workflow_id=workflow_id,
        inject_bug_once=inject,
        simulate_conflict=conflict,
    )
    if "error" in res:
        raise HTTPException(status_code=404, detail=res["error"])
    return res


@router.post("/{workflow_id}/resolve-conflict")
async def resolve_workflow_conflict(workflow_id: str, req: ResolveConflictRequest):
    if req.chosen_proposal not in ("proposal_a", "proposal_b"):
        raise HTTPException(status_code=400, detail="chosen_proposal must be proposal_a or proposal_b")
    res = await chief_of_staff.resolve_conflict(workflow_id, req.chosen_proposal, req.rationale)
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@router.get("/{workflow_id}/events")
async def get_workflow_events(workflow_id: str, event_type: Optional[str] = None):
    """Returns persisted chronological Section 10.3 events for Replay Theater."""
    from app.core.event_bus import event_bus
    events = await event_bus.fetch_events_for_workflow(workflow_id, event_type=event_type)
    return {"workflow_id": workflow_id, "count": len(events), "events": events}


@router.post("/{workflow_id}/kill-switch")
async def trigger_kill_switch(workflow_id: str, req: KillSwitchRequest):
    res = await chief_of_staff.apply_kill_switch(workflow_id, req.tier, req.reason)
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@router.post("/{workflow_id}/workspace-fix")
async def run_workspace_coding_fix(workflow_id: str, req: Optional[WorkspaceFixRequest] = None):
    """Runs Slice B workspace error scan, optional clarification prompt, and Shadow patch."""
    res = await chief_of_staff.run_workspace_fix(
        workflow_id=workflow_id,
        target_file=req.target_file if req else None,
        require_clarification=req.require_clarification if req else False,
        user_input=req.user_input if req else None,
    )
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res


@router.post("/{workflow_id}/provide-input")
async def provide_workflow_clarification(workflow_id: str, req: ProvideInputRequest):
    """Provides interactive user clarification and resumes CodingAgent Shadow fix."""
    res = await chief_of_staff.submit_user_input(
        workflow_id=workflow_id,
        answer=req.answer,
        selected_file=req.selected_file,
    )
    if "error" in res:
        raise HTTPException(status_code=400, detail=res["error"])
    return res
