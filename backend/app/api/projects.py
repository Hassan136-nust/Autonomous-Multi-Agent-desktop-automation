# -*- coding: utf-8 -*-
"""
Projects & Scoped Workspace Registry API Router (Phase 1)
"""

import os
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_jwt_token
from app.database.models import Project
from app.database.session import get_db

router = APIRouter(prefix="/projects", tags=["Projects & Workspace Scoping"])


class CreateProjectRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    root_path: str = Field(default="./sandbox", max_length=500)
    repo_url: Optional[str] = Field(default=None, max_length=500)
    policy_profile: str = Field(default="default-zero-trust", max_length=100)
    allowed_commands: List[str] = Field(default_factory=lambda: ["pytest", "git status", "ls"])


def _extract_tenant_id(request: Request) -> Optional[str]:
    token = request.cookies.get("access_token")
    if not token:
        return None
    payload = decode_jwt_token(token)
    return payload.get("tenant_id") if payload else None


@router.get("")
async def list_projects(request: Request, db: AsyncSession = Depends(get_db)):
    tenant_id = _extract_tenant_id(request)
    rows = (
        await db.execute(select(Project).order_by(Project.created_at.desc()))
    ).scalars().all()

    if tenant_id:
        scoped = [p for p in rows if p.tenant_id in (tenant_id, None)]
    else:
        scoped = rows

    if not scoped:
        default_proj = Project(
            tenant_id=tenant_id,
            name="Default Sandbox Workspace",
            root_path="./sandbox",
            policy_profile="default-zero-trust",
            allowed_commands=["pytest", "git status", "ls"],
        )
        db.add(default_proj)
        await db.commit()
        await db.refresh(default_proj)
        scoped = [default_proj]

    return {
        "total": len(scoped),
        "projects": [
            {
                "id": p.id,
                "name": p.name,
                "root_path": p.root_path,
                "repo_url": p.repo_url,
                "policy_profile": p.policy_profile,
                "allowed_commands": p.allowed_commands or [],
                "tenant_id": p.tenant_id,
            }
            for p in scoped
        ],
    }


@router.post("")
async def create_project(
    req: CreateProjectRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    clean_root = req.root_path.strip() or "./sandbox"
    if ".." in clean_root.replace("\\", "/").split("/"):
        raise HTTPException(status_code=400, detail="Parent traversal '..' is not allowed in root_path")

    # Reject direct sensitive system directories across POSIX & Windows separators
    clean_posix = clean_root.replace("\\", "/").rstrip("/").lower() or "/"
    normalized = os.path.normpath(clean_root).lower().rstrip("\\/")
    forbidden = ("/", "\\", "c:", "c:\\windows", "/etc", "\\etc", "/root", "\\root", "c:/windows")
    if clean_posix in forbidden or normalized in forbidden or clean_posix.startswith("/etc/"):
        raise HTTPException(status_code=400, detail="System directories cannot be registered as project roots")

    tenant_id = _extract_tenant_id(request)
    proj = Project(
        tenant_id=tenant_id,
        name=req.name.strip(),
        root_path=clean_root,
        repo_url=req.repo_url.strip() if req.repo_url else None,
        policy_profile=req.policy_profile,
        allowed_commands=req.allowed_commands,
    )
    db.add(proj)
    await db.commit()
    await db.refresh(proj)

    return {
        "id": proj.id,
        "name": proj.name,
        "root_path": proj.root_path,
        "repo_url": proj.repo_url,
        "policy_profile": proj.policy_profile,
        "allowed_commands": proj.allowed_commands or [],
        "tenant_id": proj.tenant_id,
    }


@router.delete("/{project_id}")
async def delete_project(project_id: str, db: AsyncSession = Depends(get_db)):
    proj = (
        await db.execute(select(Project).where(Project.id == project_id))
    ).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    await db.delete(proj)
    await db.commit()
    return {"status": "deleted", "id": project_id}
