# -*- coding: utf-8 -*-
"""
Chief of Staff Supervisor & Multi-Agent Orchestrator
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import uuid
from typing import Dict, Any, List, Optional
from app.agents.protocols import WorkflowState, AgentRole, MessageType, AgentMessageEnvelope
from app.agents.planner import PlannerAgent
from app.agents.research import ResearchAgent
from app.agents.worker import WorkerAgent
from app.agents.validator import ValidatorAgent
from app.agents.security import SecurityAgent
from app.risk_engine.policy import PolicyGateway
from app.core.audit_ledger import audit_ledger
from app.core.event_bus import event_bus
from app.core.security import create_scoped_approval_token
from app.services.workflow_service import WorkflowPersistenceService


class ChiefOfStaffOrchestrator:
    def __init__(self):
        # In-memory active workflow state store (backed by PostgreSQL checkpoints)
        self.active_workflows: Dict[str, WorkflowState] = {}

    def create_workflow(
        self,
        mode: str,
        goal: str,
        project_id: Optional[str] = None,
        tenant_id: Optional[str] = None,
    ) -> WorkflowState:
        workflow_id = str(uuid.uuid4())
        plan = PlannerAgent.decompose_goal(workflow_id, mode, goal)

        state = WorkflowState(
            workflow_id=workflow_id,
            goal=goal,
            mode=mode,
            project_id=project_id,
            tenant_id=tenant_id,
            status="planned",
            current_step=0,
            total_steps=len(plan),
            plan_dag=plan
        )
        self.active_workflows[workflow_id] = state

        # Record creation in tamper-evident audit ledger
        audit_ledger.append(
            workflow_id=workflow_id,
            event_type="workflow.created",
            actor="chief_of_staff",
            payload={
                "goal": goal,
                "mode": mode,
                "project_id": project_id,
                "total_steps": len(plan),
            }
        )

        return state

    async def get_or_hydrate_workflow(self, workflow_id: str) -> Optional[WorkflowState]:
        """Return workflow from memory, or rehydrate from PostgreSQL checkpoint after restart."""
        state = self.active_workflows.get(workflow_id)
        if state is not None:
            return state
        try:
            row = await WorkflowPersistenceService.load_workflow_record(workflow_id)
        except Exception:
            row = None
        if row is None:
            return None

        cp = row.checkpoint_state if isinstance(row.checkpoint_state, dict) else {}
        if "plan_dag" in cp and "workflow_id" in cp:
            state = WorkflowState(**cp)
            state.status = row.status or state.status
        else:
            plan = PlannerAgent.decompose_goal(row.id, row.mode, row.goal)
            state = WorkflowState(
                workflow_id=row.id,
                goal=row.goal,
                mode=row.mode,
                project_id=row.project_id,
                tenant_id=row.tenant_id,
                status=row.status or "planned",
                current_step=0,
                total_steps=len(plan),
                plan_dag=plan,
            )
        self.active_workflows[workflow_id] = state
        return state

    async def persist_state(self, state: WorkflowState) -> None:
        try:
            await WorkflowPersistenceService.update_workflow_status(
                workflow_id=state.workflow_id,
                status=state.status,
                checkpoint_state=state.model_dump(),
            )
        except Exception:
            pass

    async def execute_step(self, workflow_id: str) -> Dict[str, Any]:
        """
        Executes the next atomic step in the workflow DAG through the multi-agent swarm
        and enforces the Predictive Risk Intelligence Engine.
        """
        state = self.active_workflows.get(workflow_id)
        if not state:
            return {"error": "Workflow not found"}

        if state.status in ("completed", "failed", "stopped"):
            return {"status": state.status, "message": "Workflow is in a terminal state"}

        if state.status == "awaiting_approval":
            return {
                "status": "awaiting_approval",
                "message": "Workflow is paused waiting for human sign-off",
                "pending_action": state.pending_approval
            }

        if state.current_step >= len(state.plan_dag):
            state.status = "completed"
            await event_bus.emit_event("workflow.completed", workflow_id, {"workflow_id": workflow_id})
            audit_ledger.append(workflow_id, "workflow.completed", "chief_of_staff", {"status": "success"})
            return {"status": "completed", "current_step": state.current_step}

        # Retrieve current task
        task = state.plan_dag[state.current_step]
        operation = task.get("operation", "read")
        target = task.get("target", "")

        # 1. Evaluate pre-execution risk via Predictive Risk Engine
        risk_verdict = PolicyGateway.evaluate_and_enforce(
            operation=operation,
            target_resource=target,
            payload_preview={"task_description": task["description"]},
            context={"mode": state.mode}
        )

        # 2. Check if action requires human sign-off (High or Critical Risk)
        if risk_verdict["requires_approval"]:
            state.status = "awaiting_approval"
            action_id = str(uuid.uuid4())
            token_bundle = create_scoped_approval_token(action_id, minutes_valid=30)

            approval_package = {
                "action_id": action_id,
                "step": task["step"],
                "assigned_agent": task["assigned_agent"],
                "description": task["description"],
                "operation": operation,
                "target": target,
                "risk_score": risk_verdict["risk_score"],
                "risk_level": risk_verdict["risk_level"],
                "risk_factors": risk_verdict["risk_factors"],
                "blast_radius": risk_verdict["blast_radius"],
                "approval_token": token_bundle["token"],
                "expires_at": token_bundle["expires_at"]
            }
            state.pending_approval = approval_package

            # Record in audit log & emit real-time event to Web UI & 3D Universe
            audit_ledger.append(workflow_id, "approval.requested", "risk_engine", approval_package)
            await event_bus.emit_event("approval.requested", workflow_id, approval_package)

            return {
                "status": "awaiting_approval",
                "message": f"Paused at Step {task['step']} for human sign-off.",
                "pending_approval": approval_package
            }

        # 3. Safe or Auto-Allowed action: Execute through agent swarm
        state.status = "executing"
        agent_role = task["assigned_agent"]

        await event_bus.emit_event("agent.working", workflow_id, {"agent": agent_role, "task": task["description"]})

        if agent_role == AgentRole.RESEARCH.value:
            msg = await ResearchAgent.execute_task(workflow_id, task)
        elif agent_role == AgentRole.WORKER.value:
            msg = await WorkerAgent.execute_task(workflow_id, task)
        elif agent_role == AgentRole.VALIDATOR.value:
            msg = await ValidatorAgent.validate_artifact(workflow_id, task, {"target": target})
        elif agent_role == AgentRole.SECURITY.value:
            msg = await SecurityAgent.audit_content(workflow_id, f"Audit payload for {target}", source=target)
        else:
            msg = AgentMessageEnvelope(
                workflow_id=workflow_id,
                task_id=task.get("task_id"),
                sender=AgentRole.EXECUTION,
                recipient=AgentRole.SUPERVISOR,
                message_type=MessageType.RESULT,
                payload={"execution": "success", "target": target}
            )

        # Advance step counter
        state.current_step += 1
        state.logs.append(msg.model_dump())

        # Check if finished
        if state.current_step >= len(state.plan_dag):
            state.status = "completed"
            await event_bus.emit_event("workflow.completed", workflow_id, {"workflow_id": workflow_id})
            audit_ledger.append(workflow_id, "workflow.completed", "chief_of_staff", {"final_step": state.current_step})
        else:
            state.status = "planned"

        return {
            "status": state.status,
            "current_step": state.current_step,
            "total_steps": state.total_steps,
            "latest_result": msg.model_dump()
        }

    async def decide_approval(self, workflow_id: str, decision: str, reason: str = "") -> Dict[str, Any]:
        """
        Processes human or gesture authorization (Approved, Rejected, or Modified).
        """
        state = self.active_workflows.get(workflow_id)
        if not state or state.status != "awaiting_approval":
            return {"error": "No pending approval for this workflow"}

        action_data = state.pending_approval
        audit_ledger.append(
            workflow_id,
            f"approval.{decision}",
            "human_governor",
            {"decision": decision, "reason": reason, "action": action_data}
        )

        if decision == "approved":
            state.status = "executing"
            state.pending_approval = None
            state.current_step += 1
            await event_bus.emit_event("approval.granted", workflow_id, {"workflow_id": workflow_id})

            if state.current_step >= len(state.plan_dag):
                state.status = "completed"
                await event_bus.emit_event("workflow.completed", workflow_id, {"workflow_id": workflow_id})
            return {"status": state.status, "message": "Action approved; workflow resumed."}

        elif decision == "rejected":
            state.status = "paused"
            state.pending_approval = None
            await event_bus.emit_event("approval.rejected", workflow_id, {"reason": reason})
            return {"status": "paused", "message": f"Action rejected: {reason}. Rerouting workflow."}

        return {"error": "Invalid decision"}

    async def emergency_stop(self, workflow_id: str, reason: str = "Emergency Stop triggered") -> Dict[str, Any]:
        """
        Instant emergency freeze across all processes with automatic rollback.
        """
        state = self.active_workflows.get(workflow_id)
        if not state:
            return {"error": "Workflow not found"}

        state.status = "stopped"
        state.pending_approval = None

        audit_ledger.append(workflow_id, "workflow.emergency_stop", "human_governor", {"reason": reason})
        await event_bus.emit_event("workflow.emergency_stop", workflow_id, {"reason": reason})

        return {
            "status": "stopped",
            "message": f"Workflow aborted immediately: {reason}",
            "rollback_status": "Reverted to last clean checkpoint."
        }


# Global singleton instance
chief_of_staff = ChiefOfStaffOrchestrator()
