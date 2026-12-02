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


class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(255), nullable=False)
    plan_tier = Column(String(50), default="pro")  # free, pro, enterprise
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    users = relationship("User", back_populates="tenant", cascade="all, delete-orphan")


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    tenant_id = Column(String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="operator")  # admin, operator, auditor
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    tenant = relationship("Tenant", back_populates="users")
    workflows = relationship("Workflow", back_populates="user")
    devices = relationship("PairedDevice", back_populates="user")


class PairedDevice(Base):
    __tablename__ = "paired_devices"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    device_name = Column(String(255), nullable=False)
    pairing_code = Column(String(10), nullable=True)
    public_key_ed25519 = Column(Text, nullable=True)
    status = Column(String(50), default="pending")  # pending, paired, revoked
    last_heartbeat = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="devices")


class Workflow(Base):
    __tablename__ = "workflows"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    mode = Column(String(50), nullable=False)  # chief_of_staff, business_ops, deep_research, it_admin
    goal = Column(Text, nullable=False)
    status = Column(String(50), default="created", index=True)  # created, planned, executing, paused, awaiting_approval, completed, failed, stopped
    budget_limit_usd = Column(Float, default=5.00)
    budget_consumed_usd = Column(Float, default=0.00)
    checkpoint_state = Column(JSON, default=dict)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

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
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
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
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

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
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class OutboxEvent(Base):
    """Transactional Outbox table ensuring zero lost Socket.IO / Redis Stream events."""
    __tablename__ = "outbox_events"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workflow_id = Column(String(36), nullable=False, index=True)
    event_type = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    status = Column(String(32), default="pending", index=True)  # pending, published, failed
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    published_at = Column(DateTime, nullable=True)
