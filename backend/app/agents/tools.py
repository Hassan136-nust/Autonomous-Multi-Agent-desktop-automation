# -*- coding: utf-8 -*-
"""
LangGraph Agent Tool Registry (Real Tool-Calling Specifications)
Exposes AST-guarded shell checks, Tavily live web search, Semantic RAG lookup, and Shadow Workspace diffs.
"""

from typing import List, Dict, Any
from langchain_core.tools import tool

from app.risk_engine.ast_parser import CommandASTParser
from app.agents.rag import rag_engine
from app.agents.research import ResearchAgent


@tool
def ast_safety_check_tool(command: str) -> Dict[str, Any]:
    """
    Validates a shell command against the AST Safety Parser before execution.
    Returns safety classification (SAFE, REVIEW, BLOCKED) and reasoning.
    """
    return CommandASTParser.analyze_command(command)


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
    web_search_tool,
    rag_memory_lookup_tool,
]
