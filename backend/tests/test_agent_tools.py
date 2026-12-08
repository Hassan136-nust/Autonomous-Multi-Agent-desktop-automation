# -*- coding: utf-8 -*-
"""
Unit Tests for Real LangGraph Agent Execution Tools:
Shadow Workspace staging, workspace file inspection, and AST-guarded shell execution.
"""

import pytest
from app.agents.tools import (
    ORRERY_AGENT_TOOLS,
    stage_shadow_file_tool,
    read_workspace_file_tool,
    list_workspace_files_tool,
    run_sandboxed_command_tool,
)
from app.execution.shadow_ws import shadow_workspace


def test_orrery_agent_tools_registry():
    tool_names = {t.name for t in ORRERY_AGENT_TOOLS}
    assert {
        "ast_safety_check_tool",
        "run_sandboxed_command_tool",
        "stage_shadow_file_tool",
        "list_workspace_files_tool",
        "read_workspace_file_tool",
        "web_search_tool",
        "rag_memory_lookup_tool",
    }.issubset(tool_names)


def test_shadow_stage_read_and_list():
    rel = "test_agent_report.md"
    try:
        staged = stage_shadow_file_tool.invoke(
            {"relative_path": rel, "content": "# Agent Report\nVerified OK."}
        )
        assert staged["status"] == "staged_in_shadow_workspace"
        assert staged["relative_path"] == rel

        read_back = read_workspace_file_tool.invoke({"relative_path": rel})
        assert read_back["found"] is True
        assert read_back["source"] == "shadow"
        assert "Verified OK." in read_back["content"]

        listing = list_workspace_files_tool.invoke({"subdir": "."})
        assert "files" in listing
    finally:
        shadow_workspace.discard_shadow(rel)


def test_shadow_rejects_path_traversal():
    with pytest.raises(ValueError):
        stage_shadow_file_tool.invoke(
            {"relative_path": "../outside_escape.txt", "content": "bad"}
        )


@pytest.mark.asyncio
async def test_sandboxed_command_blocks_destructive_and_gates_safe_command():
    blocked = await run_sandboxed_command_tool.ainvoke({"command": "rm -rf /"})
    assert blocked["executed"] is False
    assert blocked["status"] == "blocked_by_ast"

    safe = await run_sandboxed_command_tool.ainvoke({"command": "echo huntr_sandbox_ok"})
    assert safe["executed"] is False
    assert safe["status"] == "requires_shadow_execution"

    chained = await run_sandboxed_command_tool.ainvoke({"command": "echo ok && echo second"})
    assert chained["executed"] is False
    assert chained["status"] == "requires_human_approval"
