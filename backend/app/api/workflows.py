# -*- coding: utf-8 -*-
"""
Workflows & Multi-Agent Swarm API Router
"""

import asyncio
from app.agents.llm import LLMFactory
from fastapi import APIRouter, HTTPException, Request, Depends
from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional
from app.agents.orchestrator import chief_of_staff
from app.agents.react_agent import ModelUnavailable, final_answer, run_react_workflow
from app.api.auth import get_current_user
from datetime import datetime, timedelta, timezone
import jwt
from app.config import settings
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from typing import Literal
from app.database.models import Project, Workflow, WorkflowDispatch
from app.database.session import get_db
from app.services.workflow_service import WorkflowPersistenceService
from app.observability.metrics import ACTIVE_WORKFLOWS, logger

async def require_workflow_access(request: Request):
    grant = request.headers.get("X-Orrery-Job")
    if grant:
        try:
            claims = jwt.decode(grant, settings.SECRET_KEY, algorithms=[settings.ALGORITHM],
                                audience="orrery-job", options={"require": ["exp", "workflow_id", "tenant_id"]})
        except jwt.InvalidTokenError:
            raise HTTPException(401, "Invalid job authorization")
        wid = request.path_params.get("workflow_id")
        if request.scope["route"].name != "dispatch_job" or claims["workflow_id"] != wid:
            raise HTTPException(403, "Job authorization does not cover this action")
        request.state.job_operation = claims.get("operation")
        tenant = claims["tenant_id"]
    else:
        session = await get_current_user(request)
        tenant = session["user"].get("tenant_id")
    if not tenant:
        raise HTTPException(403, "Tenant required")
    request.state.tenant_id = tenant
    wid = request.path_params.get("workflow_id")
    if wid:
        state = await chief_of_staff.get_or_hydrate_workflow(wid)
        if not state or state.tenant_id != tenant:
            raise HTTPException(404, "Workflow not found")


router = APIRouter(prefix="/workflows", tags=["Workflows & Multi-Agent Execution"], dependencies=[Depends(require_workflow_access)])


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


class PlanPreview(BaseModel):
    goal: str = Field(min_length=1, max_length=16000)


@router.post("/preview")
async def preview_plan(req: PlanPreview):
    """Draft suggestions without creating a workflow or binding execution tools."""
    if not req.goal.strip():
        raise HTTPException(422, "Enter a task first.")
    model = LLMFactory.get_chat_model()
    if model is None:
        raise HTTPException(503, "Configure Groq or Gemini to preview a plan.")
    try:
        message = await asyncio.wait_for(model.ainvoke([
            ("system", "Write a short numbered plan for this specific request in the user's language. "
             "Give concrete actions and the expected result. Mention missing inputs. "
             "Do not execute the task or claim to have performed actions."),
            ("human", req.goal.strip()),
        ]), timeout=45)
        plan = final_answer(message)
    except Exception:
        raise HTTPException(502, "Could not generate a plan. Check the model connection.")
    if not plan:
        raise HTTPException(502, "The model returned no plan. Try a shorter request.")
    return {"plan": plan}


@router.post("")
async def create_workflow(req: CreateWorkflowRequest, request: Request, db=Depends(get_db)):
    valid_modes = ["chief_of_staff", "business_ops", "deep_research", "it_admin", "devops"]
    if req.mode not in valid_modes:
        raise HTTPException(status_code=400, detail=f"Invalid mode. Choose from: {valid_modes}")

    tenant_id = request.state.tenant_id
    if req.project_id:
        project = await db.get(Project, req.project_id)
        if not project or project.tenant_id != tenant_id:
            raise HTTPException(404, "Project not found")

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
async def list_workflows(request: Request):
    """List active workflows persisted in the database."""
    try:
        rows = await WorkflowPersistenceService.list_active_workflows(tenant_id=request.state.tenant_id)
        return {
            "workflows": [
                {
                    "id": w.id,
                    "mode": w.mode,
                    "goal": w.goal,
                    "status": w.status,
                    "project_id": w.project_id,
                }
                for w in rows if w.tenant_id == request.state.tenant_id
            ]
        }
    except Exception:
        return {"workflows": [w.model_dump() for w in chief_of_staff.active_workflows.values() if w.tenant_id == request.state.tenant_id]}


@router.post("/{workflow_id}/job-grant")
async def issue_job_grant(workflow_id: str, request: Request, operation: Literal["run-react", "workspace-fix"] = "run-react"):
    token = jwt.encode({"aud": "orrery-job", "operation": operation, "tenant_id": request.state.tenant_id,
                        "workflow_id": workflow_id, "exp": datetime.now(timezone.utc) + timedelta(minutes=5)},
                       settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return {"grant": token}


@router.get("/{workflow_id}/dispatch")
async def get_dispatch(workflow_id: str, db=Depends(get_db)):
    receipt = await db.get(WorkflowDispatch, workflow_id)
    return {"result": receipt.result if receipt else None}


@router.post("/{workflow_id}/dispatch")
async def dispatch_job(workflow_id: str, request: Request, db=Depends(get_db)):
    operation = getattr(request.state, "job_operation", None)
    if operation not in {"run-react", "workspace-fix"}:
        raise HTTPException(403, "A scoped job grant is required")
    receipt = WorkflowDispatch(workflow_id=workflow_id, operation=operation)
    db.add(receipt)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        saved = await db.get(WorkflowDispatch, workflow_id)
        if saved and saved.operation == operation and saved.result is not None:
            return saved.result
        raise HTTPException(409, "Workflow has a previous dispatch without a matching completed receipt")
    if operation == "workspace-fix":
        result = await run_workspace_coding_fix(workflow_id)
    else:
        result = await run_workflow_react(workflow_id)
    receipt.result = result
    await db.commit()
    return result


@router.post("/{workflow_id}/run-react")
async def run_workflow_react(workflow_id: str):
    """Execute a workflow goal using the real LangGraph ReAct + Groq tool-calling loop."""
    state = await chief_of_staff.get_or_hydrate_workflow(workflow_id)
    if not state:
        raise HTTPException(status_code=404, detail="Workflow not found")

    try:
        result = await run_react_workflow(workflow_id=workflow_id, goal=state.goal)
    except ModelUnavailable as exc:
        result = {"status": "failed", "error": str(exc), "output": ""}
    except Exception as exc:
        logger.warning(f"Agent run failed ({type(exc).__name__})")
        result = {"status": "failed", "error": "The agent could not finish. Check the model connection and retry.", "output": ""}
    state.status = result["status"]
    state.artifacts["react_output"] = result
    ACTIVE_WORKFLOWS.dec()
    await chief_of_staff.persist_state(state)
    return result


@router.get("/active")
async def get_active_workflow_summary(request: Request):
    """Returns the currently active / paused workflow for Desktop <-> Web synchronization."""
    active = await chief_of_staff.get_active_summary(tenant_id=request.state.tenant_id)
    return {"active_workflow": active}


@router.get("/history")
async def workflow_history(request: Request, db=Depends(get_db)):
    """Recently finished goals, without checkpoints or tool output."""
    rows = await db.execute(
        select(Workflow.id, Workflow.project_id, Workflow.goal, Workflow.mode,
               Workflow.status, Workflow.updated_at)
        .where(Workflow.tenant_id == request.state.tenant_id,
               Workflow.status.in_(("completed", "failed", "stopped", "rejected", "cancelled")))
        .order_by(Workflow.updated_at.desc(), Workflow.id.desc())
        .limit(50)
    )
    return {"workflows": [dict(row) for row in rows.mappings()]}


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
