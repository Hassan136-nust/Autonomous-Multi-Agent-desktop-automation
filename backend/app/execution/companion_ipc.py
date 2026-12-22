# -*- coding: utf-8 -*-
"""
Desktop Companion Device Pairing & Outbound Channel Manager (Phase 4)
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import hashlib
from uuid import uuid4
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from app.core.security import generate_pairing_code


class CompanionManager:
    def __init__(self):
        self.pending_pairings: Dict[str, Dict[str, Any]] = {}
        self.paired_devices: Dict[str, Dict[str, Any]] = {}

    def create_pairing_invitation(self, user_id: str, device_name: str) -> str:
        code = generate_pairing_code()
        while code in self.pending_pairings:
            code = generate_pairing_code()
        self.pending_pairings[code] = {
            "user_id": user_id,
            "device_name": device_name,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        return code

    def pair_device(self, pairing_code: str, device_public_key: str) -> Optional[Dict[str, Any]]:
        record = self.pending_pairings.pop(pairing_code, None)
        if not record or (datetime.now(timezone.utc) - datetime.fromisoformat(record["created_at"])).total_seconds() >= 600:
            return None

        key_clean = (device_public_key or "").strip()
        if len(key_clean) < 16:
            return None

        fingerprint = hashlib.sha256(key_clean.encode("utf-8")).hexdigest()[:16]
        device_id = f"dev_{uuid4().hex}"
        device_data = {
            "device_id": device_id,
            "user_id": record["user_id"],
            "device_name": record["device_name"],
            "public_key": key_clean,
            "fingerprint": f"ed25519:{fingerprint}",
            "paired_at": datetime.now(timezone.utc).isoformat(),
            "status": "connected"
        }
        self.paired_devices[device_id] = device_data
        return device_data

    def list_devices(self) -> List[Dict[str, Any]]:
        return list(self.paired_devices.values())

    def revoke_device(self, device_id: str) -> bool:
        dev = self.paired_devices.get(device_id)
        if not dev:
            return False
        dev["status"] = "revoked"
        return True


companion_manager = CompanionManager()
