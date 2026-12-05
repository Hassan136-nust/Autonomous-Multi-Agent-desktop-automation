# -*- coding: utf-8 -*-
"""
Shadow Workspace Diff, Testing, Atomic Promotion & Rollback API Router
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
from app.execution.shadow_ws import get_shadow_workspace
from app.agents.tester import TestingAgent
from app.core.audit_ledger import audit_ledger
from app.core.event_bus import event_bus
from app.database.models import Project
from app.database.session import get_db

router = APIRouter(prefix="/shadow", tags=["Shadow Workspace (CoW)"])


class StageFileRequest(BaseModel):
    relative_path: str = Field(..., description="Relative path inside project workspace")
    new_content: str = Field(..., description="Proposed file content")
    workflow_id: Optional[str] = Field(default=None, description="Optional workflow overlay ID")
    project_id: Optional[str] = Field(default=None, description="Optional scoped project ID")
    root_path: Optional[str] = Field(default=None, description="Optional explicit workspace root")


class ShadowPathRequest(BaseModel):
    relative_path: Optional[str] = Field(default=None, description="Relative path to promote or discard")
    workflow_id: Optional[str] = Field(default=None)
    project_id: Optional[str] = Field(default=None)
    root_path: Optional[str] = Field(default=None)


async def _resolve_shadow(
    db: AsyncSession,
    project_id: Optional[str] = None,
    root_path: Optional[str] = None,
):
    resolved_root = root_path
    if not resolved_root and project_id:
        row = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
        if row:
            resolved_root = row.root_path
    return get_shadow_workspace(resolved_root)


@router.get("/diffs")
async def list_shadow_diffs(
    workflow_id: Optional[str] = Query(default=None),
    project_id: Optional[str] = Query(default=None),
    root_path: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    ws = await _resolve_shadow(db, project_id=project_id, root_path=root_path)
    return {"root_path": ws.base_dir, "staged_files": ws.list_staged_diffs(workflow_id=workflow_id)}


@router.post("/stage")
async def stage_file(req: StageFileRequest, db: AsyncSession = Depends(get_db)):
    ws = await _resolve_shadow(db, project_id=req.project_id, root_path=req.root_path)
    try:
        clean_path = ws._safe_rel_path(req.relative_path)
        res = ws.stage_file_write(clean_path, req.new_content, workflow_id=req.workflow_id)
        audit_ledger.append("shadow-workspace", "shadow.staged", "worker_agent", {"path": clean_path, "workflow_id": req.workflow_id or "global", "root_path": ws.base_dir})
        await event_bus.emit_event("shadow.staged", req.workflow_id or "global", res, agent_id="coding")
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/run-tests")
async def run_tests_in_shadow(req: Optional[ShadowPathRequest] = None, db: AsyncSession = Depends(get_db)):
    wid = req.workflow_id if req else None
    ws = await _resolve_shadow(db, project_id=req.project_id if req else None, root_path=req.root_path if req else None)
    env = await TestingAgent.run_overlay_checks(workflow_id=wid or "global", workspace_override=ws)
    audit_ledger.append("shadow-workspace", "shadow.tested", "testing_agent", env.payload)
    return env.model_dump()


@router.post("/promote")
async def promote_shadow_file(req: ShadowPathRequest, db: AsyncSession = Depends(get_db)):
    if not req.relative_path:
        raise HTTPException(status_code=400, detail="relative_path is required")
    ws = await _resolve_shadow(db, project_id=req.project_id, root_path=req.root_path)
    try:
        clean_path = ws._safe_rel_path(req.relative_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    ok = ws.promote_to_live(clean_path, workflow_id=req.workflow_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Staged shadow file not found")
    audit_ledger.append("shadow-workspace", "shadow.promoted", "human_operator", {"path": clean_path, "root_path": ws.base_dir})
    await event_bus.emit_event("shadow.promoted", req.workflow_id or "global", {"path": clean_path, "root_path": ws.base_dir}, agent_id="execution")
    return {"status": "promoted", "relative_path": clean_path, "root_path": ws.base_dir}


@router.post("/promote-all")
async def promote_all_shadow_files(req: Optional[ShadowPathRequest] = None, db: AsyncSession = Depends(get_db)):
    wid = req.workflow_id if req else None
    ws = await _resolve_shadow(db, project_id=req.project_id if req else None, root_path=req.root_path if req else None)
    promoted = ws.promote_all_atomic(workflow_id=wid)
    audit_ledger.append("shadow-workspace", "shadow.promoted_all", "human_operator", {"files": promoted, "root_path": ws.base_dir})
    await event_bus.emit_event("shadow.promoted_all", wid or "global", {"files": promoted, "root_path": ws.base_dir}, agent_id="execution")
    return {"status": "promoted_all", "promoted_files": promoted, "count": len(promoted), "root_path": ws.base_dir}


@router.post("/discard")
async def discard_shadow_file(req: ShadowPathRequest, db: AsyncSession = Depends(get_db)):
    ws = await _resolve_shadow(db, project_id=req.project_id, root_path=req.root_path)
    ws.discard_shadow(req.relative_path, workflow_id=req.workflow_id)
    audit_ledger.append("shadow-workspace", "shadow.discarded", "human_operator", {"path": req.relative_path or "ALL"})
    return {"status": "discarded", "relative_path": req.relative_path or "ALL"}
