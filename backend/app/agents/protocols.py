# -*- coding: utf-8 -*-
"""
Strongly-Typed Multi-Agent Collaboration Protocol
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field


class MessageType(str, Enum):
    TASK_ASSIGN = "TASK_ASSIGN"
    RESULT = "RESULT"
    FINDING = "FINDING"
    ERROR_REPORT = "ERROR_REPORT"
    REVIEW_REQUEST = "REVIEW_REQUEST"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    SECURITY_ALERT = "SECURITY_ALERT"
    RISK_QUERY = "RISK_QUERY"
    PROPOSAL = "PROPOSAL"
    VERDICT = "VERDICT"


class AgentRole(str, Enum):
    SUPERVISOR = "chief_of_staff"
    PLANNER = "planner"
    RESEARCH = "research_intelligence"
    WORKER = "worker_action"
    VALIDATOR = "validation_testing"
    SECURITY = "security_policy"
    EXECUTION = "execution_agent"
    VERIFICATION = "verification_briefing"


class AgentMessageEnvelope(BaseModel):
    message_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    workflow_id: str
    task_id: Optional[str] = None
    sender: AgentRole
    recipient: AgentRole
    message_type: MessageType
    payload: Dict[str, Any] = Field(default_factory=dict)
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    evidence: List[str] = Field(default_factory=list)
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class WorkflowState(BaseModel):
    workflow_id: str
    goal: str
    mode: str
    project_id: Optional[str] = None
    project_root: Optional[str] = None
    tenant_id: Optional[str] = None
    status: str = "created"  # created, planned, executing, awaiting_input, awaiting_approval, completed, failed, paused, stopped
    current_step: int = 0
    total_steps: int = 0
    plan_dag: List[Dict[str, Any]] = Field(default_factory=list)
    artifacts: Dict[str, Any] = Field(default_factory=dict)
    clarifying_prompt: Optional[Dict[str, Any]] = None
    pending_approval: Optional[Dict[str, Any]] = None
    conflicts: List[Dict[str, Any]] = Field(default_factory=list)
    retry_history: List[Dict[str, Any]] = Field(default_factory=list)
    retry_count: int = 0
    logs: List[Dict[str, Any]] = Field(default_factory=list)
    budget_consumed_usd: float = 0.0
