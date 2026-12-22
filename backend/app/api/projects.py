# -*- coding: utf-8 -*-
"""
Projects & Scoped Workspace Registry API Router (Phase 1)
"""

import os
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit_ledger import audit_ledger
from app.core.event_bus import event_bus
from app.api.auth import get_current_user
from pathlib import Path
from app.config import settings
from app.database.models import Project, Tenant
from app.database.session import get_db
from app.execution.error_scanner import WorkspaceErrorScanner
from app.execution.filesystem import FilesystemService

async def require_project_access(request: Request, session: dict = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    tenant = session["user"]["tenant_id"]
    if not tenant:
        raise HTTPException(403, "Tenant required")
    request.state.tenant_id = tenant
    pid = request.path_params.get("project_id")
    if pid:
        project = await db.get(Project, pid)
        if project is None or project.tenant_id != tenant:
            raise HTTPException(404, "Project not found")


router = APIRouter(prefix="/projects", tags=["Projects & Workspace Scoping"], dependencies=[Depends(require_project_access)])
ACTIVE_PROJECT_STATE: Dict[str, str] = {}


class CreateProjectRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    root_path: str = Field(default="./sandbox", max_length=500)
    repo_url: Optional[str] = Field(default=None, max_length=500)
    policy_profile: str = Field(default="default-zero-trust", max_length=100)
    allowed_commands: List[str] = Field(default_factory=lambda: ["pytest", "git status", "ls"])


class ScanErrorsRequest(BaseModel):
    run_compilers: bool = Field(default=False, description="Also run pytest --collect-only / tsc --noEmit")


def _serialize_project(p: Project) -> Dict[str, object]:
    return {
        "id": p.id,
        "name": p.name,
        "root_path": p.root_path,
        "repo_url": p.repo_url,
        "policy_profile": p.policy_profile,
        "allowed_commands": p.allowed_commands or [],
        "tenant_id": p.tenant_id,
    }


def _extract_tenant_id(request: Request) -> Optional[str]:
    return request.state.tenant_id


@router.get("")
async def list_projects(request: Request, db: AsyncSession = Depends(get_db)):
    tenant_id = _extract_tenant_id(request)
    query = select(Project).where(Project.tenant_id == tenant_id).order_by(Project.created_at.desc())
    scoped = (await db.scalars(query)).all()
    if not scoped:
        # Dashboard and project selector can initialize the same account concurrently.
        await db.execute(select(Tenant.id).where(Tenant.id == tenant_id).with_for_update())
        scoped = (await db.scalars(query)).all()

    if not scoped:
        default_proj = Project(
            tenant_id=tenant_id,
            name="Default Sandbox Workspace",
            root_path=str(Path("./sandbox/tenants", tenant_id).resolve()),
            policy_profile="default-zero-trust",
            allowed_commands=["pytest", "git status", "ls"],
        )
        db.add(default_proj)
        await db.commit()
        await db.refresh(default_proj)
        scoped = [default_proj]

    default_root = Path("./sandbox/tenants", tenant_id).resolve()
    if any(Path(p.root_path).resolve() == default_root for p in scoped):
        default_root.mkdir(parents=True, exist_ok=True)
    if not ACTIVE_PROJECT_STATE.get(tenant_id) and scoped:
        ACTIVE_PROJECT_STATE[tenant_id] = scoped[0].id

    return {
        "total": len(scoped),
        "active_project_id": ACTIVE_PROJECT_STATE[tenant_id],
        "projects": [_serialize_project(p) for p in scoped],
    }


@router.get("/active")
async def get_active_project(request: Request, db: AsyncSession = Depends(get_db)):
    """Returns the currently active workspace project synced across Desktop & Web."""
    tenant_id = request.state.tenant_id
    active_id = ACTIVE_PROJECT_STATE.get(tenant_id)
    if active_id:
        row = (await db.execute(select(Project).where(Project.id == active_id))).scalar_one_or_none()
        if row:
            return {"active_project": _serialize_project(row)}
    listed = await list_projects(request, db)
    projs = listed.get("projects") or []
    first = projs[0] if projs else None
    if first:
        ACTIVE_PROJECT_STATE[tenant_id] = str(first["id"])
    return {"active_project": first}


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
    tenant_root = Path("./sandbox/tenants", tenant_id).resolve()
    root = Path(clean_root).resolve() if clean_root != "./sandbox" else tenant_root
    if settings.APP_ENV == "production" and not root.is_relative_to(tenant_root):
        raise HTTPException(403, "Choose a directory inside your tenant workspace")
    clean_root = str(root)
    existing = (
        await db.execute(select(Project).where(Project.root_path == clean_root, Project.tenant_id == tenant_id).limit(1))
    ).scalar_one_or_none()
    if existing and existing.tenant_id in (tenant_id, None):
        ACTIVE_PROJECT_STATE[tenant_id] = existing.id
        data = _serialize_project(existing)
        await event_bus.emit_event("project.activated", "global", data, agent_id="desktop_companion", tenant_id=request.state.tenant_id)
        return data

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

    ACTIVE_PROJECT_STATE[request.state.tenant_id] = proj.id
    data = _serialize_project(proj)
    await event_bus.emit_event("project.activated", "global", data, agent_id="desktop_companion", tenant_id=request.state.tenant_id)
    return data


@router.post("/{project_id}/activate")
async def activate_project(project_id: str, request: Request, db: AsyncSession = Depends(get_db)):
    proj = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    ACTIVE_PROJECT_STATE[request.state.tenant_id] = proj.id
    data = _serialize_project(proj)
    await event_bus.emit_event("project.activated", "global", data, agent_id="desktop_companion", tenant_id=request.state.tenant_id)
    return {"status": "activated", "project": data}


@router.get("/{project_id}/files")
async def list_project_files(
    project_id: str,
    subdir: str = Query(default="."),
    limit: int = Query(default=150, ge=1, le=500),
    db: AsyncSession = Depends(get_db),
):
    proj = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    try:
        files = FilesystemService.safe_list_files(proj.root_path, subdir=subdir, limit=limit)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    return {
        "project_id": proj.id,
        "root_path": proj.root_path,
        "count": len(files),
        "files": files,
    }


@router.get("/{project_id}/file")
async def read_project_file(
    project_id: str,
    path: str = Query(..., min_length=1),
    db: AsyncSession = Depends(get_db),
):
    proj = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    try:
        file_obj = FilesystemService.safe_read_text(proj.root_path, path)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    if not file_obj.get("found"):
        raise HTTPException(status_code=404, detail="File not found")
    return {"project_id": proj.id, **file_obj}


@router.post("/{project_id}/scan-errors")
async def scan_project_errors(
    project_id: str,
    req: Optional[ScanErrorsRequest] = None,
    db: AsyncSession = Depends(get_db),
):
    proj = (await db.execute(select(Project).where(Project.id == project_id))).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    if not os.path.isdir(proj.root_path):
        raise HTTPException(status_code=400, detail=f"Project root directory does not exist: {proj.root_path}")

    report = await WorkspaceErrorScanner.scan_project(
        proj.root_path,
        run_compilers=bool(req.run_compilers) if req else False,
    )
    payload = {
        "project_id": proj.id,
        "project_name": proj.name,
        "root_path": proj.root_path,
        "scanned_files": report["scanned_files"],
        "error_count": report["error_count"],
        "warning_count": report["warning_count"],
    }
    audit_ledger.append("global", "workspace.errors_scanned", "error_scanner", payload)
    await event_bus.emit_event("workspace.errors_scanned", "global", payload, agent_id="testing", tenant_id=proj.tenant_id)
    return {"project": _serialize_project(proj), **report}


@router.delete("/{project_id}")
async def delete_project(project_id: str, db: AsyncSession = Depends(get_db)):
    proj = (
        await db.execute(select(Project).where(Project.id == project_id))
    ).scalar_one_or_none()
    if proj is None:
        raise HTTPException(status_code=404, detail="Project not found")
    if ACTIVE_PROJECT_STATE.get(proj.tenant_id) == project_id:
        ACTIVE_PROJECT_STATE.pop(proj.tenant_id, None)
    await db.delete(proj)
    await db.commit()
    return {"status": "deleted", "id": project_id}
