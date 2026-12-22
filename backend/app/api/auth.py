# -*- coding: utf-8 -*-
"""
Hardened Authentication & Device Pairing API Router
Browser sessions use revocable HttpOnly cookies.
"""

import time
from typing import Dict, Tuple
from fastapi import APIRouter, HTTPException, Depends, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password, verify_password
from app.core.browser_sessions import (
    COOKIE, check_origin, clear_legacy, commit_session_change, cookie_options,
    lookup_session, revoke, start_session,
)
from app.database.session import get_db
from app.database.models import Tenant, User
from app.execution.companion_ipc import companion_manager

router = APIRouter(prefix="/auth", tags=["Authentication & Pairing"])

# In-memory brute-force lockout tracker: email -> (failed_count, lock_until_ts)
_FAILED_LOGINS: Dict[str, Tuple[int, float]] = {}


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    organization_name: str = Field(default="Orbii Workspace", min_length=2, max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class PairingRequest(BaseModel):
    device_name: str


class PairingConfirm(BaseModel):
    pairing_code: str
    public_key: str


@router.post("/register")
async def register(req: RegisterRequest, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    check_origin(request)
    email_norm = req.email.lower().strip()
    existing = await db.execute(select(User).where(User.email == email_norm))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    tenant = Tenant(name=req.organization_name.strip(), plan_tier="pro")
    db.add(tenant)
    await db.flush()

    user = User(
        tenant_id=tenant.id,
        email=email_norm,
        password_hash=hash_password(req.password),
        role="operator",
    )
    db.add(user)
    await db.flush()

    await start_session(request, response, db, user)
    return {
        "authenticated": True,
        "user": {"id": user.id, "email": user.email, "role": user.role, "tenant_id": user.tenant_id},
    }


@router.post("/login")
async def login(req: LoginRequest, request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    check_origin(request)
    email_norm = req.email.lower().strip()
    now = time.monotonic()

    fails, lock_until = _FAILED_LOGINS.get(email_norm, (0, 0.0))
    if lock_until > now:
        raise HTTPException(status_code=429, detail="Too many failed attempts. Try again in 60 seconds.")

    result = await db.execute(select(User).where(User.email == email_norm))
    user = result.scalar_one_or_none()

    if user is None or not verify_password(req.password, user.password_hash):
        fails += 1
        _FAILED_LOGINS[email_norm] = (fails, now + 60.0 if fails >= 5 else 0.0)
        raise HTTPException(status_code=401, detail="Invalid email or password")

    _FAILED_LOGINS.pop(email_norm, None)
    await start_session(request, response, db, user)
    return {
        "authenticated": True,
        "user": {"id": user.id, "email": user.email, "role": user.role, "tenant_id": user.tenant_id},
    }


async def get_current_user(request: Request):
    return await authenticate(request)


async def authenticate(request: Request, response: Response | None = None):
    check_origin(request)
    user = await lookup_session(request.cookies.get(COOKIE, ""),
                                renew=(request, response) if response is not None else None)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    return {
        "authenticated": True,
        "user": {"id": user.id, "email": user.email, "role": user.role, "tenant_id": user.tenant_id},
    }


@router.get("/me")
async def current_session(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return await authenticate(request, response)


@router.post("/logout")
async def logout(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    check_origin(request)
    await revoke(request, db)
    await commit_session_change(request, db)
    response.headers["Cache-Control"] = "no-store"
    response.delete_cookie(COOKIE, path="/", **cookie_options(request))
    response.delete_cookie("orrery_gh_flow", path="/api/v1/github/callback", **cookie_options(request))
    clear_legacy(request, response)
    return {"authenticated": False, "status": "logged_out"}


@router.post("/pair/request")
async def request_device_pairing(req: PairingRequest, session: dict = Depends(get_current_user)):
    code = companion_manager.create_pairing_invitation(session["user"]["id"], req.device_name)
    return {
        "pairing_code": code,
        "expires_in_minutes": 10,
        "instructions": "Enter this 6-digit code into the Tauri Desktop Companion app to establish outbound mTLS link.",
    }


@router.post("/pair/confirm")
async def confirm_device_pairing(req: PairingConfirm):
    paired = companion_manager.pair_device(req.pairing_code, req.public_key)
    if not paired:
        raise HTTPException(status_code=400, detail="Invalid or expired pairing code, or malformed Ed25519 key")
    return {"status": "paired", "device": paired}


@router.get("/devices")
async def list_paired_devices(session: dict = Depends(get_current_user)):
    return {"devices": [device for device in companion_manager.list_devices()
                        if device["user_id"] == session["user"]["id"]]}


@router.post("/devices/{device_id}/revoke")
async def revoke_paired_device(device_id: str, session: dict = Depends(get_current_user)):
    device = companion_manager.paired_devices.get(device_id)
    if not device or device["user_id"] != session["user"]["id"] or not companion_manager.revoke_device(device_id):
        raise HTTPException(status_code=404, detail="Device not found")
    return {"status": "revoked", "device_id": device_id}
