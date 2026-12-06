# -*- coding: utf-8 -*-
"""
Daily Email / Inbox Triage & Draft Replies API Router
"""

from typing import Any, Dict, Optional
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.security import decode_jwt_token
from app.services.email_triage import email_triage_service
from app.services.mail_profiles import mail_profile_store
from app.services.scheduler import daily_scheduler

router = APIRouter(prefix="/email-triage", tags=["Daily Email Triage Automation"])


def _resolve_owner_key(request: Request) -> str:
    token = request.cookies.get("access_token")
    if token:
        payload = decode_jwt_token(token)
        if payload and payload.get("sub"):
            return str(payload["sub"]).lower().strip()
    return "default"


class SaveMailConfigRequest(BaseModel):
    email: str = Field(..., min_length=3)
    app_password: Optional[str] = Field(default=None, description="Leave blank when editing to keep existing password")
    from_name: str = Field(default="")
    imap_host: str = Field(default="imap.gmail.com")
    imap_port: int = Field(default=993)
    smtp_host: str = Field(default="smtp.gmail.com")
    smtp_port: int = Field(default=465)


class ImapConfig(BaseModel):
    host: str
    port: int = 993
    username: str
    password: str
    mailbox: str = "INBOX"


class SmtpConfig(BaseModel):
    host: str
    port: int = 465
    username: str
    password: str


class RunTriageRequest(BaseModel):
    source_mode: str = Field(default="demo", description="demo | local_folder | imap")
    tone: str = Field(default="professional", description="professional | concise | friendly")
    folder_path: Optional[str] = None
    imap_config: Optional[ImapConfig] = None


class ScheduleConfigRequest(BaseModel):
    enabled: bool = True
    schedule_type: str = Field(default="daily_9am", description="daily_9am | every_2h | custom_time | manual")
    custom_time: Optional[str] = Field(default=None, description="HH:MM 24-hour time when schedule_type=custom_time")
    source_mode: str = Field(default="demo")
    tone: str = Field(default="professional")


class ModifyDraftRequest(BaseModel):
    subject: Optional[str] = None
    body: Optional[str] = None
    tone: Optional[str] = None
    to_email: Optional[str] = None


class DecideDraftRequest(BaseModel):
    decision: str = Field(..., description="approved | rejected")
    reason: str = Field(default="")
    use_real_smtp: bool = Field(default=False, description="Send via configured .env SMTP server on approval")
    smtp_config: Optional[SmtpConfig] = None


@router.get("/status")
async def get_triage_status(request: Request):
    owner_key = _resolve_owner_key(request)
    return {
        "scheduler": daily_scheduler.get_status(),
        "mail_config": email_triage_service.get_mail_config_status(owner_key),
        "latest_run": email_triage_service.get_latest_run(),
    }


@router.post("/mail-config")
async def save_mail_config(req: SaveMailConfigRequest, request: Request):
    owner_key = _resolve_owner_key(request)
    try:
        profile = mail_profile_store.save_profile(
            owner_key,
            email=req.email,
            app_password=req.app_password,
            from_name=req.from_name,
            imap_host=req.imap_host,
            imap_port=req.imap_port,
            smtp_host=req.smtp_host,
            smtp_port=req.smtp_port,
        )
        return {"status": "saved", "mail_config": profile}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/mail-config")
async def delete_mail_config(request: Request):
    owner_key = _resolve_owner_key(request)
    deleted = mail_profile_store.delete_profile(owner_key)
    return {"deleted": deleted, "mail_config": email_triage_service.get_mail_config_status(owner_key)}


@router.post("/run")
async def run_email_triage(req: RunTriageRequest, request: Request):
    owner_key = _resolve_owner_key(request)
    if req.source_mode not in ("demo", "local_folder", "imap"):
        raise HTTPException(status_code=400, detail="source_mode must be 'demo', 'local_folder', or 'imap'")
    if req.tone not in ("professional", "concise", "friendly"):
        raise HTTPException(status_code=400, detail="tone must be 'professional', 'concise', or 'friendly'")
    try:
        run_record = await email_triage_service.run_triage(
            source_mode=req.source_mode,
            tone=req.tone,
            trigger_source="manual",
            folder_path=req.folder_path,
            imap_config=req.imap_config.model_dump() if req.imap_config else None,
            owner_key=owner_key,
        )
        return run_record
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Inbox triage failed: {exc}")


@router.post("/schedule")
async def configure_schedule(req: ScheduleConfigRequest, request: Request):
    owner_key = _resolve_owner_key(request)
    try:
        return daily_scheduler.configure(
            enabled=req.enabled,
            schedule_type=req.schedule_type,
            source_mode=req.source_mode,
            tone=req.tone,
            custom_time=req.custom_time,
            owner_key=owner_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/runs/{run_id}/drafts/{draft_id}/modify")
async def modify_draft(run_id: str, draft_id: str, req: ModifyDraftRequest):
    try:
        updated = email_triage_service.modify_draft(
            run_id=run_id,
            draft_id=draft_id,
            subject=req.subject,
            body=req.body,
            tone=req.tone,
            to_email=req.to_email,
        )
        return {"draft": updated}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/runs/{run_id}/drafts/{draft_id}/decide")
async def decide_draft(run_id: str, draft_id: str, req: DecideDraftRequest, request: Request):
    owner_key = _resolve_owner_key(request)
    try:
        return await email_triage_service.decide_draft(
            run_id=run_id,
            draft_id=draft_id,
            decision=req.decision,
            reason=req.reason,
            smtp_config=req.smtp_config.model_dump() if req.smtp_config else None,
            use_real_smtp=req.use_real_smtp,
            owner_key=owner_key,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Draft decision failed: {exc}")
