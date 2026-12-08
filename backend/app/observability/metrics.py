# -*- coding: utf-8 -*-
"""
Enterprise Observability: Prometheus Metrics, Structured JSON Logging & Correlation IDs
"""

import time
import uuid
import structlog
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from prometheus_client import Counter, Histogram, Gauge, generate_latest, CONTENT_TYPE_LATEST

# Prometheus Metrics
HTTP_REQUEST_COUNT = Counter(
    "orrery_http_requests_total",
    "Total HTTP requests",
    ["method", "endpoint", "status_code"],
)

HTTP_REQUEST_LATENCY = Histogram(
    "orrery_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "endpoint"],
)

ACTIVE_WORKFLOWS = Gauge(
    "orrery_active_workflows",
    "Number of currently executing workflows",
)

RISK_EVALUATIONS_TOTAL = Counter(
    "orrery_risk_evaluations_total",
    "Total risk evaluations performed",
    ["decision"],
)

# Configure structlog for JSON-ready structured logging
structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.JSONRenderer(),
    ]
)

logger = structlog.get_logger("orrery")


class ObservabilityMiddleware(BaseHTTPMiddleware):
    """Injects X-Correlation-ID, records Prometheus latency/counts, and emits structured logs."""

    async def dispatch(self, request: Request, call_next) -> Response:
        correlation_id = request.headers.get("X-Correlation-ID", str(uuid.uuid4()))
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(correlation_id=correlation_id)

        start = time.perf_counter()
        response = await call_next(request)
        duration = time.perf_counter() - start

        endpoint = request.url.path
        method = request.method
        status_code = str(response.status_code)

        HTTP_REQUEST_COUNT.labels(method=method, endpoint=endpoint, status_code=status_code).inc()
        HTTP_REQUEST_LATENCY.labels(method=method, endpoint=endpoint).observe(duration)

        response.headers["X-Correlation-ID"] = correlation_id
        return response


def metrics_response() -> Response:
    """Prometheus /metrics endpoint response."""
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)
