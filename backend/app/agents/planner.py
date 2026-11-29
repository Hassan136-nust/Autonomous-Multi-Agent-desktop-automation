# -*- coding: utf-8 -*-
"""
Planner Agent: Multi-Step DAG Task Decomposition
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import uuid
from typing import Dict, Any, List
from app.agents.protocols import AgentRole, MessageType, AgentMessageEnvelope


class PlannerAgent:
    @classmethod
    def decompose_goal(cls, workflow_id: str, mode: str, goal: str) -> List[Dict[str, Any]]:
        """
        Decomposes high-level natural language request into a directed acyclic graph (DAG)
        of atomic tasks tailored for the specific operational mode.
        """
        tasks = []

        if mode == "chief_of_staff":
            tasks = [
                {
                    "step": 1,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.RESEARCH.value,
                    "description": "Scan today's calendar events, unread VIP emails, and pending task queue.",
                    "operation": "read",
                    "target": "email_inbox/vip,calendar/today",
                    "dependencies": []
                },
                {
                    "step": 2,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.WORKER.value,
                    "description": "Synthesize executive daily agenda memo and draft contextual email replies.",
                    "operation": "write",
                    "target": "workspace/briefings/daily_memo.md",
                    "dependencies": [1]
                },
                {
                    "step": 3,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.SECURITY.value,
                    "description": "Audit email recipient addresses and ensure no confidential data is exposed.",
                    "operation": "read",
                    "target": "email_inbox/drafts",
                    "dependencies": [2]
                },
                {
                    "step": 4,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.EXECUTION.value,
                    "description": "Deliver approved VIP email replies and update calendar invites.",
                    "operation": "network_post",
                    "target": "smtp://send_email",
                    "dependencies": [3]
                }
            ]

        elif mode == "business_ops":
            tasks = [
                {
                    "step": 1,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.RESEARCH.value,
                    "description": "Ingest and parse invoice PDFs from incoming business folder.",
                    "operation": "read",
                    "target": "invoices/2026/*.pdf",
                    "dependencies": []
                },
                {
                    "step": 2,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.WORKER.value,
                    "description": "Extract structured line items, vendor tax IDs, and totals into unified spreadsheet diff.",
                    "operation": "write",
                    "target": "workspace/reports/invoice_summary.xlsx",
                    "dependencies": [1]
                },
                {
                    "step": 3,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.VALIDATOR.value,
                    "description": "Assert arithmetic sum accuracy and verify calculations against database purchase orders.",
                    "operation": "read",
                    "target": "workspace/reports/invoice_summary.xlsx",
                    "dependencies": [2]
                },
                {
                    "step": 4,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.EXECUTION.value,
                    "description": "Submit verified invoice payload into corporate ERP billing portal via Playwright.",
                    "operation": "form_submit",
                    "target": "https://erp.corporate.local/invoices/entry",
                    "dependencies": [3]
                }
            ]

        elif mode == "deep_research":
            tasks = [
                {
                    "step": 1,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.RESEARCH.value,
                    "description": f"Query search engine and crawl top competitor whitepapers and pricing tables: {goal}",
                    "operation": "read",
                    "target": "web://search_queries",
                    "dependencies": []
                },
                {
                    "step": 2,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.SECURITY.value,
                    "description": "Filter scraped web text through Untrusted Content Shield to eliminate prompt injections.",
                    "operation": "read",
                    "target": "web://raw_extracted_html",
                    "dependencies": [1]
                },
                {
                    "step": 3,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.WORKER.value,
                    "description": "Synthesize extracted findings into comparative matrix and compile executive PDF report.",
                    "operation": "write",
                    "target": "workspace/research/market_intelligence_brief.pdf",
                    "dependencies": [2]
                }
            ]

        elif mode == "it_admin":
            tasks = [
                {
                    "step": 1,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.RESEARCH.value,
                    "description": "Audit local drive disk space, analyze bloated directories, and identify temporary caches.",
                    "operation": "read",
                    "target": "system/storage_audit",
                    "dependencies": []
                },
                {
                    "step": 2,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.WORKER.value,
                    "description": "Generate batch file reorganization and safe cleanup diff inside Shadow Workspace.",
                    "operation": "write",
                    "target": "workspace/cleanup_manifest.json",
                    "dependencies": [1]
                },
                {
                    "step": 3,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.EXECUTION.value,
                    "description": "Execute approved file relocations and clear validated cache directories with rollback checkpoint.",
                    "operation": "shell_exec",
                    "target": "system_maintenance_script",
                    "dependencies": [2]
                }
            ]

        else:  # devops / general fallback
            tasks = [
                {
                    "step": 1,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.RESEARCH.value,
                    "description": f"Analyze codebase and locate relevant functions for: {goal}",
                    "operation": "read",
                    "target": "src/**/*.py",
                    "dependencies": []
                },
                {
                    "step": 2,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.WORKER.value,
                    "description": "Implement code changes and stage unified diff in Shadow Workspace.",
                    "operation": "write",
                    "target": "shadow_workspace/patch.diff",
                    "dependencies": [1]
                },
                {
                    "step": 3,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.VALIDATOR.value,
                    "description": "Execute automated test suite against the patched shadow overlay.",
                    "operation": "shell_exec",
                    "target": "pytest tests/",
                    "dependencies": [2]
                },
                {
                    "step": 4,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.SECURITY.value,
                    "description": "Perform static analysis scan on diffs for vulnerabilities and secret leaks.",
                    "operation": "read",
                    "target": "shadow_workspace/patch.diff",
                    "dependencies": [3]
                },
                {
                    "step": 5,
                    "task_id": str(uuid.uuid4()),
                    "assigned_agent": AgentRole.EXECUTION.value,
                    "description": "Promote verified diff to live working repository via atomic Git commit.",
                    "operation": "write",
                    "target": "git commit -m 'Automated improvement'",
                    "dependencies": [4]
                }
            ]

        return tasks
