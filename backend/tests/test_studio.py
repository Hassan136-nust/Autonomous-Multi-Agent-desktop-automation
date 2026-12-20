import asyncio
import pytest
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.api import studio


@pytest.fixture
def client(tmp_path):
    app = FastAPI()
    app.include_router(studio.router)
    engine = create_async_engine("sqlite+aiosqlite:///" + (tmp_path / "studio.db").as_posix())
    async def init():
        async with engine.begin() as con:
            await con.run_sync(studio.Entry.__table__.create)
    asyncio.run(init())
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def db():
        async with sessions() as session:
            yield session
    app.dependency_overrides[studio.get_db] = db
    app.dependency_overrides[studio.owner] = lambda: "a"
    with TestClient(app) as c:
        yield c
    asyncio.run(engine.dispose())


def test_pipeline(client):
    run = lambda steps: client.post("/studio/run",json={"steps":steps,"text":"  Please   review the project. Tea is nice."})
    assert run(["clean","tasks"]).json()[-1]["text"] == "☐ Please review the project."
    assert run(["shell"]).status_code == 422
    assert run(["explain"]).status_code == 422
    assert run([]).status_code == 422


@pytest.mark.parametrize("kind",["memory","lesson","flow"])
def test_private_items(client,kind):
    path = "/studio/items"
    item = client.post(path,json=dict(kind=kind,title="Magic Lens",text="Private",steps=["clean"])).json()
    url = path+"/"+item["id"]
    client.app.dependency_overrides[studio.owner] = lambda:"b"
    assert client.get(path+"?kind="+kind).json() == []
    assert client.post(url+"/use").status_code == 404
    assert client.delete(url+"?version=1").status_code == 409
    client.app.dependency_overrides[studio.owner] = lambda:"a"
    assert client.post(url+"/use").status_code == 200
    assert client.put(url,json={**item,"text":"updated"}).status_code == 200
    assert client.put(url,json=item).status_code == 409
    assert client.get(path+"?kind="+kind).json()[0]["uses"] == 1
    assert client.delete(url+"?version=2").status_code == 200
