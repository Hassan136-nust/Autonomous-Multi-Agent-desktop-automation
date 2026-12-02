# -*- coding: utf-8 -*-
"""
Unit of Work (UoW) Pattern for Atomic Transactional Boundaries
"""

from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from app.database.session import AsyncSessionLocal
from app.repositories.workflow_repo import (
    WorkflowRepository,
    TaskRepository,
    ActionRepository,
    ApprovalRepository,
    OutboxRepository,
    AuditLedgerRepository,
)


class UnitOfWork:
    """
    Async Unit of Work managing database transactions atomically.
    Ensures all repository operations within a block commit or roll back together.
    """

    def __init__(self, session_factory=AsyncSessionLocal) -> None:
        self._session_factory = session_factory
        self.session: Optional[AsyncSession] = None

    async def __aenter__(self) -> "UnitOfWork":
        self.session = self._session_factory()
        self.workflows = WorkflowRepository(self.session)
        self.tasks = TaskRepository(self.session)
        self.actions = ActionRepository(self.session)
        self.approvals = ApprovalRepository(self.session)
        self.outbox = OutboxRepository(self.session)
        self.audit = AuditLedgerRepository(self.session)
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb) -> None:
        if exc_type is not None:
            await self.rollback()
        else:
            await self.commit()
        if self.session is not None:
            await self.session.close()

    async def commit(self) -> None:
        if self.session is not None:
            await self.session.commit()

    async def rollback(self) -> None:
        if self.session is not None:
            await self.session.rollback()
