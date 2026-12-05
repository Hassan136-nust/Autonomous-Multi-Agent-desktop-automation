# -*- coding: utf-8 -*-
"""
Hardened Authentication & Device Pairing API Router
Stores users in PostgreSQL (Supabase) and issues HttpOnly, SameSite=Lax JWT cookies.
"""

import time
from typing import Dict, Tuple
from fastapi import APIRouter, HTTPException, Depends, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.core.security import (
    hash_password,
    verify_password,
    create_jwt_token,
    decode_jwt_token,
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
    organization_name: str = Field(default="Orrery Workspace", min_length=2, max_length=120)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class PairingRequest(BaseModel):
    user_id: str
    device_name: str


class PairingConfirm(BaseModel):
    pairing_code: str
    public_key: str


def _set_auth_cookies(response: Response, user: User) -> None:
    is_prod = settings.APP_ENV == "production"
    access_jwt = create_jwt_token(
        subject=user.email,
        role=user.role,
        tenant_id=user.tenant_id,
        expires_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
    )
    refresh_jwt = create_jwt_token(
        subject=user.email,
        role=user.role,
        tenant_id=user.tenant_id,
        expires_minutes=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60,
    )
    response.set_cookie(
        key="access_token",
        value=access_jwt,
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_jwt,
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/",
    )


@router.post("/register")
async def register(req: RegisterRequest, response: Response, db: AsyncSession = Depends(get_db)):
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
    await db.commit()
    await db.refresh(user)

    _set_auth_cookies(response, user)
    return {
        "authenticated": True,
        "user": {"id": user.id, "email": user.email, "role": user.role, "tenant_id": user.tenant_id},
    }


@router.post("/login")
async def login(req: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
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
    _set_auth_cookies(response, user)
    return {
        "authenticated": True,
        "user": {"id": user.id, "email": user.email, "role": user.role, "tenant_id": user.tenant_id},
    }


@router.get("/me")
async def get_current_user(request: Request):
    token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_jwt_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    return {
        "authenticated": True,
        "user": {
            "email": payload.get("sub"),
            "role": payload.get("role"),
            "tenant_id": payload.get("tenant_id"),
        },
    }


@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"authenticated": False, "status": "logged_out"}


@router.post("/pair/request")
async def request_device_pairing(req: PairingRequest):
    code = companion_manager.create_pairing_invitation(req.user_id, req.device_name)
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
async def list_paired_devices():
    return {"devices": companion_manager.list_devices()}


@router.post("/devices/{device_id}/revoke")
async def revoke_paired_device(device_id: str):
    if not companion_manager.revoke_device(device_id):
        raise HTTPException(status_code=404, detail="Device not found")
    return {"status": "revoked", "device_id": device_id}
