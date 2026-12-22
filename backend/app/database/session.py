# -*- coding: utf-8 -*-
"""
Asynchronous Database Engine & Session Management
"""

import os
from typing import AsyncGenerator
from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy.pool import NullPool

from app.config import settings

database_url = settings.DATABASE_URL
for prefix in ("postgres://", "postgresql://"):
    if database_url.startswith(prefix):
        database_url = "postgresql+asyncpg://" + database_url[len(prefix):]
        break
is_sqlite = database_url.startswith("sqlite")
if is_sqlite:
    os.makedirs("./data", exist_ok=True)

connect_args = (
    {"check_same_thread": False}
    if is_sqlite
    else {"statement_cache_size": 0}
)

engine = create_async_engine(
    database_url,
    echo=settings.DEBUG,
    future=True,
    # Render uses one long-lived ASGI loop. Reuse Supabase connections there.
    **({"pool_size": 4, "max_overflow": 2, "pool_pre_ping": True, "pool_recycle": 600}
       if not is_sqlite and settings.APP_ENV.lower() == "production"
       else {"poolclass": None if ":memory:" in database_url else NullPool}),
    connect_args=connect_args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)

Base = declarative_base()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI Dependency for database sessions."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db():
    """Create all tables and safely migrate additive Phase 1 columns."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if is_sqlite:
            cols_res = await conn.execute(text("PRAGMA table_info(workflows)"))
            existing_cols = {row[1] for row in cols_res.fetchall()}
            for col_name in ("tenant_id", "project_id"):
                if col_name not in existing_cols:
                    await conn.execute(text(f"ALTER TABLE workflows ADD COLUMN {col_name} VARCHAR(36)"))
        else:
            columns = await conn.run_sync(lambda sync: inspect(sync).get_columns("workflows"))
            existing_cols = {column["name"] for column in columns}
            for col_name in ("tenant_id", "project_id"):
                if col_name not in existing_cols:
                    await conn.execute(text(f"ALTER TABLE workflows ADD COLUMN IF NOT EXISTS {col_name} VARCHAR(36)"))
