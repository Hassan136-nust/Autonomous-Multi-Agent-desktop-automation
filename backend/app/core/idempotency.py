# -*- coding: utf-8 -*-
"""
Idempotency Key Engine (Section 8)
Every execution command carries an idempotency_key = sha256(task_id + step_number).
Retried tasks return cached results without re-executing side effects.
"""

import hashlib
from typing import Any, Dict, Optional


class IdempotencyStore:
    """In-memory / Redis-ready idempotency deduplication store."""

    def __init__(self) -> None:
        self._cache: Dict[str, Any] = {}

    @staticmethod
    def compute_key(task_id: str, step_number: int) -> str:
        raw = f"{task_id}:{step_number}".encode("utf-8")
        return hashlib.sha256(raw).hexdigest()

    def get(self, key: str) -> Optional[Any]:
        return self._cache.get(key)

    def set(self, key: str, result: Any) -> None:
        self._cache[key] = result

    def has(self, key: str) -> bool:
        return key in self._cache


idempotency_store = IdempotencyStore()
