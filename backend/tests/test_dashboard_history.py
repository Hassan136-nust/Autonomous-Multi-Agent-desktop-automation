"""Exercise the dashboard projection without a running database."""
import asyncio
from types import SimpleNamespace

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.workflows import workflow_history


def test_history_only_returns_recent_finished_goals_for_current_tenant():
    engine = create_engine("sqlite://")
    with Session(engine) as session:
        connection = session.connection()
        connection.exec_driver_sql(
            "CREATE TABLE workflows (id TEXT, tenant_id TEXT, project_id TEXT, "
            "goal TEXT, mode TEXT, status TEXT, updated_at DATETIME)"
        )
        connection.exec_driver_sql(
            "INSERT INTO workflows VALUES (?, ?, 'p', 'test', 'devops', ?, ?)",
            [(str(i), "a", "completed", f"2026-01-01 10:{i:02}:00") for i in range(51)]
            + [("other", "b", "completed", "2026-02-01 00:00:00"),
               ("active", "a", "executing", "2026-02-01 00:00:00"),
               ("failed", "a", "failed", "2026-02-01 00:00:00")],
        )

        async def execute(statement):
            return session.execute(statement)

        request = SimpleNamespace(state=SimpleNamespace(tenant_id="a"))
        result = asyncio.run(workflow_history(request, SimpleNamespace(execute=execute)))
        rows = result["workflows"]
        assert [row["id"] for row in rows] == ["failed"] + [str(i) for i in range(50, 1, -1)]
        assert set(rows[0]) == {"id", "project_id", "goal", "mode", "status", "updated_at"}
