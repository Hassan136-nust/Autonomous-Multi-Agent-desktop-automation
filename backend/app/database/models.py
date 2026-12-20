# -*- coding: utf-8 -*-
"""
Database Models for Workflows, Agents, Governance & Approvals
"""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Float, Integer, Boolean, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship

from app.database.session import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(255), nullable=False)
    plan_tier = Column(String(50), default="pro")  # free, pro, enterprise
    created_at = Column(DateTime, default=utc_now_naive)

    users = relationship("User", back_populates="tenant", cascade="all, delete-orphan")
    projects = relationship("Project", back_populates="tenant", cascade="all, delete-orphan")


class Project(Base):
    """Scoped workspace/repository root with allowed commands and policy profile (Phase 1)."""
    __tablename__ = "projects"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    tenant_id = Column(String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=True)
    name = Column(String(255), nullable=False)
    root_path = Column(Text, nullable=False, default="./sandbox")
    repo_url = Column(Text, nullable=True)
    policy_profile = Column(String(100), default="default-zero-trust")
    allowed_commands = Column(JSON, default=list)
    created_at = Column(DateTime, default=utc_now_naive)

    tenant = relationship("Tenant", back_populates="projects")


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    tenant_id = Column(String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="operator")  # admin, operator, auditor
    created_at = Column(DateTime, default=utc_now_naive)

    tenant = relationship("Tenant", back_populates="users")
    workflows = relationship("Workflow", back_populates="user")
    devices = relationship("PairedDevice", back_populates="user")


class BrowserSession(Base):
    __tablename__ = "browser_sessions"

    digest = Column(String(64), primary_key=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)


class PairedDevice(Base):
    __tablename__ = "paired_devices"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    device_name = Column(String(255), nullable=False)
    pairing_code = Column(String(10), nullable=True)
    public_key_ed25519 = Column(Text, nullable=True)
    status = Column(String(50), default="pending")  # pending, paired, revoked
    last_heartbeat = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now_naive)

    user = relationship("User", back_populates="devices")


class Workflow(Base):
    __tablename__ = "workflows"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    tenant_id = Column(String(36), nullable=True, index=True)
    project_id = Column(String(36), nullable=True, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    mode = Column(String(50), nullable=False)  # chief_of_staff, business_ops, deep_research, it_admin
    goal = Column(Text, nullable=False)
    status = Column(String(50), default="created", index=True)  # created, planned, executing, paused, awaiting_approval, completed, failed, stopped
    budget_limit_usd = Column(Float, default=5.00)
    budget_consumed_usd = Column(Float, default=0.00)
    checkpoint_state = Column(JSON, default=dict)
    created_at = Column(DateTime, default=utc_now_naive)
    updated_at = Column(DateTime, default=utc_now_naive, onupdate=utc_now_naive)

    user = relationship("User", back_populates="workflows")
    tasks = relationship("Task", back_populates="workflow", cascade="all, delete-orphan")
    actions = relationship("Action", back_populates="workflow", cascade="all, delete-orphan")


class Task(Base):
    __tablename__ = "tasks"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(36), ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False, index=True)
    step_number = Column(Integer, default=1)
    assigned_agent = Column(String(100), nullable=False)
    task_description = Column(Text, nullable=False)
    status = Column(String(50), default="pending")  # pending, running, completed, failed
    dependencies = Column(JSON, default=list)  # list of task_ids
    output_artifacts = Column(JSON, default=dict)
    created_at = Column(DateTime, default=utc_now_naive)
    completed_at = Column(DateTime, nullable=True)

    workflow = relationship("Workflow", back_populates="tasks")


