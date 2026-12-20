"""Opaque browser sessions. Only a digest of the cookie reaches the database."""

from datetime import timedelta
import hashlib
import secrets
from urllib.parse import urlsplit

from fastapi import HTTPException, Request, Response
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database.models import BrowserSession, User, utc_now_naive
from app.database.session import AsyncSessionLocal

COOKIE = "huntr_session"


def browser_origins():
    web = urlsplit(settings.GITHUB_WEB_URL)
    origins = {f"{web.scheme}://{web.netloc}", "tauri://localhost", "https://tauri.localhost"}
    if settings.APP_ENV.lower() != "production":
        origins.update({"http://localhost:3000", "http://127.0.0.1:3000"})
    return sorted(origins)


def check_origin(request: Request):
    origin = request.headers.get("origin")
    if request.method not in {"GET", "HEAD", "OPTIONS"} and origin and origin not in browser_origins():
        raise HTTPException(403, "Untrusted request origin")


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def cookie_options(request: Request):
    return dict(httponly=True, samesite="lax",
                secure=settings.APP_ENV.lower() == "production" or request.url.scheme == "https")


async def revoke(request: Request, db: AsyncSession):
    token = request.cookies.get(COOKIE)
    if token:
        await db.execute(delete(BrowserSession).where(BrowserSession.digest == digest(token)))


async def commit_session_change(request: Request, db: AsyncSession):
    from app.core.event_bus import disconnect_session

    await db.commit()
    await disconnect_session(request.cookies.get(COOKIE, ""))


def clear_legacy(request: Request, response: Response):
    for key in ("access_token", "refresh_token"):
        if key in request.cookies:
            response.delete_cookie(key, **cookie_options(request))


async def start_session(request: Request, response: Response, db: AsyncSession, user: User):
    await revoke(request, db)
    now = utc_now_naive()
    await db.execute(delete(BrowserSession).where(BrowserSession.expires_at <= now))
    ttl = settings.BROWSER_SESSION_DAYS * 86400
    token = secrets.token_urlsafe(32)
    db.add(BrowserSession(digest=digest(token), user_id=user.id, expires_at=now + timedelta(seconds=ttl)))
    await commit_session_change(request, db)
    clear_legacy(request, response)
    response.headers["Cache-Control"] = "no-store"
    response.set_cookie(COOKIE, token, max_age=ttl, path="/", **cookie_options(request))


async def lookup_session(token: str, *, renew: tuple[Request, Response] | None = None):
    if not token:
        return None
    key = digest(token)
    now = utc_now_naive()
    async with AsyncSessionLocal() as db:
        row = (await db.execute(
            select(User.id, User.email, User.role, User.tenant_id, BrowserSession.expires_at)
            .join(BrowserSession, BrowserSession.user_id == User.id)
            .where(BrowserSession.digest == key, BrowserSession.expires_at > now)
        )).one_or_none()
        if row is not None and renew is not None:
            ttl = settings.BROWSER_SESSION_DAYS * 86400
            deadline = now + timedelta(seconds=ttl)
            # Upgrade short-lived cookies on first use. Limit subsequent writes.
            if deadline - row.expires_at >= timedelta(seconds=min(86400, ttl // 2)):
                changed = await db.execute(
                    update(BrowserSession)
                    .where(BrowserSession.digest == key, BrowserSession.expires_at > utc_now_naive(),
                           BrowserSession.expires_at < deadline)
                    .values(expires_at=deadline)
                )
                await db.commit()
                if changed.rowcount:
                    request, response = renew
                    response.set_cookie(COOKIE, token, max_age=ttl, path="/", **cookie_options(request))
        return row
