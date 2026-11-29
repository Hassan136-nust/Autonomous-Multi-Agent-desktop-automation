# -*- coding: utf-8 -*-
"""
Rootless Docker Sandbox Runner
Isolates untrusted code & jobs with --network=none, --read-only, and strict CPU/RAM limits.
"""

import asyncio
import shutil
from typing import Dict, Any


class RootlessDockerSandbox:
    """Executes untrusted commands inside an ephemeral, network-isolated Docker container."""

    @classmethod
    def is_docker_available(cls) -> bool:
        return shutil.which("docker") is not None

    @classmethod
    async def run_isolated(cls, image: str, command: str, timeout_sec: int = 15) -> Dict[str, Any]:
        if not cls.is_docker_available():
            return {
                "status": "unavailable",
                "reason": "Docker CLI not found in PATH; cannot spawn rootless container.",
            }

        cmd = [
            "docker", "run", "--rm",
            "--network=none",
            "--read-only",
            "--memory=256m",
            "--cpus=0.5",
            "--pids-limit=64",
            image, "sh", "-c", command,
        ]
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout_sec)
            return {
                "status": "completed",
                "exit_code": proc.returncode,
                "stdout": stdout.decode(errors="replace")[:4000],
                "stderr": stderr.decode(errors="replace")[:2000],
            }
        except asyncio.TimeoutError:
            proc.kill()
            return {"status": "timeout", "reason": f"Container exceeded {timeout_sec}s limit."}