class Action(Base):
    __tablename__ = "actions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(36), ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False, index=True)
    task_id = Column(String(36), ForeignKey("tasks.id", ondelete="CASCADE"), nullable=True)
    agent_role = Column(String(100), nullable=False)
    action_type = Column(String(100), nullable=False)  # read, write, delete, shell_exec, form_submit, network_post
    target_resource = Column(Text, nullable=False)
    payload_preview = Column(JSON, default=dict)
    risk_score = Column(Float, nullable=False)
    risk_level = Column(String(20), nullable=False)  # low, medium, high, critical
    risk_factors = Column(JSON, nullable=False)
    status = Column(String(50), default="classified")  # auto_allowed, awaiting_approval, approved, rejected, executed, failed
    created_at = Column(DateTime, default=utc_now_naive)

    workflow = relationship("Workflow", back_populates="actions")
    approval = relationship("Approval", back_populates="action", uselist=False, cascade="all, delete-orphan")


class Approval(Base):
    __tablename__ = "approvals"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    action_id = Column(String(36), ForeignKey("actions.id", ondelete="CASCADE"), unique=True, nullable=False)
    workflow_id = Column(String(36), ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False)
    decision = Column(String(50), default="pending")  # pending, approved, rejected, modified
    decided_by = Column(String(255), nullable=True)  # user email or gesture_trigger
    feedback_reason = Column(Text, nullable=True)
    token_signature = Column(Text, nullable=True)
    expires_at = Column(DateTime, nullable=False)
    decided_at = Column(DateTime, nullable=True)

    action = relationship("Action", back_populates="approval")


class AuditLedgerEntry(Base):
    """Persistent SHA-256 hash-chained audit ledger table (Section 4.1 #8)."""
    __tablename__ = "audit_ledger"

    id = Column(Integer, primary_key=True, autoincrement=True)
    workflow_id = Column(String(36), ForeignKey("workflows.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(100), nullable=False)
    actor = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    prev_hash = Column(String(64), nullable=False)
    hash = Column(String(64), nullable=False)
    created_at = Column(DateTime, default=utc_now_naive)


class AuditChainRecord(Base):
    """Restart-safe SHA-256 audit chain table accepting both workflow UUIDs and system scopes."""
    __tablename__ = "audit_chain_records"

    entry_index = Column(Integer, primary_key=True)
    timestamp = Column(String(64), nullable=False)
    workflow_id = Column(String(64), nullable=False, index=True)
    event_type = Column(String(100), nullable=False)
    actor = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    prev_hash = Column(String(64), nullable=False)
    hash = Column(String(64), nullable=False)


class AgentMessageRecord(Base):
    """Persisted typed inter-agent message envelopes (Phase 2)."""
    __tablename__ = "agent_messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(64), nullable=False, index=True)
    task_id = Column(String(64), nullable=True)
    sender = Column(String(64), nullable=False)
    recipient = Column(String(64), nullable=False)
    message_type = Column(String(40), nullable=False)
    payload = Column(JSON, default=dict)
    confidence = Column(Float, default=1.0)
    evidence_ref = Column(JSON, default=list)
    created_at = Column(DateTime, default=utc_now_naive)


class ShadowCheckpointRecord(Base):
    """Copy-on-Write Shadow Workspace overlay checkpoint history (Phase 2)."""
    __tablename__ = "shadow_checkpoints"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(64), nullable=False, index=True)
    overlay_path = Column(Text, nullable=False)
    diff_summary = Column(Text, default="")
    files_changed = Column(JSON, default=list)
    status = Column(String(32), default="STAGED")  # STAGED|TESTED_PASS|TESTED_FAIL|PROMOTED|DISCARDED
    created_at = Column(DateTime, default=utc_now_naive)


class WorkflowConflictRecord(Base):
    """Side-by-side agent PROPOSAL conflict escalation records (Phase 2)."""
    __tablename__ = "workflow_conflicts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(64), nullable=False, index=True)
    agent_a = Column(String(64), nullable=False)
    agent_b = Column(String(64), nullable=False)
    proposal_a = Column(JSON, default=dict)
    proposal_b = Column(JSON, default=dict)
    resolution_status = Column(String(32), default="OPEN")  # OPEN|RESOLVED_AUTO|RESOLVED_HUMAN
    verdict = Column(JSON, default=dict)
    created_at = Column(DateTime, default=utc_now_naive)


class AgentTrustRecord(Base):
    """Earned Autonomy trust score persistence per agent & action class (Phase 3)."""
    __tablename__ = "agent_trust_records"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    agent_role = Column(String(64), nullable=False, index=True)
    action_class = Column(String(64), nullable=False)
    success_count = Column(Integer, default=0)
    rejection_count = Column(Integer, default=0)
    rollback_count = Column(Integer, default=0)
    trust_score = Column(Float, default=0.5)
    granted_tier = Column(String(40), default="human_gated")
    updated_at = Column(DateTime, default=utc_now_naive, onupdate=utc_now_naive)


class ApprovalFatigueRule(Base):
    """Narrow-scope batching exemptions to prevent approval fatigue (Phase 3)."""
    __tablename__ = "approval_fatigue_rules"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(64), nullable=False, index=True)
    action_pattern = Column(String(120), nullable=False)
    remaining_uses = Column(Integer, default=5)
    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=utc_now_naive)


