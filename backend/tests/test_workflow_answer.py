from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from app.agents.react_agent import final_answer
from app.api import workflows


def test_extract_only_finished_text():
    assert final_answer(SimpleNamespace(content=[
        {"type": "reasoning", "text": "private"},
        {"type": "text", "text": "Reply"}, "Details"
    ])) == "Reply\n\nDetails"
    assert not final_answer(SimpleNamespace(content=" ", tool_calls=[]))
    assert not final_answer(SimpleNamespace(content="unfinished", tool_calls=[{}]))


@pytest.mark.asyncio
async def test_plan_uses_goal_without_tools(monkeypatch):
    model = SimpleNamespace(ainvoke=AsyncMock(return_value=SimpleNamespace(content="1. Review notes")))
    monkeypatch.setattr(workflows.LLMFactory, "get_chat_model", lambda: model)
    result = await workflows.preview_plan(workflows.PlanPreview(goal="Review my notes"))
    assert result == {"plan": "1. Review notes"}
    assert model.ainvoke.call_args.args[0][-1] == ("human", "Review my notes")
    monkeypatch.setattr(workflows.LLMFactory, "get_chat_model", lambda: None)
    with pytest.raises(HTTPException) as exc:
        await workflows.preview_plan(workflows.PlanPreview(goal="test"))
    assert exc.value.status_code == 503


@pytest.mark.asyncio
async def test_offline_run_is_failed(monkeypatch):
    state = SimpleNamespace(goal="test", artifacts={})
    monkeypatch.setattr(workflows.chief_of_staff, "get_or_hydrate_workflow", AsyncMock(return_value=state))
    monkeypatch.setattr(workflows.chief_of_staff, "persist_state", AsyncMock())
    monkeypatch.setattr(workflows, "run_react_workflow", AsyncMock(side_effect=workflows.ModelUnavailable("offline")))
    monkeypatch.setattr(workflows.ACTIVE_WORKFLOWS, "dec", lambda: None)
    result = await workflows.run_workflow_react("test")
    assert state.status == result["status"] == "failed"
    assert state.artifacts["react_output"]["error"] == "offline"
