# -*- coding: utf-8 -*-
"""
Per-User Encrypted Mail Profile Store
Stores each logged-in user's IMAP/SMTP email & App Password encrypted via Fernet
(key derived from settings.SECRET_KEY) in backend/data/mail_profiles.json.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings


def _build_fernet() -> Fernet:
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


class MailProfileStore:
    def __init__(self, store_path: Optional[str] = None) -> None:
        base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data"))
        self.store_path = store_path or os.path.join(base_dir, "mail_profiles.json")

    def _read_all(self) -> Dict[str, Dict[str, Any]]:
        if not os.path.exists(self.store_path):
            return {}
        try:
            with open(self.store_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def _write_all(self, data: Dict[str, Dict[str, Any]]) -> None:
        os.makedirs(os.path.dirname(self.store_path), exist_ok=True)
        with open(self.store_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

    def _encrypt(self, plaintext: str) -> str:
        return _build_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")

    def _decrypt(self, ciphertext: str) -> str:
        if not ciphertext:
            return ""
        try:
            return _build_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
        except InvalidToken:
            return ""

    def save_profile(
        self,
        owner_key: str,
        *,
        email: str,
        app_password: Optional[str] = None,
        from_name: str = "",
        imap_host: str = "imap.gmail.com",
        imap_port: int = 993,
        smtp_host: str = "smtp.gmail.com",
        smtp_port: int = 465,
    ) -> Dict[str, Any]:
        key = (owner_key or "default").lower().strip()
        all_profiles = self._read_all()
        existing = all_profiles.get(key, {})

        clean_pw = (app_password or "").replace(" ", "").strip()
        if clean_pw:
            enc_pw = self._encrypt(clean_pw)
        elif existing.get("app_password_enc"):
            enc_pw = existing["app_password_enc"]
        else:
            raise ValueError("App Password is required when setting up a new email account.")

        record = {
            "email": email.strip(),
            "from_name": from_name.strip(),
            "imap_host": (imap_host or "imap.gmail.com").strip(),
            "imap_port": int(imap_port or 993),
            "smtp_host": (smtp_host or "smtp.gmail.com").strip(),
            "smtp_port": int(smtp_port or 465),
            "app_password_enc": enc_pw,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        all_profiles[key] = record
        self._write_all(all_profiles)
        return self.get_public_profile(key)

    def delete_profile(self, owner_key: str) -> bool:
        key = (owner_key or "default").lower().strip()
        all_profiles = self._read_all()
        if key in all_profiles:
            del all_profiles[key]
            self._write_all(all_profiles)
            return True
        return False

    def get_public_profile(self, owner_key: str = "default") -> Dict[str, Any]:
        key = (owner_key or "default").lower().strip()
        all_profiles = self._read_all()
        rec = all_profiles.get(key)
        if rec:
            from_header = f"{rec['from_name']} <{rec['email']}>" if rec.get("from_name") else rec["email"]
            return {
                "owner_key": key,
                "is_authenticated": key != "default",
                "source": "user_profile",
                "imap_configured": True,
                "smtp_configured": True,
                "configured_email": rec["email"],
                "from_name": rec.get("from_name", ""),
                "smtp_from": from_header,
                "imap_host": rec.get("imap_host", "imap.gmail.com"),
                "imap_port": rec.get("imap_port", 993),
                "smtp_host": rec.get("smtp_host", "smtp.gmail.com"),
                "smtp_port": rec.get("smtp_port", 465),
                "has_password": bool(rec.get("app_password_enc")),
                "masked_password": "•••• •••• •••• ••••",
                "updated_at": rec.get("updated_at"),
            }

        # Fallback to .env defaults only for unauthenticated/default workspace
        if key == "default" and (settings.SMTP_EMAIL or settings.IMAP_EMAIL) and (settings.SMTP_PASS or settings.IMAP_PASS):
            env_email = (settings.IMAP_EMAIL or settings.SMTP_EMAIL).strip()
            env_imap_host = (settings.IMAP_HOST or "imap.gmail.com").strip()
            env_smtp_host = (settings.SMTP_HOST or "smtp.gmail.com").strip()
            return {
                "owner_key": key,
                "is_authenticated": False,
                "source": "env_default",
                "imap_configured": True,
                "smtp_configured": True,
                "configured_email": env_email,
                "from_name": "",
                "smtp_from": (settings.SMTP_FROM or env_email).strip(),
                "imap_host": env_imap_host,
                "imap_port": int(settings.IMAP_PORT or 993),
                "smtp_host": env_smtp_host,
                "smtp_port": int(settings.SMTP_PORT or 465),
                "has_password": True,
                "masked_password": "•••• •••• •••• ••••",
                "updated_at": None,
            }

        return {
            "owner_key": key,
            "is_authenticated": key != "default",
            "source": "none",
            "imap_configured": False,
            "smtp_configured": False,
            "configured_email": "",
            "from_name": "",
            "smtp_from": "",
            "imap_host": "imap.gmail.com",
            "imap_port": 993,
            "smtp_host": "smtp.gmail.com",
            "smtp_port": 465,
            "has_password": False,
            "masked_password": "",
            "updated_at": None,
        }

    def get_runtime_imap_config(self, owner_key: str = "default") -> Optional[Dict[str, Any]]:
        key = (owner_key or "default").lower().strip()
        rec = self._read_all().get(key)
        if rec:
            pw = self._decrypt(rec.get("app_password_enc", ""))
            if rec.get("email") and pw:
                return {
                    "host": rec.get("imap_host", "imap.gmail.com"),
                    "port": int(rec.get("imap_port", 993)),
                    "username": rec["email"],
                    "password": pw,
                    "mailbox": "INBOX",
                }
        return None

    def get_runtime_smtp_config(self, owner_key: str = "default") -> Optional[Dict[str, Any]]:
        key = (owner_key or "default").lower().strip()
        rec = self._read_all().get(key)
        if rec:
            pw = self._decrypt(rec.get("app_password_enc", ""))
            if rec.get("email") and pw:
                from_header = f"{rec['from_name']} <{rec['email']}>" if rec.get("from_name") else rec["email"]
                port = int(rec.get("smtp_port", 465))
                return {
                    "host": rec.get("smtp_host", "smtp.gmail.com"),
                    "port": port,
                    "secure": port == 465,
                    "username": rec["email"],
                    "password": pw,
                    "from_header": from_header,
                }
        return None


mail_profile_store = MailProfileStore()