class OutboxEvent(Base):
    """Transactional Outbox table ensuring zero lost Socket.IO / Redis Stream events."""
    __tablename__ = "outbox_events"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(36), nullable=False, index=True)
    event_type = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    status = Column(String(32), default="pending", index=True)  # pending, published, failed
    created_at = Column(DateTime, default=utc_now_naive)
    published_at = Column(DateTime, nullable=True)


class WorkflowEventLogRecord(Base):
    """Immutable chronological Section 10.3 event log for 3D Universe Replay Theater."""
    __tablename__ = "workflow_event_log"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    schema_version = Column(String(16), default="1.0", nullable=False)
    workflow_id = Column(String(36), nullable=False, index=True)
    event_type = Column(String(100), nullable=False, index=True)
    agent_id = Column(String(64), default="system", nullable=False)
    sequence_no = Column(Integer, nullable=False, default=1)
    payload = Column(JSON, default=dict, nullable=False)
    timestamp = Column(DateTime, default=utc_now_naive, index=True)


class EvalBenchmarkRun(Base):
    """Persisted Section 14 benchmark evaluation runs (Risk F1, Injection, Security Red-Team)."""
    __tablename__ = "eval_benchmark_runs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    suite_name = Column(String(64), nullable=False, index=True)
    total_cases = Column(Integer, default=0, nullable=False)
    passed_cases = Column(Integer, default=0, nullable=False)
    pass_rate_pct = Column(Float, default=0.0, nullable=False)
    macro_f1 = Column(Float, nullable=True)
    baseline_macro_f1 = Column(Float, nullable=True)
    avg_latency_ms = Column(Float, default=0.0, nullable=False)
    p95_latency_ms = Column(Float, default=0.0, nullable=False)
    metrics_json = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime, default=utc_now_naive, index=True)

class WorkflowDispatch(Base):
    """One queued execution per workflow, including its replayable response."""
    __tablename__ = "workflow_dispatch"
    workflow_id = Column(String(36), ForeignKey("workflows.id"), primary_key=True)
    operation = Column(String(32), nullable=False)
    result = Column(JSON, nullable=True)


class GithubConnection(Base):
    __tablename__ = "github_connections"
    owner = Column(String(320), primary_key=True)
    login = Column(String(100), nullable=False)
    encrypted_token = Column(Text, nullable=False)


class DesktopRoutine(Base):
    __tablename__ = "desktop_routines"
    id = Column(String(36), primary_key=True)
    owner = Column(String(320), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    steps = Column(JSON, nullable=False)


class RoutineFeedback(Base):
    __tablename__ = "routine_feedback"
    routine_id = Column(String(36), ForeignKey("desktop_routines.id", ondelete="CASCADE"), primary_key=True)
    examples = Column(JSON, nullable=False)
