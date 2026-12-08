# -*- coding: utf-8 -*-
"""
Transactional Outbox Relay Worker (Section 3.2 & Section 6)
Polls pending OutboxEvent rows from DB and emits them to Socket.IO / Redis Streams,
guaranteeing zero lost events across crashes.
"""

import asyncio
from datetime import datetime, timezone
from typing import Optional
from app.repositories.uow import UnitOfWork
from app.core.event_bus import event_bus


class OutboxRelayWorker:
    def __init__(self, poll_interval_sec: float = 0.5) -> None:
        self.poll_interval_sec = poll_interval_sec
        self._running = False
        self._task: Optional[asyncio.Task] = None

    async def flush_once(self) -> int:
        """Processes one batch of pending outbox events atomically."""
        published_count = 0
        async with UnitOfWork() as uow:
            pending = await uow.outbox.list_pending(limit=50)
            for evt in pending:
                await event_bus.emit_event(evt.event_type, evt.workflow_id, evt.payload)
                evt.status = "published"
                evt.published_at = datetime.now(timezone.utc).replace(tzinfo=None)
                published_count += 1
        return published_count

    async def _loop(self) -> None:
        while self._running:
            try:
                await self.flush_once()
            except Exception:
                pass
            await asyncio.sleep(self.poll_interval_sec)

    async def start(self) -> None:
        if not self._running:
            self._running = True
            self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running = False
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
            self._task = None


outbox_relay = OutboxRelayWorker()
