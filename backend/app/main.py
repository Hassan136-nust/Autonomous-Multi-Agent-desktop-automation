# -*- coding: utf-8 -*-
"""
Main Application Entrypoint: FastAPI + Socket.IO Server
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError
from fastapi.middleware.cors import CORSMiddleware
import socketio

from app.config import settings
from app.core.browser_sessions import browser_origins
from app.core.event_bus import sio
from app.database.session import init_db
from app.observability.metrics import ObservabilityMiddleware, metrics_response
from app.core.rate_limiter import TokenBucketRateLimiter
from app.workers.queue import task_queue
from app.workers.outbox_relay import outbox_relay
from app.api.auth import router as auth_router
from app.api.workflows import router as workflows_router
from app.api.approvals import router as approvals_router
from app.api.audit import router as audit_router
from app.api.gestures import router as gestures_router
from app.api.health import router as health_router
from app.api.shadow import router as shadow_router
from app.api.documents import router as documents_router
from app.api.governance import router as governance_router
from app.api.projects import router as projects_router
from app.api.email_triage import router as email_triage_router
from app.api.github import router as github_router
from app.api.verified_fixes import router as verified_fixes_router
from app.api.meeting_prep import router as meeting_prep_router
from app.api.routines import router as routines_router
from app.api.studio import router as studio_router
from app.api.playground import router as playground_router
from app.api.file_demo import router as file_demo_router
from app.services.scheduler import daily_scheduler


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize Database Tables & Distributed Task Queue
    if settings.APP_ENV.lower() == "production":
        if settings.SECRET_KEY == type(settings).model_fields["SECRET_KEY"].default:
            raise RuntimeError("Set a production SECRET_KEY.")
    try:
        await init_db()
        await task_queue.start()
        await outbox_relay.start()
        await daily_scheduler.start()
    except Exception:
        if settings.APP_ENV.lower() == "production":
            raise
    yield
    # Shutdown logic
    await daily_scheduler.stop()
    await outbox_relay.stop()
    await task_queue.stop()


# 1. Initialize FastAPI Application
app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Scalable, Fast, and Hardened Backend for Human-Governed Multi-Agent Desktop Automation & AI Chief of Staff",
    lifespan=lifespan
)

# 2. Configure CORS (explicit origins required for HttpOnly cookies), Rate Limiter & Observability
app.add_middleware(ObservabilityMiddleware)
app.add_middleware(TokenBucketRateLimiter, capacity=120, refill_rate=2.0)
app.add_middleware(
    CORSMiddleware,
    allow_origins=browser_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-GitHub-Reconnect"],
)

@app.exception_handler(DBAPIError)
async def database_unavailable(request, exc):
    return JSONResponse(status_code=503, content={"detail": "Database unavailable. Please retry later."})


@app.get("/metrics", tags=["Observability"])
async def prometheus_metrics():
    """Expose Prometheus metrics for scraping."""
    return metrics_response()

# 3. Mount API Routers
app.include_router(auth_router, prefix="/api/v1")
app.include_router(workflows_router, prefix="/api/v1")
app.include_router(approvals_router, prefix="/api/v1")
app.include_router(audit_router, prefix="/api/v1")
app.include_router(gestures_router, prefix="/api/v1")
app.include_router(health_router, prefix="/api/v1")
app.include_router(shadow_router, prefix="/api/v1")
app.include_router(documents_router, prefix="/api/v1")
app.include_router(governance_router, prefix="/api/v1")
app.include_router(projects_router, prefix="/api/v1")
app.include_router(email_triage_router, prefix="/api/v1")
app.include_router(github_router, prefix="/api/v1")
app.include_router(verified_fixes_router, prefix="/api/v1")
app.include_router(meeting_prep_router, prefix="/api/v1")
app.include_router(routines_router, prefix="/api/v1")
app.include_router(studio_router, prefix="/api/v1")
app.include_router(playground_router, prefix="/api/v1")
app.include_router(file_demo_router, prefix="/api/v1")


@app.get("/")
async def root():
    return {
        "platform": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "online",
        "docs_url": "/docs",
        "health_url": "/api/v1/health"
    }


# 4. Wrap FastAPI with Socket.IO ASGI App
# Mounts the real-time event pipeline for the 3D Agent Universe and Web Dashboard
asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)
