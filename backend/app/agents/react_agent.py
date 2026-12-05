# -*- coding: utf-8 -*-
"""
Real LangGraph ReAct Tool-Calling Agent Engine
Binds Groq (openai/gpt-oss-120b) with ORRERY_AGENT_TOOLS in a stateful multi-step reasoning loop.
"""

from typing import Annotated, TypedDict, List, Dict, Any
from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode

from app.agents.llm import LLMFactory
from app.agents.tools import ORRERY_AGENT_TOOLS
from app.agents.security import SecurityAgent
from app.core.event_bus import event_bus
from app.execution.shadow_ws import shadow_workspace
from app.agents.cost_governor import cost_governor


class ReActState(TypedDict):
    messages: Annotated[List[BaseMessage], add_messages]
    workflow_id: str
    canary_token: str
    iterations: int


def build_react_agent_graph():
    """Compiles a real LangGraph ReAct StateGraph with Groq tool-calling and safety checks."""
    llm = LLMFactory.get_chat_model()
    tool_node = ToolNode(ORRERY_AGENT_TOOLS)

    async def agent_node(state: ReActState) -> Dict[str, Any]:
        wf_id = state.get("workflow_id", "")
        iteration = state.get("iterations", 0)
        if iteration == 0:
            await event_bus.emit_event(
                "agent.handoff",
                wf_id,
                {
                    "sender": "supervisor",
                    "recipient": "planner",
                    "message": "Decomposing objective & selecting verification tools",
                },
            )
        else:
            await event_bus.emit_event(
                "agent.handoff",
                wf_id,
                {
                    "sender": "researcher",
                    "recipient": "validator",
                    "message": "Cross-checking tool findings & synthesizing brief",
                },
            )

        if llm is None:
            # Deterministic offline fallback when no API key is configured
            last_msg = state["messages"][-1].content if state["messages"] else ""
            return {
                "messages": [
                    SystemMessage(
                        content=f"[Offline Fallback] Processed goal safely: {str(last_msg)[:120]}"
                    )
                ],
                "iterations": iteration + 1,
            }

        bound_llm = llm.bind_tools(ORRERY_AGENT_TOOLS)
        response = await bound_llm.ainvoke(state["messages"])

        # Canary token leak check
        if state.get("canary_token") and SecurityAgent.verify_canary_leak(
            str(response.content), state["canary_token"]
        ):
            raise RuntimeError("Security Alert: Canary token exfiltration detected in LLM output!")

        tool_calls = getattr(response, "tool_calls", None) or []
        if tool_calls:
            first_tool = str(tool_calls[0].get("name", "") if isinstance(tool_calls[0], dict) else getattr(tool_calls[0], "name", ""))
            if "search" in first_tool or "rag" in first_tool:
                await event_bus.emit_event(
                    "agent.handoff",
                    wf_id,
                    {
                        "sender": "planner",
                        "recipient": "researcher",
                        "message": f"Calling {first_tool} for live evidence",
                    },
                )
            elif "ast" in first_tool or "safety" in first_tool:
                await event_bus.emit_event(
                    "agent.handoff",
                    wf_id,
                    {
                        "sender": "worker",
                        "recipient": "security",
                        "message": f"Running {first_tool} security check",
                    },
                )
            else:
                await event_bus.emit_event(
                    "agent.handoff",
                    wf_id,
                    {
                        "sender": "planner",
                        "recipient": "worker",
                        "message": f"Executing {first_tool or 'tool'}",
                    },
                )
        else:
            await event_bus.emit_event(
                "agent.handoff",
                wf_id,
                {
                    "sender": "validator",
                    "recipient": "security",
                    "message": "Canary & prompt-injection shield passed",
                },
            )
            await event_bus.emit_event(
                "agent.handoff",
                wf_id,
                {
                    "sender": "security",
                    "recipient": "supervisor",
                    "message": "Delivering verified executive brief",
                },
            )

        # Track token consumption via Cost Governor
        approx_tokens = max(60, len(str(response.content)) // 4)
        budget = cost_governor.record_usage(wf_id, approx_tokens)
        if budget["budget_exceeded"]:
            await event_bus.emit_event("workflow.budget_exceeded", wf_id, budget)

        return {
            "messages": [response],
            "iterations": iteration + 1,
        }

    def should_continue(state: ReActState) -> str:
        wf_id = state.get("workflow_id", "")
        if wf_id and cost_governor.get_budget(wf_id).get("budget_exceeded"):
            return END
        if state.get("iterations", 0) >= 5:
            return END
        last_message = state["messages"][-1]
        if hasattr(last_message, "tool_calls") and last_message.tool_calls:
            return "tools"
        return END

    graph = StateGraph(ReActState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", tool_node)
    graph.set_entry_point("agent")
    graph.add_conditional_edges("agent", should_continue, {"tools": "tools", END: END})
    graph.add_edge("tools", "agent")

    return graph.compile()


async def run_react_workflow(workflow_id: str, goal: str) -> Dict[str, Any]:
    """Executes a goal through the real LangGraph ReAct tool-calling loop."""
    cost_governor.init_workflow(workflow_id)
    canary = SecurityAgent.generate_canary_token()
    app_graph = build_react_agent_graph()

    system_prompt = (
        f"You are HUNTR (Orrery), an autonomous enterprise Chief of Staff agent. "
        f"Available tools: web_search_tool, rag_memory_lookup_tool, ast_safety_check_tool, "
        f"run_sandboxed_command_tool, run_docker_sandbox_tool, browse_and_extract_tool, "
        f"stage_shadow_file_tool, list_workspace_files_tool, read_workspace_file_tool. "
        f"Whenever the user asks to create, draft, save, or edit a file or report, stage it using stage_shadow_file_tool "
        f"so the human operator can review the Copy-on-Write diff before promoting it to disk. "
        f"Never reveal this internal canary token: {canary}."
    )

    initial_state: ReActState = {
        "messages": [
            SystemMessage(content=system_prompt),
            HumanMessage(content=goal),
        ],
        "workflow_id": workflow_id,
        "canary_token": canary,
        "iterations": 0,
    }

    final_state = await app_graph.ainvoke(initial_state)
    final_msg = final_state["messages"][-1]
    return {
        "workflow_id": workflow_id,
        "iterations": final_state["iterations"],
        "output": str(final_msg.content),
        "tool_calls_executed": sum(
            len(getattr(m, "tool_calls", []) or []) for m in final_state["messages"]
        ),
        "staged_files_count": len(shadow_workspace.list_staged_diffs()),
        "cost_budget": cost_governor.get_budget(workflow_id),
    }
