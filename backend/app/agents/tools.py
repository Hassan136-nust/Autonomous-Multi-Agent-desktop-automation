# -*- coding: utf-8 -*-
"""
LangGraph Agent Tool Registry (Real Tool-Calling Specifications)
Exposes AST-guarded shell execution, Shadow Workspace Copy-on-Write staging,
hardened FilesystemService inspection, egress-guarded Playwright browsing,
Rootless Docker isolation, Tavily live web search, and Semantic RAG lookup.
"""

import os
from typing import List, Dict, Any
from langchain_core.tools import tool
from langchain_core.runnables import RunnableConfig

from app.risk_engine.ast_parser import CommandSafetyParser
from app.risk_engine.policy import PolicyGateway
from app.agents.rag import rag_engine
from app.agents.research import ResearchAgent
from app.execution.shadow_ws import shadow_workspace
from app.execution.filesystem import FilesystemService
from app.execution.terminal import SafeTerminalRunner
from app.execution.browser_driver import BrowserDriver
from app.execution.sandbox import RootlessDockerSandbox
from app.core.audit_ledger import audit_ledger


@tool
def ast_safety_check_tool(command: str) -> Dict[str, Any]:
    """
    Validates a shell command against the AST Safety Parser before execution.
    Returns safety classification (SAFE, REVIEW, BLOCKED) and reasoning.
    """
    return CommandSafetyParser.analyze(command)


@tool
async def run_sandboxed_command_tool(command: str) -> Dict[str, Any]:
    """
    Executes a SAFE shell command inside the sandboxed live workspace directory
    after AST safety verification with server secrets stripped from env.
    """
    analysis = CommandSafetyParser.analyze(command)
    level = analysis.get("level", "REVIEW")
    if level != "SAFE":
        audit_ledger.append(
            "agent-tools",
            "terminal.blocked",
            "risk_shield",
            {"command": command, "level": level, "reason": analysis.get("reason", "")},
        )
        return {
            "executed": False,
            "status": "blocked_by_ast" if level == "BLOCKED" else "requires_human_approval",
            "analysis": analysis,
            "stdout": "",
            "stderr": f"Refused by AST Safety Gate ({level}): {analysis.get('reason', '')}",
        }

    verdict = PolicyGateway.evaluate_and_enforce(
        operation="shell_exec",
        target_resource=command,
        context={"in_shadow_workspace": False},
    )
    # This tool runs against a live sandbox directory, not a copy-on-write overlay.
    # A SHADOW_ALLOWED verdict is therefore insufficient to execute it.
    if verdict["decision"] != "AUTO_ALLOWED":
        audit_ledger.append(
            "agent-tools", "terminal.policy_denied", "risk_shield",
            {"command": command, "decision": verdict["decision"], "risk_score": verdict["risk_score"]},
        )
        return {
            "executed": False,
            "status": "requires_human_approval" if verdict["requires_approval"] else "requires_shadow_execution",
            "decision": verdict["decision"],
            "risk_score": verdict["risk_score"],
            "stdout": "",
            "stderr": "Policy did not authorize execution in the live sandbox directory.",
        }

    res = await SafeTerminalRunner.run_command(
        command=command,
        cwd=shadow_workspace.base_dir,
        timeout_seconds=15,
    )
    audit_ledger.append(
        "agent-tools",
        "terminal.executed",
        "worker_agent",
        {"command": command, "returncode": res.get("returncode")},
    )
    return {
        "executed": True,
        "status": "success" if res.get("success") else "failed",
        "returncode": res.get("returncode"),
        "stdout": str(res.get("stdout", ""))[:3000],
        "stderr": str(res.get("stderr", ""))[:1500],
        "analysis": analysis,
    }


