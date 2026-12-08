# -*- coding: utf-8 -*-
"""
Workflow Persistence Service (DDD Service Layer backed by UnitOfWork)
Persists workflows, tasks, actions, and restart-safe checkpoints to PostgreSQL/SQLite.
"""

from typing import Dict, Any, List, Optional
from sqlalchemy import select
from app.database.models import Workflow, Task, OutboxEvent
from app.repositories.uow import UnitOfWork


class WorkflowPersistenceService:
    """Service layer bridging API/Orchestrator with atomic UnitOfWork database transactions."""

    @staticmethod
    async def create_workflow_record(
        workflow_id: str,
        mode: str,
        goal: str,
        budget_limit_usd: float = 5.0,
        project_id: Optional[str] = None,
        tenant_id: Optional[str] = None,
        checkpoint_state: Optional[Dict[str, Any]] = None,
    ) -> Workflow:
        async with UnitOfWork() as uow:
            wf = Workflow(
                id=workflow_id,
                mode=mode,
                goal=goal,
                project_id=project_id,
                tenant_id=tenant_id,
                status=checkpoint_state.get("status", "planned") if checkpoint_state else "created",
                budget_limit_usd=budget_limit_usd,
                checkpoint_state=checkpoint_state or {},
            )
            await uow.workflows.add(wf)
            await uow.outbox.add(
                OutboxEvent(
                    workflow_id=workflow_id,
                    event_type="workflow.created",
                    payload={
                        "workflow_id": workflow_id,
                        "mode": mode,
                        "goal": goal,
                        "project_id": project_id,
                    },
                )
            )
            return wf

    @staticmethod
    async def update_workflow_status(
        workflow_id: str,
        status: str,
        checkpoint_state: Optional[Dict[str, Any]] = None,
    ) -> Optional[Workflow]:
        async with UnitOfWork() as uow:
            wf = await uow.workflows.get(workflow_id)
            if wf is None:
                return None
            wf.status = status
            if checkpoint_state is not None:
                wf.checkpoint_state = checkpoint_state
            await uow.outbox.add(
                OutboxEvent(
                    workflow_id=workflow_id,
                    event_type=f"workflow.{status}",
                    payload={"workflow_id": workflow_id, "status": status},
                )
            )
            return wf

    @staticmethod
    async def load_workflow_record(workflow_id: str) -> Optional[Workflow]:
        async with UnitOfWork() as uow:
            return await uow.workflows.get(workflow_id)

    @staticmethod
    async def list_pending_approval_workflows() -> List[Workflow]:
        async with UnitOfWork() as uow:
            res = await uow.session.execute(
                select(Workflow).where(Workflow.status == "awaiting_approval")
            )
            return list(res.scalars().all())

    @staticmethod
    async def get_workflow_with_tasks(workflow_id: str) -> Optional[Workflow]:
        async with UnitOfWork() as uow:
            return await uow.workflows.get_with_relations(workflow_id)

    @staticmethod
    async def list_active_workflows(limit: int = 50, tenant_id: Optional[str] = None) -> List[Workflow]:
        async with UnitOfWork() as uow:
            return await uow.workflows.list_active(limit=limit, tenant_id=tenant_id)

    @staticmethod
    async def record_task(
        workflow_id: str,
        step_number: int,
        assigned_agent: str,
        description: str,
        status: str = "pending",
    ) -> Task:
        async with UnitOfWork() as uow:
            task = Task(
                workflow_id=workflow_id,
                step_number=step_number,
                assigned_agent=assigned_agent,
                task_description=description,
                status=status,
            )
            await uow.tasks.add(task)
            return task
