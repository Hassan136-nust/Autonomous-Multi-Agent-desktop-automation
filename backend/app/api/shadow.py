# -*- coding: utf-8 -*-
"""
Shadow Workspace Diff, Promotion & Rollback API Router
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional
from app.execution.shadow_ws import shadow_workspace
from app.core.audit_ledger import audit_ledger

router = APIRouter(prefix="/shadow", tags=["Shadow Workspace (CoW)"])


class StageFileRequest(BaseModel):
    relative_path: str = Field(..., description="Relative path inside sandbox")
    new_content: str = Field(..., description="Proposed file content")


class ShadowPathRequest(BaseModel):
    relative_path: Optional[str] = Field(default=None, description="Relative path to promote or discard")


@router.get("/diffs")
async def list_shadow_diffs():
    return {"staged_files": shadow_workspace.list_staged_diffs()}


@router.post("/stage")
async def stage_file(req: StageFileRequest):
    try:
        clean_path = shadow_workspace._safe_rel_path(req.relative_path)
        res = shadow_workspace.stage_file_write(clean_path, req.new_content)
        audit_ledger.append("shadow-workspace", "shadow.staged", "worker_agent", {"path": clean_path})
        return res
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/promote")
async def promote_shadow_file(req: ShadowPathRequest):
    if not req.relative_path:
        raise HTTPException(status_code=400, detail="relative_path is required")
    try:
        clean_path = shadow_workspace._safe_rel_path(req.relative_path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    ok = shadow_workspace.promote_to_live(clean_path)
    if not ok:
        raise HTTPException(status_code=404, detail="Staged shadow file not found")
    audit_ledger.append("shadow-workspace", "shadow.promoted", "human_operator", {"path": clean_path})
    return {"status": "promoted", "relative_path": clean_path}


@router.post("/discard")
async def discard_shadow_file(req: ShadowPathRequest):
    shadow_workspace.discard_shadow(req.relative_path)
    audit_ledger.append("shadow-workspace", "shadow.discarded", "human_operator", {"path": req.relative_path or "ALL"})
    return {"status": "discarded", "relative_path": req.relative_path or "ALL"}
