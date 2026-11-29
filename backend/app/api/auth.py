# -*- coding: utf-8 -*-
"""
Authentication & Device Pairing API Router
"""

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, EmailStr
from app.core.security import hash_password, verify_password, generate_pairing_code
from app.execution.companion_ipc import companion_manager

router = APIRouter(prefix="/auth", tags=["Authentication & Pairing"])


class LoginRequest(BaseModel):
    email: str
    password: str


class PairingRequest(BaseModel):
    user_id: str
    device_name: str


class PairingConfirm(BaseModel):
    pairing_code: str
    public_key: str


@router.post("/login")
async def login(req: LoginRequest):
    # Standard development authentication endpoint
    if not req.email or not req.password:
        raise HTTPException(status_code=400, detail="Email and password required")

    return {
        "access_token": "mock_jwt_access_token_for_dev_session",
        "token_type": "bearer",
        "user": {
            "email": req.email,
            "role": "chief_of_staff_admin"
        }
    }


@router.post("/pair/request")
async def request_device_pairing(req: PairingRequest):
    code = companion_manager.create_pairing_invitation(req.user_id, req.device_name)
    return {
        "pairing_code": code,
        "expires_in_minutes": 10,
        "instructions": "Enter this 6-digit code into the Tauri Desktop Companion app to establish outbound mTLS link."
    }


@router.post("/pair/confirm")
async def confirm_device_pairing(req: PairingConfirm):
    paired = companion_manager.pair_device(req.pairing_code, req.public_key)
    if not paired:
        raise HTTPException(status_code=400, detail="Invalid or expired pairing code")
    return {
        "status": "paired",
        "device": paired
    }
