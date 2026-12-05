# -*- coding: utf-8 -*-
"""
Tamper-Evident SHA-256 Hash-Chained Audit Ledger
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import hashlib
import json
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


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

    def export_json(self, workflow_id: Optional[str] = None) -> List[Dict[str, Any]]:
        if workflow_id:
            return [entry.to_dict() for entry in self.chain if entry.workflow_id == workflow_id]
        return [entry.to_dict() for entry in self.chain]

    async def flush_to_db(self, session: AsyncSession) -> int:
        """Persist any unsaved in-memory audit entries into audit_chain_records."""
        from app.database.models import AuditChainRecord

        existing = (
            await session.execute(select(AuditChainRecord.entry_index))
        ).scalars().all()
        existing_set = set(existing)
        added = 0
        for entry in self.chain:
            if entry.index not in existing_set:
                session.add(
                    AuditChainRecord(
                        entry_index=entry.index,
                        timestamp=entry.timestamp,
                        workflow_id=entry.workflow_id,
                        event_type=entry.event_type,
                        actor=entry.actor,
                        payload=entry.payload,
                        prev_hash=entry.prev_hash,
                        hash=entry.hash_value,
                    )
                )
                added += 1
        if added > 0:
            await session.commit()
        return added

    async def sync_with_db(self, session: AsyncSession) -> None:
        """Load persisted audit entries on cold start, then flush newer runtime entries."""
        from app.database.models import AuditChainRecord

        rows = (
            await session.execute(
                select(AuditChainRecord).order_by(AuditChainRecord.entry_index.asc())
            )
        ).scalars().all()
        if not self.chain and rows:
            self.chain = [
                AuditEntry(
                    index=r.entry_index,
                    timestamp=r.timestamp,
                    workflow_id=r.workflow_id,
                    event_type=r.event_type,
                    actor=r.actor,
                    payload=r.payload or {},
                    prev_hash=r.prev_hash,
                    hash_value=r.hash,
                )
                for r in rows
            ]
        elif self.chain and not rows:
            await self.flush_to_db(session)
        elif self.chain and rows:
            # If process restarted and new in-memory entries started at index 0 while DB had prior rows,
            # preserve in-memory tamper tests without corrupting the chain, or flush newer indices.
            max_db = rows[-1].entry_index
            if len(self.chain) - 1 > max_db and self.chain[max_db].hash_value == rows[-1].hash:
                await self.flush_to_db(session)


# Global singleton instance for in-memory tracking & runtime persistence
audit_ledger = HashChainedAuditLedger()
