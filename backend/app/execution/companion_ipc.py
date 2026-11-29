# -*- coding: utf-8 -*-
"""
Desktop Companion Device Pairing & Outbound Channel Manager
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

from datetime import datetime, timezone
from typing import Dict, Any, Optional
from app.core.security import generate_pairing_code


class CompanionManager:
    def __init__(self):
        self.pending_pairings: Dict[str, Dict[str, Any]] = {}
        self.paired_devices: Dict[str, Dict[str, Any]] = {}

    def create_pairing_invitation(self, user_id: str, device_name: str) -> str:
        code = generate_pairing_code()
        self.pending_pairings[code] = {
            "user_id": user_id,
            "device_name": device_name,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        return code

    def pair_device(self, pairing_code: str, device_public_key: str) -> Optional[Dict[str, Any]]:
        record = self.pending_pairings.pop(pairing_code, None)
        if not record:
            return None

        device_id = f"dev_{pairing_code}"
        device_data = {
            "device_id": device_id,
            "user_id": record["user_id"],
            "device_name": record["device_name"],
            "public_key": device_public_key,
            "paired_at": datetime.now(timezone.utc).isoformat(),
            "status": "connected"
        }
        self.paired_devices[device_id] = device_data
        return device_data


companion_manager = CompanionManager()
