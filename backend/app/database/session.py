# -*- coding: utf-8 -*-
"""
Asynchronous Database Engine & Session Management
"""

import os
from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy.pool import NullPool

from app.config import settings

is_sqlite = "sqlite" in settings.DATABASE_URL
if is_sqlite:
    os.makedirs("./data", exist_ok=True)

connect_args = (
    {"check_same_thread": False}
    if is_sqlite
    else {"statement_cache_size": 0}
)

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    future=True,
    poolclass=NullPool if not is_sqlite else None,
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
    """Create all tables in development/testing mode."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
