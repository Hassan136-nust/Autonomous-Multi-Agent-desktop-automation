# -*- coding: utf-8 -*-
"""
Distributed Async Task Queue & Worker Engine (Redis Streams + In-Memory Fallback)
Supports exponential backoff retries, concurrency limits, cancellation tokens, and Dead-Letter Queue (DLQ).
"""

import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Dict, List, Optional
import redis.asyncio as aioredis
from app.config import settings


TaskHandler = Callable[[Dict[str, Any]], Awaitable[Any]]


class TaskQueueManager:
    """
    Production-grade distributed task queue.
    Uses Redis Streams/Lists when REDIS_URL is reachable, with seamless in-memory asyncio.Queue fallback
    for zero-config local development and testing.
    """

    STREAM_KEY = "orrery:tasks:stream"
    DLQ_KEY = "orrery:tasks:dlq"

    def __init__(self, max_concurrency: int = 8, max_retries: int = 3) -> None:
        self.max_concurrency = max_concurrency
        self.max_retries = max_retries
        self._handlers: Dict[str, TaskHandler] = {}
        self._redis: Optional[aioredis.Redis] = None
        self._local_queue: asyncio.Queue = asyncio.Queue()
        self._local_dlq: List[Dict[str, Any]] = []
        self._cancelled_jobs: set[str] = set()
        self._running = False
        self._worker_tasks: List[asyncio.Task] = []

    async def connect(self) -> bool:
        try:
            client = aioredis.from_url(settings.REDIS_URL, decode_responses=True, socket_connect_timeout=1.5)
            await client.ping()
            self._redis = client
            return True
        except Exception:
            self._redis = None
            return False

    def register_handler(self, task_type: str, handler: TaskHandler) -> None:
        self._handlers[task_type] = handler

    async def enqueue(self, task_type: str, payload: Dict[str, Any], *, priority: int = 5) -> str:
        job_id = str(uuid.uuid4())
        envelope = {
            "job_id": job_id,
            "task_type": task_type,
            "payload": payload,
            "priority": priority,
            "attempts": 0,
            "enqueued_at": datetime.now(timezone.utc).isoformat(),
        }
        if self._redis is not None:
            await self._redis.lpush(self.STREAM_KEY, json.dumps(envelope))
        else:
            await self._local_queue.put(envelope)
        return job_id

    def cancel_job(self, job_id: str) -> None:
        self._cancelled_jobs.add(job_id)

    async def _send_to_dlq(self, envelope: Dict[str, Any], error: str) -> None:
        envelope["failed_at"] = datetime.now(timezone.utc).isoformat()
        envelope["error"] = error
        if self._redis is not None:
            await self._redis.lpush(self.DLQ_KEY, json.dumps(envelope))
        else:
            self._local_dlq.append(envelope)

    async def _process_envelope(self, envelope: Dict[str, Any]) -> None:
        job_id = envelope["job_id"]
        if job_id in self._cancelled_jobs:
            return

        task_type = envelope["task_type"]
        handler = self._handlers.get(task_type)
        if handler is None:
            await self._send_to_dlq(envelope, f"No handler registered for task_type={task_type}")
            return

        while envelope["attempts"] < self.max_retries:
            if job_id in self._cancelled_jobs:
                return
            try:
                envelope["attempts"] += 1
                await handler(envelope["payload"])
                return
            except Exception as exc:
                if envelope["attempts"] >= self.max_retries:
                    await self._send_to_dlq(envelope, str(exc))
                    return
                # Exponential backoff: 0.5s, 1s, 2s...
                await asyncio.sleep(0.5 * (2 ** (envelope["attempts"] - 1)))

    async def _worker_loop(self) -> None:
        while self._running:
            envelope: Optional[Dict[str, Any]] = None
            if self._redis is not None:
                item = await self._redis.brpop(self.STREAM_KEY, timeout=1)
                if item:
                    _, raw = item
                    envelope = json.loads(raw)
            else:
                try:
                    envelope = await asyncio.wait_for(self._local_queue.get(), timeout=0.5)
                except asyncio.TimeoutError:
                    continue

            if envelope is not None:
                await self._process_envelope(envelope)

    async def start(self) -> None:
        if self._running:
            return
        await self.connect()
        self._running = True
        self._worker_tasks = [
            asyncio.create_task(self._worker_loop()) for _ in range(self.max_concurrency)
        ]

    async def stop(self) -> None:
        self._running = False
        for t in self._worker_tasks:
            t.cancel()
        await asyncio.gather(*self._worker_tasks, return_exceptions=True)
        self._worker_tasks.clear()
        pending = self._local_queue
        self._local_queue = asyncio.Queue()
        while not pending.empty():
            self._local_queue.put_nowait(pending.get_nowait())
        if self._redis is not None:
            await self._redis.close()

    def get_dlq_snapshot(self) -> List[Dict[str, Any]]:
        return list(self._local_dlq)


task_queue = TaskQueueManager()
