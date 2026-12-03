# -*- coding: utf-8 -*-
"""
Core Security, Authentication & Cryptographic Pairing Service
"""

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any

from app.config import settings


def hash_password(password: str) -> str:
    """Generate a salted SHA-256 hash for secure storage."""
    salt = secrets.token_hex(16)
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000)
    return f"{salt}:{key.hex()}"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against stored salt and key."""
    try:
        salt, expected_key = hashed_password.split(":")
        computed_key = hashlib.pbkdf2_hmac(
            "sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 100_000
        ).hex()
        return hmac.compare_digest(expected_key, computed_key)
    except Exception:
        return False


def generate_pairing_code() -> str:
    """Generate a high-entropy 6-digit numeric pairing code for Desktop Companion."""
    return f"{secrets.randbelow(900_000) + 100_000}"


def create_scoped_approval_token(action_id: str, minutes_valid: int = 30) -> Dict[str, Any]:
    """
    Generate a short-lived cryptographic authorization token for high-risk actions.
    Expires strictly after 30 minutes.
    """
    nonce = secrets.token_hex(16)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=minutes_valid)
    payload = f"{action_id}:{nonce}:{expires_at.isoformat()}"
    signature = hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()

    return {
        "action_id": action_id,
        "nonce": nonce,
        "expires_at": expires_at.isoformat(),
        "signature": signature,
        "token": f"{payload}:{signature}"
    }


def verify_approval_token(token_str: str) -> bool:
    """Validate token integrity, signature match, and expiration timestamp."""
    try:
        parts = token_str.split(":")
        if len(parts) != 4:
            return False
        action_id, nonce, expires_at_str, signature = parts
        payload = f"{action_id}:{nonce}:{expires_at_str}"
        expected_sig = hmac.new(
            settings.SECRET_KEY.encode("utf-8"),
            payload.encode("utf-8"),
            hashlib.sha256
        ).hexdigest()

        if not hmac.compare_digest(expected_sig, signature):
            return False

        expires_at = datetime.fromisoformat(expires_at_str)
        if datetime.now(timezone.utc) > expires_at:
            return False

        return True
    except Exception:
        return False


def create_jwt_token(subject: str, role: str, tenant_id: str, expires_minutes: int = 30) -> str:
    """Create a signed HS256 JWT token for HttpOnly cookie storage."""
    import jwt
    now = datetime.now(timezone.utc)
    payload = {
        "sub": subject,
        "role": role,
        "tenant_id": tenant_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=expires_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_jwt_token(token: str) -> Optional[Dict[str, Any]]:
    """Verify and decode HS256 JWT token; returns None if invalid or expired."""
    import jwt
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except Exception:
        return None
