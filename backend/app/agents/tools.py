# -*- coding: utf-8 -*-
"""
LangGraph Agent Tool Registry (Real Tool-Calling Specifications)
Exposes AST-guarded shell execution, Shadow Workspace Copy-on-Write staging,
sandboxed workspace inspection, Tavily live web search, and Semantic RAG lookup.
"""

import os
from typing import List, Dict, Any
from langchain_core.tools import tool

from app.risk_engine.ast_parser import CommandSafetyParser
from app.agents.rag import rag_engine
from app.agents.research import ResearchAgent
from app.execution.shadow_ws import shadow_workspace
from app.execution.terminal import SafeTerminalRunner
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
    after AST safety verification. Commands classified as REVIEW or BLOCKED are
    refused and returned with their risk analysis.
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
def stage_shadow_file_tool(relative_path: str, content: str) -> Dict[str, Any]:
    """
    Stages a new file or file edit inside the Copy-on-Write Shadow Workspace
    without modifying the live disk until a human operator promotes the diff.
    Use this whenever asked to create, update, or write a report, config, or script.
    """
    clean_path = shadow_workspace._safe_rel_path(relative_path)
    staged = shadow_workspace.stage_file_write(clean_path, content)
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
    Lists files inside the sandboxed live workspace directory (read-only).
    """
    clean_sub = "." if subdir in (".", "", "/") else shadow_workspace._safe_rel_path(subdir)
    target = os.path.normpath(os.path.join(shadow_workspace.base_dir, clean_sub))
    if not target.startswith(os.path.abspath(shadow_workspace.base_dir)):
        raise ValueError("Path escapes sandboxed workspace")
    if not os.path.exists(target):
        return {"directory": clean_sub, "files": []}

    entries: List[str] = []
    for root, _, files in os.walk(target):
        for fname in files:
            rel = os.path.relpath(os.path.join(root, fname), shadow_workspace.base_dir).replace("\\", "/")
            entries.append(rel)
            if len(entries) >= 100:
                break
        if len(entries) >= 100:
            break
    return {"directory": clean_sub, "files": sorted(entries)}


@tool
def read_workspace_file_tool(relative_path: str) -> Dict[str, Any]:
    """
    Reads a file from the Shadow Workspace (if staged) or live workspace (read-only).
    """
    clean_path = shadow_workspace._safe_rel_path(relative_path)
    shadow_candidate = os.path.join(shadow_workspace.shadow_dir, clean_path)
    live_candidate = os.path.join(shadow_workspace.base_dir, clean_path)
    if os.path.exists(shadow_candidate):
        source = "shadow"
        target = shadow_candidate
    elif os.path.exists(live_candidate):
        source = "live"
        target = live_candidate
    else:
        return {"found": False, "relative_path": clean_path, "content": ""}

    with open(target, "r", encoding="utf-8", errors="replace") as f:
        text = f.read(8000)
    return {"found": True, "source": source, "relative_path": clean_path, "content": text}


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
    Queries the local Semantic RAG vector store for relevant enterprise policies,
    architecture docs, and prior workflow context.
    """
    return rag_engine.retrieve(query, top_k=top_k)


ORRERY_AGENT_TOOLS = [
    ast_safety_check_tool,
    run_sandboxed_command_tool,
    stage_shadow_file_tool,
    list_workspace_files_tool,
    read_workspace_file_tool,
    web_search_tool,
    rag_memory_lookup_tool,
]