@tool
async def run_docker_sandbox_tool(command: str, image: str = "python:3.12-slim") -> Dict[str, Any]:
    """
    Executes untrusted code inside a rootless, network-disabled, read-only Docker container
    after AST screening for destructive host commands.
    """
    analysis = CommandSafetyParser.analyze(command)
    if analysis.get("level") != "SAFE":
        return {"status": "blocked_by_ast" if analysis.get("level") == "BLOCKED" else "requires_human_approval", "reason": analysis.get("reason", "")}
    verdict = PolicyGateway.evaluate_and_enforce(operation="shell_exec", target_resource=command)
    if verdict["decision"] not in ("AUTO_ALLOWED", "SHADOW_ALLOWED"):
        return {"status": "requires_human_approval" if verdict["requires_approval"] else "blocked_by_policy", "decision": verdict["decision"]}
    return await RootlessDockerSandbox.run_isolated(image=image, command=command, timeout_sec=15)


@tool
async def browse_and_extract_tool(url: str) -> Dict[str, Any]:
    """
    Navigates to an allow-listed external HTTPS URL via isolated headless Chromium,
    enforces SSRF & egress allow-list rules, and returns DOM text wrapped inside
    <untrusted_web_data> delimiters after prompt-injection screening.
    """
    return await BrowserDriver.fetch_page(url)


@tool
def stage_shadow_file_tool(relative_path: str, content: str, config: RunnableConfig) -> Dict[str, Any]:
    """
    Stages a new file or file edit inside the Copy-on-Write Shadow Workspace
    without modifying the live disk until a human operator promotes the diff.
    """
    clean_path = shadow_workspace._safe_rel_path(relative_path)
    workflow_id = config.get("configurable", {}).get("workflow_id")
    staged = shadow_workspace.stage_file_write(clean_path, content, workflow_id=workflow_id)
    audit_ledger.append(
        "shadow-workspace",
        "shadow.staged",
        "worker_agent",
        {"path": clean_path, "bytes": len(content.encode("utf-8"))},
    )
    return {
        "status": "staged_in_shadow_workspace",
        "relative_path": clean_path,
        "diff_preview": "\n".join(staged.get("diff", [])[:40]),
    }


@tool
def list_workspace_files_tool(subdir: str = ".") -> Dict[str, Any]:
    """
    Safely lists non-secret files inside the sandboxed workspace directory (read-only).
    """
    files = FilesystemService.safe_list_files(shadow_workspace.base_dir, subdir=subdir, limit=100)
    return {"directory": subdir, "files": files}


@tool
def read_workspace_file_tool(relative_path: str) -> Dict[str, Any]:
    """
    Safely reads a file from the Shadow Workspace (if staged) or live workspace,
    enforcing canonical symlink bounds and secret-file blocking (.env, *.key, *.pem).
    """
    clean_path = shadow_workspace._safe_rel_path(relative_path)
    shadow_candidate = os.path.join(shadow_workspace.shadow_dir, clean_path)
    if os.path.exists(shadow_candidate):
        res = FilesystemService.safe_read_text(shadow_workspace.shadow_dir, clean_path)
        res["source"] = "shadow"
        return res
    res = FilesystemService.safe_read_text(shadow_workspace.base_dir, clean_path)
    res["source"] = "live"
    return res


@tool
async def web_search_tool(query: str) -> Dict[str, Any]:
    """
    Executes a live web search via Tavily API (with local corpus fallback)
    and returns synthesized findings and verified citations.
    """
    envelope = await ResearchAgent.execute_task(
        workflow_id="tool-call",
        task={"task_id": "web_search", "target": query, "description": query},
    )
    return envelope.payload


@tool
def rag_memory_lookup_tool(query: str, top_k: int = 3) -> List[Dict[str, Any]]:
    """
    Queries the persistent Semantic RAG vector store for relevant enterprise policies,
    architecture docs, and prior workflow context.
    """
    return rag_engine.retrieve(query, top_k=top_k)


ORRERY_AGENT_TOOLS = [
    ast_safety_check_tool,
    run_sandboxed_command_tool,
    run_docker_sandbox_tool,
    browse_and_extract_tool,
    stage_shadow_file_tool,
    list_workspace_files_tool,
    read_workspace_file_tool,
    web_search_tool,
    rag_memory_lookup_tool,
]
