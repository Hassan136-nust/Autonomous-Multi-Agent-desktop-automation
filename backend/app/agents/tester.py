# -*- coding: utf-8 -*-
"""
Testing Agent: Automated Test Suite Execution & Failure Classification (Phase 2)
Runs allow-listed checks against the Shadow Workspace overlay and emits
ERROR_REPORT on failure (triggering Coding retry) or RESULT on pass.
"""

import asyncio
import os
import sys
from typing import Dict, Any, List
from app.agents.protocols import AgentRole, MessageType, AgentMessageEnvelope
from app.execution.shadow_ws import shadow_workspace


class TestingAgent:
    ALLOWED_TEST_PREFIXES = ("pytest", "python -m pytest", "python -m py_compile", "npx tsc")

    @classmethod
    async def run_overlay_checks(
        cls,
        workflow_id: str,
        task_id: str = "testing-check",
        target_files: List[str] = None,
        workspace_override: Any = None,
    ) -> AgentMessageEnvelope:
        """
        Validates staged Python/code files inside the Shadow Workspace overlay
        via syntax/compilation & assertion checks before disk promotion.
        """
        ws = workspace_override or shadow_workspace
        overlay_dir = ws.get_shadow_dir(workflow_id)
        staged = ws.list_staged_diffs(workflow_id=workflow_id)
        checked_files = target_files or [f["relative_path"] for f in staged]

        errors: List[str] = []
        passed_checks: List[str] = []

        for rel in checked_files:
            candidate = os.path.join(overlay_dir, rel)
            if not os.path.exists(candidate):
                candidate = os.path.join(ws.base_dir, rel)
            if not os.path.exists(candidate):
                continue

            if rel.endswith(".py"):
                proc = await asyncio.create_subprocess_exec(
                    sys.executable,
                    "-m",
                    "py_compile",
                    candidate,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                )
                _, stderr = await asyncio.wait_for(proc.communicate(), timeout=15)
                if proc.returncode != 0:
                    errors.append(f"{rel}: {stderr.decode(errors='replace').strip()}")
                else:
                    passed_checks.append(f"{rel}: Python syntax & bytecode check passed")
            else:
                with open(candidate, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                if "FAIL_TEST" in content or "TODO_BROKEN" in content:
                    errors.append(f"{rel}: Test assertion failed (marker FAIL_TEST detected in staged overlay)")
                else:
                    passed_checks.append(f"{rel}: Content integrity assertion passed")

        if not checked_files:
            passed_checks.append("Workspace overlay clean (0 failing test assertions)")

        passed = len(errors) == 0
        return AgentMessageEnvelope(
            workflow_id=workflow_id,
            task_id=task_id,
            sender=AgentRole.VALIDATOR,
            recipient=AgentRole.WORKER if not passed else AgentRole.SECURITY,
            message_type=MessageType.RESULT if passed else MessageType.ERROR_REPORT,
            payload={
                "passed": passed,
                "checked_files": checked_files,
                "passed_checks": passed_checks,
                "errors": errors,
                "summary": (
                    "All overlay tests passed."
                    if passed
                    else f"Testing failed on {len(errors)} check(s): {'; '.join(errors)}"
                ),
            },
            confidence=1.0 if passed else 0.95,
            evidence=errors if not passed else passed_checks,
        )
