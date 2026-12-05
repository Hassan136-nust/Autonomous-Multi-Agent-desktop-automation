# -*- coding: utf-8 -*-
"""
Safe Terminal Execution Runner (Secret-Stripped Subprocess Environment)
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import asyncio
import os
from typing import Dict, Any
from app.risk_engine.ast_parser import CommandSafetyParser


class SafeTerminalRunner:
    # Sensitive environment keys stripped from every child subprocess
    SENSITIVE_ENV_SUBSTRINGS = (
        "KEY", "SECRET", "TOKEN", "PASSWORD", "DATABASE_URL", "POSTGRES", "SUPABASE", "GROQ", "TAVILY"
    )

    @classmethod
    def sanitized_env(cls) -> Dict[str, str]:
        return {
            k: v
            for k, v in os.environ.items()
            if not any(s in k.upper() for s in cls.SENSITIVE_ENV_SUBSTRINGS)
        }

    @classmethod
    async def run_command(cls, command: str, cwd: str = "./sandbox", timeout_seconds: int = 30) -> Dict[str, Any]:
        """
        Executes shell command only after AST safety verification with server secrets stripped.
        """
        analysis = CommandSafetyParser.analyze(command)
        if analysis["level"] == "BLOCKED":
            return {
                "success": False,
                "returncode": -1,
                "stdout": "",
                "stderr": f"Execution Blocked by Policy: {analysis['reason']}",
                "analysis": analysis
            }

        os.makedirs(cwd, exist_ok=True)

        try:
            process = await asyncio.create_subprocess_shell(
                command,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                cwd=cwd,
                env=cls.sanitized_env(),
            )

            stdout, stderr = await asyncio.wait_for(
                process.communicate(),
                timeout=timeout_seconds
            )

            return {
                "success": process.returncode == 0,
                "returncode": process.returncode,
                "stdout": stdout.decode("utf-8", errors="replace"),
                "stderr": stderr.decode("utf-8", errors="replace"),
                "analysis": analysis
            }

        except asyncio.TimeoutError:
            try:
                process.kill()
            except Exception:
                pass
            return {
                "success": False,
                "returncode": -1,
                "stdout": "",
                "stderr": f"Command timed out after {timeout_seconds} seconds.",
                "analysis": analysis
            }
        except Exception as e:
            return {
                "success": False,
                "returncode": -1,
                "stdout": "",
                "stderr": str(e),
                "analysis": analysis
            }
