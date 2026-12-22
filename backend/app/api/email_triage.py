# -*- coding: utf-8 -*-
"""
Daily Email / Inbox Triage & Draft Replies API Router
"""

from typing import Any, Dict, Optional
from fastapi import Response, APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field

from app.api.auth import get_current_user
from app.services.email_triage import email_triage_service
from app.services.mail_profiles import mail_profile_store
from app.services.scheduler import daily_scheduler

router = APIRouter(prefix="/email-triage", tags=["Daily Email Triage Automation"])


class DeliveryClaim(BaseModel):
    ticket: str = Field(min_length=43, max_length=43)
    digest: str = Field(pattern="^[a-f0-9]{64}$")


@router.post("/delivery-claim")
async def delivery_claim(req: DeliveryClaim):
    from app.services.cloud_mail import claim
    return Response(status_code=204 if claim(req.ticket, req.digest) else 403)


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


class InboxFile(BaseModel):
    name: str = Field(max_length=240)
    content: str = Field(max_length=250000)


class RunTriageRequest(BaseModel):
    files: list[InboxFile] = Field(default_factory=list, max_length=30)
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
async def get_triage_status(session=Depends(get_current_user)):
    owner_key = session["user"]["email"]
    return {
        "scheduler": daily_scheduler.account(owner_key).get_status(),
        "mail_config": email_triage_service.get_mail_config_status(owner_key),
        "history": email_triage_service.history(owner_key),
        "latest_run": email_triage_service.get_latest_run(owner_key),
    }


@router.post("/mail-config")
async def save_mail_config(req: SaveMailConfigRequest, session=Depends(get_current_user)):
    owner_key = session["user"]["email"]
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
async def delete_mail_config(session=Depends(get_current_user)):
    owner_key = session["user"]["email"]
    deleted = mail_profile_store.delete_profile(owner_key)
    return {"deleted": deleted, "mail_config": email_triage_service.get_mail_config_status(owner_key)}


@router.post("/run")
async def run_email_triage(req: RunTriageRequest, session=Depends(get_current_user)):
    owner_key = session["user"]["email"]
    if req.source_mode not in ("demo", "local_folder", "imap"):
        raise HTTPException(status_code=400, detail="source_mode must be 'demo', 'local_folder', or 'imap'")
    if req.tone not in ("professional", "concise", "friendly"):
        raise HTTPException(status_code=400, detail="tone must be 'professional', 'concise', or 'friendly'")
    try:
        from tempfile import TemporaryDirectory
        from pathlib import Path
        with TemporaryDirectory() as folder:
            if req.source_mode == "local_folder":
                if not req.files:
                    raise ValueError("Choose email files to import.")
                for index, item in enumerate(req.files):
                    suffix = Path(item.name).suffix.lower()
                    if suffix not in {".eml", ".txt", ".json"}:
                        raise ValueError("Choose EML, TXT or JSON files.")
                    Path(folder, f"{index}{suffix}").write_text(item.content, encoding="utf8")
            run_record = await email_triage_service.run_triage(
                source_mode=req.source_mode,
                tone=req.tone,
                trigger_source="manual",
                folder_path=folder,
                imap_config=req.imap_config.model_dump() if req.imap_config else None,
                owner_key=owner_key,
            )
        return run_record
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Inbox triage failed: {exc}")


@router.post("/schedule")
async def configure_schedule(req: ScheduleConfigRequest, session=Depends(get_current_user)):
    owner_key = session["user"]["email"]
    try:
        if req.enabled and req.source_mode == "local_folder" and req.schedule_type != "manual":
            raise ValueError("Uploaded files are processed once. Select IMAP for scheduled inbox checks.")
        schedule = daily_scheduler.account(owner_key)
        await schedule.start()
        return schedule.configure(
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
async def modify_draft(run_id: str, draft_id: str, req: ModifyDraftRequest, session=Depends(get_current_user)):
    try:
        updated = email_triage_service.modify_draft(
            run_id=run_id,
            draft_id=draft_id,
            subject=req.subject,
            body=req.body,
            tone=req.tone,
            to_email=req.to_email,
            owner_key=session["user"]["email"],
        )
        return {"draft": updated}
    except ValueError as exc:
        raise HTTPException(409, str(exc))
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/runs/{run_id}/drafts/{draft_id}/decide")
async def decide_draft(run_id: str, draft_id: str, req: DecideDraftRequest, session=Depends(get_current_user)):
    owner_key = session["user"]["email"]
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
        raise HTTPException(status_code=502, detail="Delivery failed. Check your mail settings and Sent folder.") from None

@router.get("/runs/{run_id}/thread")
async def get_thread(run_id: str, message_id: str, session=Depends(get_current_user)):
    from datetime import datetime
    from email.utils import parsedate_to_datetime
    try:
        run = email_triage_service.owned_run(run_id, session["user"]["email"])
        messages = [m for m in run["emails"] if not m["injection_detected"]]
        selected = next(m for m in messages if m["id"] == message_id)
    except (KeyError, StopIteration):
        raise HTTPException(404, "Message unavailable.")
    def related(m):
        return m["id"] == message_id or (bool(selected.get("thread_id")) and selected["thread_id"] == m.get("thread_id"))

    def timestamp(m):
        date = m.get("received_at", "")
        try:
            return parsedate_to_datetime(date).timestamp()
        except (TypeError, ValueError, OverflowError):
            try:
                return datetime.fromisoformat(date).timestamp()
            except (TypeError, ValueError, OverflowError):
                return 0
    thread = sorted(filter(related, messages), key=timestamp)
    return [dict(id=m["id"], subject=m["subject"], sender=m["sender"],
                 body=m["sanitized_body"], received_at=m.get("received_at")) for m in thread]

@router.get("/runs/{run_id}")
async def read_run(run_id: str, session=Depends(get_current_user)):
    try:
        return email_triage_service.owned_run(run_id, session["user"]["email"])
    except KeyError:
        raise HTTPException(404, "Run unavailable.")
