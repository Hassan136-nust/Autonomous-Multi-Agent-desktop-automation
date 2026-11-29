# -*- coding: utf-8 -*-
"""
Tamper-Evident SHA-256 Hash-Chained Audit Ledger
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import hashlib
import json
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional


class AuditEntry:
    def __init__(
        self,
        index: int,
        timestamp: str,
        workflow_id: str,
        event_type: str,
        actor: str,
        payload: Dict[str, Any],
        prev_hash: str,
        hash_value: str
    ):
        self.index = index
        self.timestamp = timestamp
        self.workflow_id = workflow_id
        self.event_type = event_type
        self.actor = actor
        self.payload = payload
        self.prev_hash = prev_hash
        self.hash_value = hash_value

    def to_dict(self) -> Dict[str, Any]:
        return {
            "index": self.index,
            "timestamp": self.timestamp,
            "workflow_id": self.workflow_id,
            "event_type": self.event_type,
            "actor": self.actor,
            "payload": self.payload,
            "prev_hash": self.prev_hash,
            "hash": self.hash_value
        }


class HashChainedAuditLedger:
    GENESIS_HASH = "0" * 64

    def __init__(self):
        self.chain: List[AuditEntry] = []

    def compute_hash(
        self,
        prev_hash: str,
        timestamp: str,
        event_type: str,
        workflow_id: str,
        payload: Dict[str, Any]
    ) -> str:
        """
        Computes SHA-256(prev_hash || timestamp || event_type || workflow_id || canonical_json(payload))
        """
        canonical_payload = json.dumps(payload, sort_keys=True, separators=(",", ":"))
        raw = f"{prev_hash}|{timestamp}|{event_type}|{workflow_id}|{canonical_payload}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def append(
        self,
        workflow_id: str,
        event_type: str,
        actor: str,
        payload: Dict[str, Any]
    ) -> AuditEntry:
        """Append a new tamper-evident event to the cryptographic ledger."""
        index = len(self.chain)
        prev_hash = self.chain[-1].hash_value if self.chain else self.GENESIS_HASH
        timestamp = datetime.now(timezone.utc).isoformat()
        current_hash = self.compute_hash(prev_hash, timestamp, event_type, workflow_id, payload)

        entry = AuditEntry(
            index=index,
            timestamp=timestamp,
            workflow_id=workflow_id,
            event_type=event_type,
            actor=actor,
            payload=payload,
            prev_hash=prev_hash,
            hash_value=current_hash
        )
        self.chain.append(entry)
        return entry

    def verify_integrity(self) -> Dict[str, Any]:
        """
        Verifies the cryptographic validity of the entire chain from genesis to head.
        Returns validation status and broken index if any manipulation occurred.
        """
        if not self.chain:
            return {"valid": True, "entries": 0, "status": "empty"}

        for i, entry in enumerate(self.chain):
            expected_prev = self.chain[i - 1].hash_value if i > 0 else self.GENESIS_HASH
            if entry.prev_hash != expected_prev:
                return {
                    "valid": False,
                    "tampered_at_index": i,
                    "reason": f"Broken prev_hash link at entry {i}"
                }

            expected_hash = self.compute_hash(
                entry.prev_hash,
                entry.timestamp,
                entry.event_type,
                entry.workflow_id,
                entry.payload
            )
            if entry.hash_value != expected_hash:
                return {
                    "valid": False,
                    "tampered_at_index": i,
                    "reason": f"Hash mismatch at entry {i}"
                }

        return {
            "valid": True,
            "entries": len(self.chain),
            "head_hash": self.chain[-1].hash_value,
            "status": "verified"
        }

    def export_json(self) -> List[Dict[str, Any]]:
        return [entry.to_dict() for entry in self.chain]


# Global singleton instance for in-memory tracking & runtime persistence
audit_ledger = HashChainedAuditLedger()
