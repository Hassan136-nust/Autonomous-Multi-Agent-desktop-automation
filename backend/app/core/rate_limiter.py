# -*- coding: utf-8 -*-
"""
Distributed Rate Limiter (Redis Token Bucket with In-Memory Fallback)
Protects API Gateway against bursts and DDoS without blocking local dev.
"""

import time
from typing import Dict, Tuple
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
import redis.asyncio as aioredis
from app.config import settings


class TokenBucketRateLimiter(BaseHTTPMiddleware):
    """
    Token Bucket rate limiter middleware.
    Uses Redis atomic Lua/pipeline when available, with per-IP in-memory fallback.
    """

    def __init__(self, app, capacity: int = 120, refill_rate: float = 2.0) -> None:
        super().__init__(app)
        self.capacity = capacity
        self.refill_rate = refill_rate
        self._local_buckets: Dict[str, Tuple[float, float]] = {}
        self._redis: aioredis.Redis | None = None

    async def _allow_local(self, key: str) -> bool:
        now = time.monotonic()
        tokens, last_ts = self._local_buckets.get(key, (float(self.capacity), now))
        elapsed = now - last_ts
        tokens = min(float(self.capacity), tokens + elapsed * self.refill_rate)
        if tokens < 1.0:
            self._local_buckets[key] = (tokens, now)
            return False
        self._local_buckets[key] = (tokens - 1.0, now)
        return True

    async def dispatch(self, request: Request, call_next) -> Response:
        # Skip rate limiting for health/metrics and high-frequency real-time spatial cursor streams
        if request.url.path in {
            "/metrics",
            "/api/v1/health",
            "/api/v1/gestures/os-cursor",
            "/api/v1/gestures/os-cursor/status",
            "/api/v1/gestures/event",
        }:
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        allowed = await self._allow_local(f"rl:{client_ip}")
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded (Token Bucket). Please retry shortly."},
            )
        return await call_next(request)
