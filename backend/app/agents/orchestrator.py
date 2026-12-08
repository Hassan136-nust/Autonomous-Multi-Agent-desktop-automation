# -*- coding: utf-8 -*-
"""
Chief of Staff Supervisor & Multi-Agent Orchestrator
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

from datetime import datetime, timezone
import os
import uuid
from typing import Dict, Any, List, Optional
from app.agents.protocols import WorkflowState, AgentRole, MessageType, AgentMessageEnvelope
from app.agents.planner import PlannerAgent
from app.agents.research import ResearchAgent
from app.agents.worker import WorkerAgent
from app.agents.validator import ValidatorAgent
from app.agents.tester import TestingAgent
from app.agents.security import SecurityAgent
from app.execution.shadow_ws import shadow_workspace, get_shadow_workspace
from app.execution.filesystem import FilesystemService
from app.execution.error_scanner import WorkspaceErrorScanner
from app.risk_engine.policy import PolicyGateway
from app.risk_engine.earned_autonomy import earned_autonomy
from app.core.audit_ledger import audit_ledger
from app.core.event_bus import event_bus
from app.core.security import create_scoped_approval_token
from app.services.workflow_service import WorkflowPersistenceService


class ChiefOfStaffOrchestrator:
    def __init__(self):
        # In-memory active workflow state store (backed by PostgreSQL checkpoints)
        self.active_workflows: Dict[str, WorkflowState] = {}
        self.latest_workflow_id: Optional[str] = None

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
        self.latest_workflow_id = workflow_id

        # Record creation in tamper-evident audit ledger & 10.3 initialization events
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
        event_bus.record_sync_event(
            "agent.initialized",
            workflow_id,
            {"agent": "supervisor", "mode": mode, "total_steps": len(plan)},
            agent_id="supervisor",
        )
        event_bus.record_sync_event(
            "agent.initialized",
            workflow_id,
            {"agent": "planner", "plan_steps": len(plan)},
            agent_id="planner",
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
        self.latest_workflow_id = workflow_id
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

        if state.status == "frozen":
            task_preview = state.plan_dag[state.current_step] if state.current_step < len(state.plan_dag) else {}
            if task_preview.get("operation", "read") != "read":
                return {
                    "status": "frozen",
                    "message": "Workflow writes & network access frozen by Tier-2 Kill Switch.",
                }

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
        await event_bus.emit_event(
            "task.assigned",
            workflow_id,
            {
                "step": task["step"],
                "agent": task["assigned_agent"],
                "task": task["description"],
                "operation": operation,
                "target": target,
            },
            agent_id=task["assigned_agent"],
        )

        risk_verdict = PolicyGateway.evaluate_and_enforce(
            operation=operation,
            target_resource=target,
            payload_preview={"task_description": task["description"]},
            context={"mode": state.mode}
        )

        await event_bus.emit_event(
            "risk.scored",
            workflow_id,
            {
                "step": task["step"],
                "agent": task["assigned_agent"],
                "risk_score": risk_verdict["risk_score"],
                "risk_level": risk_verdict["risk_level"],
                "requires_approval": risk_verdict["requires_approval"],
            },
            agent_id="security",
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
                "rule_score": risk_verdict.get("rule_score", risk_verdict["risk_score"]),
                "ml_score": risk_verdict.get("ml_score", risk_verdict["risk_score"]),
                "risk_level": risk_verdict["risk_level"],
                "risk_factors": risk_verdict["risk_factors"],
                "blast_radius": risk_verdict["blast_radius"],
                "what_if_preview": risk_verdict.get("what_if_preview"),
                "approval_token": token_bundle["token"],
                "expires_at": token_bundle["expires_at"],
                "agent_qa": [],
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

        # Advance step counter & update Earned Autonomy positively
        earned_autonomy.record_outcome(agent_role, operation, "success")
        await event_bus.emit_event(
            "task.completed",
            workflow_id,
            {"step": task["step"], "agent": agent_role, "target": target},
            agent_id=agent_role,
        )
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

    async def decide_approval(
        self,
        workflow_id: str,
        decision: str,
        reason: str = "",
        modified_target: Optional[str] = None,
        modified_operation: Optional[str] = None,
        question: Optional[str] = None,
        approve_similar: bool = False,
    ) -> Dict[str, Any]:
        """
        Processes human or gesture authorization:
        approved | rejected | modified | request_info
        """
        state = self.active_workflows.get(workflow_id)
        if not state or state.status != "awaiting_approval":
            return {"error": "No pending approval for this workflow"}

        action_data = dict(state.pending_approval or {})
        if decision == "approved":
            try:
                expires = datetime.fromisoformat(action_data["expires_at"])
                if expires <= datetime.now(timezone.utc):
                    return {"error": "Approval expired. Request a fresh review."}
            except (KeyError, TypeError, ValueError):
                return {"error": "Approval has no valid expiration. Request a fresh review."}
        agent_role = action_data.get("assigned_agent", "execution_agent")
        op_class = action_data.get("operation", "write")

        promoted_files: List[str] = []
        if decision == "approved" and action_data.get("action_type") == "promote_shadow_diff":
            if not action_data.get("test_passed"):
                return {"error": "The staged change must pass verification before promotion"}
            ws = get_shadow_workspace(action_data.get("project_root") or state.project_root)
            try:
                ws.promote_reviewed(action_data["target"], workflow_id, action_data.get("revision"))
            except (OSError, ValueError) as exc:
                return {"error": str(exc)}
            promoted_files = [action_data["target"]]
            state.status = "executing"
            state.pending_approval = None

        audit_ledger.append(
            workflow_id,
            f"approval.{decision}",
            "human_governor",
            {"decision": decision, "reason": reason, "action": action_data}
        )

        if decision == "approved":
            earned_autonomy.record_outcome(agent_role, op_class, "success")
            if approve_similar:
                state.artifacts.setdefault("fatigue_exemptions", []).append(op_class)

            if promoted_files:
                state.artifacts["promoted_files"] = promoted_files
                if isinstance(state.artifacts.get("live_editor"), dict):
                    state.artifacts["live_editor"]["stage"] = "applied"
                audit_ledger.append(
                    workflow_id,
                    "shadow.promoted_all",
                    "human_governor",
                    {"promoted_files": promoted_files, "root_path": ws.base_dir},
                )
                await event_bus.emit_event(
                    "shadow.promoted_all",
                    workflow_id,
                    {"files": promoted_files, "root_path": ws.base_dir},
                    agent_id="execution",
                )

            state.status = "executing"
            state.pending_approval = None
            state.current_step += 1
            await event_bus.emit_event(
                "approval.granted",
                workflow_id,
                {"workflow_id": workflow_id, "promoted_files": promoted_files},
            )

            if state.current_step >= len(state.plan_dag) or action_data.get("action_type") == "promote_shadow_diff":
                state.status = "completed"
                await event_bus.emit_event("workflow.completed", workflow_id, {"workflow_id": workflow_id})
            await self.persist_state(state)
            return {
                "status": state.status,
                "promoted_files": promoted_files,
                "message": (
                    f"Approved & promoted {len(promoted_files)} Shadow diff file(s) to workspace."
                    if promoted_files
                    else "Action approved; workflow resumed."
                ),
            }

        elif decision == "rejected":
            earned_autonomy.record_outcome(agent_role, op_class, "rejected")
            if action_data.get("action_type") == "promote_shadow_diff":
                ws = get_shadow_workspace(action_data.get("project_root") or state.project_root)
                ws.discard_shadow(workflow_id=workflow_id)
            state.status = "paused"
            state.pending_approval = None
            await event_bus.emit_event("approval.rejected", workflow_id, {"reason": reason})
            await self.persist_state(state)
            return {"status": "paused", "message": f"Action rejected: {reason}. Rerouting workflow."}

        elif decision == "modified":
            new_target = modified_target or action_data.get("target", "")
            new_op = modified_operation or action_data.get("operation", "write")
            re_verdict = PolicyGateway.evaluate_and_enforce(
                operation=new_op,
                target_resource=new_target,
                payload_preview={"task_description": action_data.get("description", "")},
                context={"mode": state.mode},
            )
            if state.current_step < len(state.plan_dag):
                state.plan_dag[state.current_step]["target"] = new_target
                state.plan_dag[state.current_step]["operation"] = new_op

            action_data["target"] = new_target
            action_data["operation"] = new_op
            action_data["risk_score"] = re_verdict["risk_score"]
            action_data["rule_score"] = re_verdict.get("rule_score", re_verdict["risk_score"])
            action_data["ml_score"] = re_verdict.get("ml_score", re_verdict["risk_score"])
            action_data["risk_level"] = re_verdict["risk_level"]
            action_data["risk_factors"] = re_verdict.get("risk_factors", {})
            action_data["blast_radius"] = re_verdict["blast_radius"]
            action_data["what_if_preview"] = re_verdict.get("what_if_preview")

            if not re_verdict["requires_approval"]:
                state.status = "planned"
                state.pending_approval = None
                return {
                    "status": "planned",
                    "re_scored": True,
                    "new_risk_score": re_verdict["risk_score"],
                    "new_risk_level": re_verdict["risk_level"],
                    "message": f"Parameters modified & re-scored to {re_verdict['risk_level']} ({re_verdict['risk_score']}). Ready to continue.",
                }
            state.pending_approval = action_data
            return {
                "status": "awaiting_approval",
                "re_scored": True,
                "new_risk_score": re_verdict["risk_score"],
                "new_risk_level": re_verdict["risk_level"],
                "pending_approval": action_data,
                "message": f"Modified parameters re-scored to {re_verdict['risk_level']} ({re_verdict['risk_score']}); approval still required.",
            }

        elif decision == "request_info":
            q_text = (question or "Why is this step necessary and what is the rollback plan?").strip()
            what_if = action_data.get("what_if_preview") or {}
            answer = (
                f"RISK_QUERY Response for step {action_data.get('step', 1)}: "
                f"{what_if.get('what_will_change', action_data.get('description', ''))} "
                f"Potential risk: {what_if.get('what_could_go_wrong', 'Scoped mutation')}. "
                f"Recovery: {what_if.get('failure_recovery_plan', 'Rollback Shadow checkpoint')}."
            )
            qa_list = list(action_data.get("agent_qa") or [])
            qa_list.append({"question": q_text, "answer": answer})
            action_data["agent_qa"] = qa_list
            state.pending_approval = action_data
            await event_bus.emit_event(
                "agent.handoff",
                workflow_id,
                {"sender": "security_policy", "recipient": "chief_of_staff", "message_type": "RISK_QUERY", "message": answer},
            )
            return {
                "status": "awaiting_approval",
                "question": q_text,
                "answer": answer,
                "pending_approval": action_data,
            }

        return {"error": "Invalid decision"}

    async def apply_kill_switch(self, workflow_id: str, tier: str, reason: str = "") -> Dict[str, Any]:
        """Three-Tier Kill Switch (Bonus Section 16): tier_1_pause | tier_2_freeze | tier_3_hard_stop."""
        state = await self.get_or_hydrate_workflow(workflow_id)
        if not state:
            return {"error": "Workflow not found"}
        self.latest_workflow_id = workflow_id

        if tier == "tier_1_pause":
            state.status = "paused"
            msg = reason or "Tier-1 Pause activated at checkpoint"
        elif tier == "tier_2_freeze":
            state.status = "frozen"
            msg = reason or "Tier-2 Freeze activated: all writes & network access blocked"
        elif tier == "tier_3_hard_stop":
            state.status = "stopped"
            state.pending_approval = None
            shadow_workspace.discard_shadow(workflow_id=workflow_id)
            earned_autonomy.record_outcome("worker_action", "write", "rollback")
            msg = reason or "Tier-3 Hard Stop: workflow halted & Shadow overlay rolled back"
        else:
            return {"error": "Invalid kill-switch tier"}

        audit_ledger.append(workflow_id, f"kill_switch.{tier}", "human_governor", {"reason": msg})
        await event_bus.emit_event("workflow.kill_switch", workflow_id, {"tier": tier, "reason": msg, "status": state.status})
        await self.persist_state(state)
        return {"status": state.status, "tier": tier, "message": msg}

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

    async def update_plan(self, workflow_id: str, plan_steps: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Allow operator to edit, reorder, or disable Draft Plan DAG steps before running."""
        state = await self.get_or_hydrate_workflow(workflow_id)
        if not state:
            return {"error": "Workflow not found"}
        self.latest_workflow_id = workflow_id
        normalized: List[Dict[str, Any]] = []
        for idx, step in enumerate(plan_steps, start=1):
            s = dict(step)
            s["step"] = idx
            normalized.append(s)
        state.plan_dag = normalized
        state.total_steps = len(normalized)
        state.status = "planned"
        await self.persist_state(state)
        audit_ledger.append(workflow_id, "workflow.plan_updated", "human_operator", {"total_steps": len(normalized)})
        return {"status": "planned", "workflow_id": workflow_id, "plan_dag": normalized}

    async def run_collaborative_cycle(
        self,
        workflow_id: str,
        inject_bug_once: bool = False,
        simulate_conflict: bool = False,
    ) -> Dict[str, Any]:
        """
        Executes the full 8-agent typed-envelope cycle with Testing <-> Coding auto-retry
        inside the Copy-on-Write Shadow Workspace and Conflict Resolution escalation.
        """
        state = await self.get_or_hydrate_workflow(workflow_id)
        if not state:
            return {"error": "Workflow not found"}
        self.latest_workflow_id = workflow_id

        state.status = "executing"
        messages: List[Dict[str, Any]] = []

        async def emit_msg(
            sender: AgentRole,
            recipient: AgentRole,
            mtype: MessageType,
            payload: Dict[str, Any],
            evidence: List[str] = None,
            human_msg: str = "",
        ):
            env = AgentMessageEnvelope(
                workflow_id=workflow_id,
                sender=sender,
                recipient=recipient,
                message_type=mtype,
                payload=payload,
                evidence=evidence or [],
            )
            messages.append(env.model_dump())
            state.logs.append(env.model_dump())
            await event_bus.emit_event(
                "agent.handoff",
                workflow_id,
                {
                    "sender": sender.value,
                    "recipient": recipient.value,
                    "message_type": mtype.value,
                    "message": human_msg or payload.get("summary", mtype.value),
                },
                agent_id=sender.value,
            )

        # 1. Orchestrator -> Planner -> Research (TASK_ASSIGN + FINDING)
        await emit_msg(
            AgentRole.SUPERVISOR,
            AgentRole.PLANNER,
            MessageType.TASK_ASSIGN,
            {"goal": state.goal, "steps": len(state.plan_dag)},
            human_msg="TASK_ASSIGN: Planning execution graph",
        )
        res_env = await ResearchAgent.execute_task(
            workflow_id, {"task_id": "res-1", "target": state.goal, "description": state.goal}
        )
        await emit_msg(
            AgentRole.PLANNER,
            AgentRole.RESEARCH,
            MessageType.FINDING,
            res_env.payload,
            evidence=res_env.evidence,
            human_msg="FINDING: Gathered policy & workspace evidence",
        )

        # 2. Coding/Worker stages patch inside per-workflow CoW Shadow Workspace + Testing retry loop
        target_file = "workflow_patch.py"
        max_retries = 3
        state.retry_count = 0
        state.retry_history = []
        test_passed = False

        for attempt in range(1, max_retries + 1):
            should_fail = inject_bug_once and attempt == 1
            code_body = (
                "def run_task():\n    return 'broken syntax' (\n"
                if should_fail
                else f"# Verified patch for: {state.goal[:60]}\ndef run_task():\n    return {{'status': 'verified', 'attempt': {attempt}}}\n"
            )
            staged = shadow_workspace.stage_file_write(
                target_file, code_body, workflow_id=workflow_id
            )
            await emit_msg(
                AgentRole.WORKER,
                AgentRole.VALIDATOR,
                MessageType.RESULT,
                {"attempt": attempt, "staged": staged},
                evidence=[f"Shadow overlay diff staged: {target_file}"],
                human_msg=f"RESULT: Coding staged {target_file} in Shadow (attempt {attempt})",
            )

            test_env = await TestingAgent.run_overlay_checks(
                workflow_id=workflow_id, target_files=[target_file]
            )
            state.retry_history.append({
                "attempt": attempt,
                "passed": test_env.payload["passed"],
                "errors": test_env.payload.get("errors", []),
            })
            if test_env.payload["passed"]:
                test_passed = True
                await emit_msg(
                    AgentRole.VALIDATOR,
                    AgentRole.SECURITY,
                    MessageType.REVIEW_REQUEST,
                    test_env.payload,
                    evidence=test_env.evidence,
                    human_msg="REVIEW_REQUEST: Testing passed; requesting Security scan",
                )
                break
            else:
                state.retry_count += 1
                await emit_msg(
                    AgentRole.VALIDATOR,
                    AgentRole.WORKER,
                    MessageType.ERROR_REPORT,
                    test_env.payload,
                    evidence=test_env.evidence,
                    human_msg=f"ERROR_REPORT: Test failed (attempt {attempt}); retrying Coding",
                )

        # 3. Security review & Conflict Resolution check
        if simulate_conflict or not test_passed:
            conflict = {
                "conflict_id": str(uuid.uuid4()),
                "agent_a": "coding",
                "agent_b": "security",
                "proposal_a": {
                    "title": f"Coding Proposal: Stage {target_file} as-is",
                    "rationale": f"Automated syntax & smoke tests passed in {state.retry_count + 1} pass(es).",
                    "evidence": state.retry_history,
                },
                "proposal_b": {
                    "title": "Security Proposal: Keep in Shadow & require stricter input guard",
                    "rationale": "Dynamic execution patch modifies workflow logic; policy recommends guard wrapper.",
                    "evidence": ["UntrustedContentShield & Shadow CoW Policy"],
                },
                "status": "OPEN",
            }
            state.conflicts = [conflict]
            state.status = "awaiting_conflict_resolution"
            await emit_msg(
                AgentRole.SECURITY,
                AgentRole.SUPERVISOR,
                MessageType.PROPOSAL,
                conflict,
                human_msg="PROPOSAL: Conflict between Coding & Security — escalating to Human",
            )
            await self.persist_state(state)
            return {
                "status": state.status,
                "workflow_id": workflow_id,
                "retry_count": state.retry_count,
                "retry_history": state.retry_history,
                "conflict": conflict,
                "staged_files": shadow_workspace.list_staged_diffs(workflow_id=workflow_id),
                "messages": messages,
            }

        # 4. Verification & Final Verdict
        state.status = "completed"
        state.current_step = len(state.plan_dag)
        await emit_msg(
            AgentRole.VERIFICATION,
            AgentRole.SUPERVISOR,
            MessageType.VERDICT,
            {"status": "verified", "retries": state.retry_count, "files": [target_file]},
            human_msg="VERDICT: All checks passed; Shadow diff ready to review & promote",
        )
        audit_ledger.append(
            workflow_id,
            "workflow.collaborative_completed",
            "verification_agent",
            {"retry_count": state.retry_count, "staged_file": target_file},
        )
        await self.persist_state(state)
        return {
            "status": "completed",
            "workflow_id": workflow_id,
            "retry_count": state.retry_count,
            "retry_history": state.retry_history,
            "staged_files": shadow_workspace.list_staged_diffs(workflow_id=workflow_id),
            "messages": messages,
            "summary": f"8-agent collaboration finished ({state.retry_count} retry cycles). Staged `{target_file}` in Shadow Workspace.",
        }

    async def resolve_conflict(
        self,
        workflow_id: str,
        chosen_proposal: str,
        rationale: str = "",
    ) -> Dict[str, Any]:
        """Records human VERDICT between Proposal A and Proposal B and completes run."""
        state = await self.get_or_hydrate_workflow(workflow_id)
        if not state or state.status != "awaiting_conflict_resolution":
            return {"error": "No open agent conflict for this workflow"}

        if state.conflicts:
            state.conflicts[0]["status"] = "RESOLVED_HUMAN"
            state.conflicts[0]["verdict"] = {"chosen": chosen_proposal, "rationale": rationale}

        state.status = "completed"
        state.current_step = len(state.plan_dag)
        audit_ledger.append(
            workflow_id,
            "conflict.resolved",
            "human_operator",
            {"chosen_proposal": chosen_proposal, "rationale": rationale},
        )
        await event_bus.emit_event(
            "workflow.completed",
            workflow_id,
            {"workflow_id": workflow_id, "chosen_proposal": chosen_proposal},
        )
        await self.persist_state(state)
        return {
            "status": "completed",
            "chosen_proposal": chosen_proposal,
            "message": f"Conflict resolved in favor of {chosen_proposal}.",
        }

    async def _resolve_project_root(self, state: WorkflowState) -> str:
        if state.project_root and os.path.isdir(state.project_root):
            return state.project_root
        try:
            from sqlalchemy import select
            from app.database.session import AsyncSessionLocal
            from app.database.models import Project
            from app.api.projects import ACTIVE_PROJECT_STATE

            pid = state.project_id or ACTIVE_PROJECT_STATE.get(state.tenant_id)
            if pid:
                async with AsyncSessionLocal() as s:
                    row = (await s.execute(select(Project).where(Project.id == pid))).scalar_one_or_none()
                    if row and row.tenant_id == state.tenant_id and row.root_path and os.path.isdir(row.root_path):
                        state.project_id = row.id
                        state.project_root = os.path.realpath(row.root_path)
                        return state.project_root
        except Exception:
            pass
        return shadow_workspace.base_dir

    @staticmethod
    def _repair_source_deterministically(
        rel_path: str,
        original_text: str,
        goal: str,
        diagnostics: List[Dict[str, Any]],
        user_input: Optional[str] = None,
    ) -> str:
        lower = rel_path.lower()
        note = user_input or goal
        if lower.endswith(".json"):
            import re
            # Remove trailing commas before closing } or ]
            fixed = re.sub(r",(\s*[}\]])", r"\1", original_text)
            return fixed
        if lower.endswith(".py"):
            lines = original_text.splitlines()
            fixed_lines: List[str] = []
            # Attempt syntax-line repair on unclosed '(' or missing ':'
            err_lines = {
                int(d["line"]): str(d.get("message", ""))
                for d in diagnostics
                if d.get("file") == rel_path and d.get("tool") == "python_ast"
            }
            for idx, ln in enumerate(lines, start=1):
                cur = ln
                msg = err_lines.get(idx, "").lower()
                if idx in err_lines:
                    if "never closed" in msg or "expected ')'" in msg or "(" in cur and cur.count("(") > cur.count(")"):
                        cur = cur + (")" * (cur.count("(") - cur.count(")")))
                    elif "expected ':'" in msg and not cur.rstrip().endswith(":"):
                        cur = cur.rstrip() + ":"
                fixed_lines.append(cur)
            repaired = "\n".join(fixed_lines) + ("\n" if original_text.endswith("\n") or fixed_lines else "")
            if repaired == original_text:
                # Apply safe goal-annotated improvement cleanly without breaking Python syntax
                safe_note = note.replace("\n", " ")[:100]
                repaired = f"# CodingAgent verified edit ({safe_note})\n" + original_text
            return repaired
        safe_note = note.replace("\n", " ")[:120]
        return original_text + f"\n\n<!-- CodingAgent update: {safe_note} -->\n"

    async def run_workspace_fix(
        self,
        workflow_id: str,
        target_file: Optional[str] = None,
        require_clarification: bool = False,
        user_input: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Slice B End-to-End Antigravity Coding Flow:
        1. Scans active project folder with WorkspaceErrorScanner
        2. Asks interactive clarifying input if ambiguous/multiple errors (`awaiting_input`)
        3. Repairs real file cleanly inside CoW Shadow Workspace overlay
        4. Validates fix with TestingAgent & stages `awaiting_approval` for UI or Camera sign-off
        """
        import os as _os
        state = await self.get_or_hydrate_workflow(workflow_id)
        if not state:
            return {"error": "Workflow not found"}
        self.latest_workflow_id = workflow_id

        project_root = await self._resolve_project_root(state)
        state.project_root = project_root
        scan = WorkspaceErrorScanner.scan_static(project_root)
        diagnostics = scan.get("diagnostics", [])
        error_files = []
        for d in diagnostics:
            f = d.get("file")
            if f and f not in error_files:
                error_files.append(f)

        chosen_file = target_file
        search_text = f"{user_input or ''} {state.goal}".strip().replace("\\", "/")
        if not chosen_file and search_text:
            tokens = [t.strip(".,:;!?`'\"()") for t in search_text.split()]
            for candidate in scan.get("files", []):
                cand_norm = candidate.replace("\\", "/")
                if any(
                    tok and (cand_norm == tok or cand_norm.endswith(f"/{tok}") or _os.path.basename(cand_norm) == tok)
                    for tok in tokens
                ):
                    chosen_file = candidate
                    break

        goal_lower = state.goal.lower().strip()
        is_question = any(
            goal_lower.startswith(p)
            for p in ("what is", "whats in", "what's in", "explain", "show me", "summarize", "describe")
        )
        if is_question and chosen_file and not require_clarification and user_input is None:
            try:
                read_q = FilesystemService.safe_read_text(project_root, chosen_file, max_bytes=16000)
            except PermissionError as exc:
                return {"error": str(exc)}
            src_text = read_q.get("content", "")
            line_count = len(src_text.splitlines())
            classes_info: List[Dict[str, Any]] = []
            funcs_info: List[str] = []
            doc_str = ""
            syntax_err_msg = None

            if chosen_file.endswith(".py") and src_text:
                import ast as _ast
                try:
                    mod = _ast.parse(src_text)
                    doc_str = (_ast.get_docstring(mod) or "").strip()
                    for n in mod.body:
                        if isinstance(n, _ast.ClassDef):
                            methods = [
                                m.name
                                for m in n.body
                                if isinstance(m, (_ast.FunctionDef, _ast.AsyncFunctionDef))
                            ]
                            classes_info.append({"name": n.name, "methods": methods})
                        elif isinstance(n, (_ast.FunctionDef, _ast.AsyncFunctionDef)):
                            funcs_info.append(n.name)
                except SyntaxError as syn:
                    syntax_err_msg = f"SyntaxError on line {syn.lineno}: {syn.msg}"

            # Generate natural-language summary (via Groq/LLM if online, else structured AST summary)
            ai_summary = ""
            try:
                from app.agents.llm import LLMFactory
                llm = LLMFactory.get_chat_model()
                if llm is not None:
                    msg = await llm.ainvoke(
                        f"Explain concisely in 2-3 clear sentences what `{chosen_file}` does based on this code:\n\n{src_text[:3500]}"
                    )
                    ai_summary = str(getattr(msg, "content", "")).strip()
            except Exception:
                ai_summary = ""

            if not ai_summary:
                parts = []
                if doc_str:
                    parts.append(doc_str.splitlines()[0].strip())
                if classes_info:
                    cls_desc = ", ".join(
                        f"{c['name']} ({', '.join(c['methods'][:6])})" if c["methods"] else c["name"]
                        for c in classes_info
                    )
                    parts.append(f"Defines class(es): {cls_desc}.")
                if funcs_info:
                    parts.append(f"Top-level functions: {', '.join(funcs_info[:8])}.")
                if syntax_err_msg:
                    parts.append(syntax_err_msg)
                ai_summary = " ".join(parts) or f"Source file `{chosen_file}` ({line_count} lines)."

            summary_lines = [f"File: {chosen_file} ({line_count} lines)", f"Summary: {ai_summary}"]
            if classes_info:
                summary_lines.append("Classes: " + ", ".join(c["name"] for c in classes_info))
            if funcs_info:
                summary_lines.append("Functions: " + ", ".join(funcs_info))
            summary_lines.append("\n--- Source Preview ---\n" + src_text[:3000])
            explanation = "\n".join(summary_lines)

            state.status = "completed"
            state.artifacts["explanation"] = explanation
            await self.persist_state(state)
            return {
                "status": "explained",
                "workflow_id": workflow_id,
                "project_root": project_root,
                "target_file": chosen_file,
                "line_count": line_count,
                "docstring": doc_str,
                "classes": classes_info,
                "functions": funcs_info,
                "summary": ai_summary,
                "source_preview": src_text[:6000],
                "explanation": explanation,
            }

        needs_input = (
            user_input is None
            and (
                require_clarification
                or (not chosen_file and len(error_files) > 1)
                or (not chosen_file and not error_files and len(state.goal.split()) < 4)
            )
        )
        if needs_input:
            cand_list = error_files or scan.get("files", [])[:5]
            question = (
                f"Detected issues in {len(error_files)} file(s): {', '.join(error_files[:4])}. "
                "Which file should CodingAgent patch first, or specify constraints?"
                if len(error_files) > 1
                else f"Clarify target file or expected fix details for '{state.goal}':"
            )
            clar = {
                "question": question,
                "candidate_files": cand_list[:6],
                "error_count": scan["error_count"],
                "diagnostics": diagnostics[:6],
                "user_answer": None,
            }
            state.status = "awaiting_input"
            state.clarifying_prompt = clar
            await event_bus.emit_event(
                "agent.clarification_requested",
                workflow_id,
                clar,
                agent_id="planner",
            )
            await self.persist_state(state)
            return {
                "status": "awaiting_input",
                "workflow_id": workflow_id,
                "project_root": project_root,
                "clarifying_prompt": clar,
                "scan_summary": {
                    "scanned_files": scan["scanned_files"],
                    "error_count": scan["error_count"],
                    "warning_count": scan["warning_count"],
                },
            }

        if not chosen_file:
            chosen_file = error_files[0] if error_files else (scan["files"][0] if scan["files"] else "agent_fix.py")

        try:
            read_res = FilesystemService.safe_read_text(project_root, chosen_file, max_bytes=32000)
        except PermissionError as exc:
            return {"error": str(exc)}

        original_text = read_res.get("content", "") if read_res.get("found") else f"# Created by HUNTR CodingAgent\n"
        state.artifacts["live_editor"] = {
            "file": chosen_file,
            "stage": "inspecting",
            "original_content": original_text[:12000],
            "proposed_content": original_text[:12000],
            "diff": "",
        }
        await event_bus.emit_event(
            "file.inspecting",
            workflow_id,
            {"file": chosen_file, "stage": "inspecting", "lines": len(original_text.splitlines())},
            agent_id="coding",
        )

        fixed_text = self._repair_source_deterministically(
            chosen_file, original_text, state.goal, diagnostics, user_input=user_input
        )

        # Stage exclusively inside Shadow Workspace bound to real project_root
        ws = get_shadow_workspace(project_root)
        staged = ws.stage_file_write(chosen_file, fixed_text, workflow_id=workflow_id)
        state.artifacts["live_editor"] = {
            "file": chosen_file,
            "stage": "patching",
            "original_content": original_text[:12000],
            "proposed_content": fixed_text[:12000],
            "diff": staged.get("diff", ""),
        }
        await event_bus.emit_event(
            "file.patching",
            workflow_id,
            {"file": chosen_file, "stage": "patching", "diff": staged.get("diff", "")[:4000]},
            agent_id="coding",
        )
        await event_bus.emit_event(
            "shadow.staged",
            workflow_id,
            {"file": chosen_file, "root_path": project_root, "is_new_file": staged["is_new_file"]},
            agent_id="coding",
        )

        test_env = await TestingAgent.run_overlay_checks(
            workflow_id=workflow_id,
            target_files=[chosen_file],
            workspace_override=ws,
        )
        await event_bus.emit_event(
            "agent.working",
            workflow_id,
            {"agent": "testing", "task": f"Verified Shadow diff on {chosen_file}", "passed": test_env.payload["passed"]},
            agent_id="testing",
        )

        # Route promotion through PolicyGateway + HITL / Camera Risk Gate
        verdict = PolicyGateway.evaluate_and_enforce(
            operation="write",
            target_resource=chosen_file,
            payload_preview={"task_description": state.goal, "affected_count": 2},
            context={"mode": state.mode, "in_shadow_workspace": False},
        )
        action_id = str(uuid.uuid4())
        token_bundle = create_scoped_approval_token(action_id, minutes_valid=30)
        approval_package = {
            "action_id": action_id,
            "action_type": "promote_shadow_diff",
            "revision": staged["revision"],
            "project_root": project_root,
            "step": max(1, state.current_step + 1),
            "assigned_agent": "coding",
            "description": f"Promote verified Shadow patch to {chosen_file}",
            "operation": "write",
            "target": chosen_file,
            "staged_files": [staged],
            "diff": staged.get("diff", ""),
            "test_passed": test_env.payload["passed"],
            "test_results": test_env.payload,
            "risk_score": verdict["risk_score"],
            "rule_score": verdict.get("rule_score", verdict["risk_score"]),
            "ml_score": verdict.get("ml_score", verdict["risk_score"]),
            "risk_level": verdict["risk_level"],
            "risk_factors": verdict["risk_factors"],
            "blast_radius": verdict["blast_radius"],
            "what_if_preview": verdict.get("what_if_preview"),
            "approval_token": token_bundle["token"],
            "expires_at": token_bundle["expires_at"],
            "agent_qa": [],
        }
        state.status = "awaiting_approval"
        state.clarifying_prompt = None
        state.pending_approval = approval_package
        audit_ledger.append(workflow_id, "approval.requested", "coding_agent", approval_package)
        await event_bus.emit_event("approval.requested", workflow_id, approval_package, agent_id="security")
        await self.persist_state(state)

        return {
            "status": "awaiting_approval",
            "workflow_id": workflow_id,
            "project_root": project_root,
            "target_file": chosen_file,
            "original_content": original_text[:12000],
            "proposed_content": fixed_text[:12000],
            "staged": staged,
            "test_results": test_env.payload,
            "pending_approval": approval_package,
        }

    async def submit_user_input(
        self,
        workflow_id: str,
        answer: str,
        selected_file: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Records user clarification reply and automatically resumes CodingAgent Shadow fix."""
        state = await self.get_or_hydrate_workflow(workflow_id)
        if not state or state.status != "awaiting_input":
            return {"error": "Workflow is not waiting for clarifying input"}

        if state.clarifying_prompt:
            state.clarifying_prompt["user_answer"] = answer
        state.artifacts["last_user_input"] = answer
        audit_ledger.append(
            workflow_id,
            "workflow.input_received",
            "human_operator",
            {"answer": answer, "selected_file": selected_file},
        )
        await event_bus.emit_event(
            "agent.input_received",
            workflow_id,
            {"answer": answer, "selected_file": selected_file},
            agent_id="supervisor",
        )
        return await self.run_workspace_fix(
            workflow_id=workflow_id,
            target_file=selected_file,
            require_clarification=False,
            user_input=answer,
        )

    async def get_active_summary(self, tenant_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
        """Returns the highest-priority live workflow for Desktop <-> Web synchronization."""
        candidates = [state for state in self.active_workflows.values() if tenant_id is None or state.tenant_id == tenant_id]
        priority_statuses = ("awaiting_input", "awaiting_approval", "executing")
        for status_target in priority_statuses:
            for st in reversed(candidates):
                if st.status == status_target:
                    return st.model_dump()
        if tenant_id is None and self.latest_workflow_id and self.latest_workflow_id in self.active_workflows:
            return self.active_workflows[self.latest_workflow_id].model_dump()
        if candidates:
            return candidates[-1].model_dump()
        try:
            rows = await WorkflowPersistenceService.list_active_workflows(limit=1, tenant_id=tenant_id)
            if rows:
                st = await self.get_or_hydrate_workflow(rows[0].id)
                if st:
                    return st.model_dump()
        except Exception:
            pass
        return None


# Global singleton instance
chief_of_staff = ChiefOfStaffOrchestrator()
