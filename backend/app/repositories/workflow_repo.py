# -*- coding: utf-8 -*-
"""
Domain-Specific Workflow & Action Repositories
"""

from typing import Optional, List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database.models import Workflow, Task, Action, Approval, OutboxEvent, AuditLedgerEntry
from app.repositories.base import BaseRepository


class WorkflowRepository(BaseRepository[Workflow]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Workflow)

    async def get_with_relations(self, workflow_id: str) -> Optional[Workflow]:
        stmt = (
            select(Workflow)
            .options(selectinload(Workflow.tasks), selectinload(Workflow.actions))
            .where(Workflow.id == workflow_id)
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_active(self, limit: int = 50, tenant_id: str | None = None) -> List[Workflow]:
        stmt = (
            select(Workflow)
            .where(Workflow.status.in_(["created", "planned", "executing", "awaiting_input", "awaiting_approval"]))
            .order_by(Workflow.created_at.desc())
            .limit(limit)
        )
        if tenant_id is not None:
            stmt = stmt.where(Workflow.tenant_id == tenant_id)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())


class TaskRepository(BaseRepository[Task]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Task)


class ActionRepository(BaseRepository[Action]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Action)


class ApprovalRepository(BaseRepository[Approval]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, Approval)


class OutboxRepository(BaseRepository[OutboxEvent]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, OutboxEvent)

    async def list_pending(self, limit: int = 50) -> List[OutboxEvent]:
        stmt = (
            select(OutboxEvent)
            .where(OutboxEvent.status == "pending")
            .order_by(OutboxEvent.created_at.asc())
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())


class AuditLedgerRepository(BaseRepository[AuditLedgerEntry]):
    def __init__(self, session: AsyncSession) -> None:
        super().__init__(session, AuditLedgerEntry)
