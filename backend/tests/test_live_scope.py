import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from app.agents.orchestrator import chief_of_staff
from app.core import event_bus as live
from app.main import app
from tests.operator_session import register_operator


def test_live_workspace_routing(monkeypatch):
    monkeypatch.setitem(chief_of_staff.active_workflows, "w", SimpleNamespace(tenant_id="one"))
    server = AsyncMock()
    monkeypatch.setattr(live, "sio", server)
    bus = live.EventBus(server)

    async def check():
        event = dict(workflow_id="w", event_type="task.completed", payload={})
        await bus._publish(event, "other")
        await bus._publish(dict(event, workflow_id="global"))
        server.emit.assert_not_awaited()
        await bus._publish(event)
        assert [c.kwargs["room"] for c in server.emit.await_args_list] == [
            "tenant:one:workflow:w", "tenant:one"]
        server.get_session.return_value = {"tenant": "other"}
        await live.join_workflow("sid", {"workflow_id": "w"})
        server.enter_room.assert_not_awaited()
        server.get_session.return_value = {"tenant": "one"}
        await live.join_workflow("sid", {"workflow_id": "w"})
        server.enter_room.assert_awaited_once_with("sid", "tenant:one:workflow:w")

    asyncio.run(check())


def test_audit_is_private():
    with TestClient(app) as client:
        url = "/api/v1/audit/ledger"
        assert client.get(url).status_code == 401
        register_operator(client)
        wid = client.post("/api/v1/workflows", json={
            "mode": "it_admin", "goal": "Review a sample report"
        }).raise_for_status().json()["workflow_id"]
        assert any(e["workflow_id"] == wid for e in client.get(url).json()["chain"])
        client.cookies.clear()
        register_operator(client)
        assert client.get(url, params={"workflow_id": wid}).json()["chain"] == []
