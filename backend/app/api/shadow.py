# -*- coding: utf-8 -*-
"""
Shadow Workspace Diff, Testing, Atomic Promotion & Rollback API Router
"""

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from typing import Optional
from app.execution.shadow_ws import shadow_workspace
from app.agents.tester import TestingAgent
from app.core.audit_ledger import audit_ledger

router = APIRouter(prefix="/shadow", tags=["Shadow Workspace (CoW)"])


class StageFileRequest(BaseModel):
    relative_path: str = Field(..., description="Relative path inside sandbox")
    new_content: str = Field(..., description="Proposed file content")
    workflow_id: Optional[str] = Field(default=None, description="Optional workflow overlay ID")


class ShadowPathRequest(BaseModel):
    relative_path: Optional[str] = Field(default=None, description="Relative path to promote or discard")
    workflow_id: Optional[str] = Field(default=None)


@router.get("/diffs")
async def list_shadow_diffs(workflow_id: Optional[str] = Query(default=None)):
    return {"staged_files": shadow_workspace.list_staged_diffs(workflow_id=workflow_id)}


@router.post("/stage")
async def stage_file(req: StageFileRequest):
    try:
        clean_path = shadow_workspace._safe_rel_path(req.relative_path)
        res = shadow_workspace.stage_file_write(clean_path, req.new_content, workflow_id=req.workflow_id)
        audit_ledger.append("shadow-workspace", "shadow.staged", "worker_agent", {"path": clean_path, "workflow_id": req.workflow_id or "global"})
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/run-tests")
async def run_tests_in_shadow(req: Optional[ShadowPathRequest] = None):
    wid = req.workflow_id if req else None
    env = await TestingAgent.run_overlay_checks(workflow_id=wid or "global")
    audit_ledger.append("shadow-workspace", "shadow.tested", "testing_agent", env.payload)
    return env.model_dump()


@router.post("/promote")
async def promote_shadow_file(req: ShadowPathRequest):
    if not req.relative_path:
        raise HTTPException(status_code=400, detail="relative_path is required")
    try:
        clean_path = shadow_workspace._safe_rel_path(req.relative_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    ok = shadow_workspace.promote_to_live(clean_path, workflow_id=req.workflow_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Staged shadow file not found")
    audit_ledger.append("shadow-workspace", "shadow.promoted", "human_operator", {"path": clean_path})
    return {"status": "promoted", "relative_path": clean_path}


@router.post("/promote-all")
async def promote_all_shadow_files(req: Optional[ShadowPathRequest] = None):
    wid = req.workflow_id if req else None
    promoted = shadow_workspace.promote_all_atomic(workflow_id=wid)
    audit_ledger.append("shadow-workspace", "shadow.promoted_all", "human_operator", {"files": promoted})
    return {"status": "promoted_all", "promoted_files": promoted, "count": len(promoted)}


@router.post("/discard")
async def discard_shadow_file(req: ShadowPathRequest):
    shadow_workspace.discard_shadow(req.relative_path, workflow_id=req.workflow_id)
    audit_ledger.append("shadow-workspace", "shadow.discarded", "human_operator", {"path": req.relative_path or "ALL"})
    return {"status": "discarded", "relative_path": req.relative_path or "ALL"}
