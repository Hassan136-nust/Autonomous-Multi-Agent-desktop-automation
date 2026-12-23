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


def test_recall_and_ask(client, monkeypatch):
    note = client.post("/studio/items", json={"kind":"memory","title":"HCI advisor","text":"Dr Smith"}).json()
    client.post("/studio/items", json={"kind":"memory","title":"Flight","text":"unrelated information"})
    q = {"text":"Who is my supervisor?"}
    matches = client.post("/studio/recall", json=q).json()
    assert [m["id"] for m in matches] == [note["id"]]
    payload = dict(**q, memories=[{"id":note["id"],"version":1}])
    assert client.post("/studio/ask",json=payload).status_code == 422
    payload["allow_provider"] = True
    client.app.dependency_overrides[studio.owner] = lambda: "b"
    assert client.post("/studio/recall",json=q).json() == []
    assert client.post("/studio/ask",json=payload).status_code == 409
    assert client.post("/studio/run",json=dict(**payload,steps=["recall"])).status_code == 409
    client.app.dependency_overrides[studio.owner] = lambda: "a"

    async def answer(task, data):
        assert data["memories"] == [{"title":"HCI advisor","text":"Dr Smith"}]
        return "Dr Smith [1]"

    monkeypatch.setattr(studio.garden,"generate",answer)
    assert client.post("/studio/ask",json=payload).json()["sources"] == ["HCI advisor"]
    assert client.put("/studio/items/"+note["id"], json={**note,"text":"New name"}).is_success
    assert client.post("/studio/ask",json=payload).status_code == 409
    assert sum(i["uses"] for i in client.get("/studio/items?kind=memory").json())==1


def test_canvas_skills(client, monkeypatch):
    note=client.post("/studio/items",json={"kind":"memory","title":"Team","text":"Keep it concise."}).json()
    data={"text":"Can we meet? I will send a report.","steps":["clean","brief","recall","reply"],
          "memories":[{"id":note["id"],"version":1}]}
    assert client.post("/studio/run",json=data).status_code==422
    data["allow_provider"]=True

    async def answer(task, payload):
        assert "Open questions" in payload["source"] and "Follow-ups" in payload["source"]
        assert "Keep it concise." in payload["source"]
        return "Draft response"

    monkeypatch.setattr(studio.garden,"generate",answer)
    result=client.post("/studio/run",json=data).json()
    assert [r["step"] for r in result]==data["steps"]
    assert result[-1]["text"]=="Draft response"
    assert client.post("/studio/run",json={**data,"steps":["explain","reply"]}).status_code==422
    assert client.get("/studio/items?kind=memory").json()[0]["uses"]==1


def test_live_guide(client):
    def tip(*ready,stuck=False):
        return client.post("/studio/coach",json=dict(page="air-canvas",ready=list(ready),stuck=stuck)).json()
    assert tip()["target"]=="input"
    assert tip("input")["target"]=="recipe"
    assert tip("input","steps","notes","consent")["target"]=="notes"
    assert tip("input","steps","consent")["target"]=="consent"
    assert tip("input","steps")["target"]=="run"
    client.post("/studio/items",json={"kind":"lesson","title":"Air Canvas"})
    assert not tip()["suggest"]
    assert tip(stuck=True)["suggest"]
    client.app.dependency_overrides[studio.owner]=lambda:"b"
    assert tip()["suggest"]


@pytest.mark.parametrize("ready,target", [
    ([], "title"),
    (["details"], "title"),
    (["input"], "details"),
    (["input","details"], "save"),
    (["input","details","saved"], "reuse"),
])
def test_memory_guide_requires_both_fields(client,ready,target):
    response=client.post("/studio/coach",json={"page":"memory-garden","ready":ready})
    assert response.json()["target"] == target
