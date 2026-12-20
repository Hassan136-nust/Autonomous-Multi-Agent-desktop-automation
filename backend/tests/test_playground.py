import asyncio
from io import BytesIO
from zipfile import ZipFile

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker

from app.api import playground as pg


@pytest.fixture
def client(tmp_path):
    app = FastAPI()
    app.include_router(pg.router)
    engine = create_async_engine("sqlite+aiosqlite:///" + (tmp_path / "lab.db").as_posix())

    async def init():
        async with engine.begin() as connection:
            await connection.run_sync(pg.Playground.__table__.create)

    asyncio.run(init())
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def db():
        async with sessions() as session:
            yield session

    app.dependency_overrides[pg.get_db] = db
    app.dependency_overrides[pg.get_current_user] = lambda: {"user": {"tenant_id": "one", "id": "alex"}}
    with TestClient(app, base_url="http://testserver/playground/") as c:
        yield c
    asyncio.run(engine.dispose())


def test_round_trip(client):
    start = client.get("").json()
    cur = start
    for agent in ("coding", "security", "organize", "restore"):
        request = dict(revision=cur["revision"], agent=agent, target=start["history"][0]["id"])
        changes = client.post("preview", json=request).json()["changes"]
        assert changes and client.get("").json() == cur
        request["selected"] = [c["path"] for c in changes]
        cur = client.post("apply", json=request).json()
        assert client.post("apply", json=request).status_code == 409
        if agent == "coding":
            assert "cart=None" in cur["files"]["cart.py"]
        if agent == "security":
            assert '"debug": false' in cur["files"]["settings.json"]
        if agent == "organize":
            assert "src/cart.py" in cur["files"]
    assert cur["files"] == start["files"] and len(cur["history"]) == 5
    assert ZipFile(BytesIO(client.get("export").content)).read("cart.py").decode() == pg.SAMPLE["cart.py"]
    client.app.dependency_overrides[pg.get_current_user] = lambda: {"user": {"tenant_id": "one", "id": "b"}}
    assert len(client.get("").json()["history"]) == 1


def test_selective_and_import(client):
    rev = client.get("").json()["revision"]
    for path in ["../test.py", ".env", "credentials.txt"]:
        assert client.post("load", json={"files": {path:"x"}, "revision":rev}).status_code == 422
    assert client.post("apply", json=dict(agent="coding", revision=rev, selected=["unknown"])).status_code == 422
    changed = client.post("apply", json=dict(agent="coding", revision=rev, selected=["cart.py"])).json()
    assert changed["files"]["settings.json"] == pg.SAMPLE["settings.json"]
    assert client.post("load", json={"files":{"hello.txt":"hi"}, "revision":changed["revision"]}).json()["files"] == {"hello.txt":"hi"}
