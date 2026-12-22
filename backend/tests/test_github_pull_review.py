import base64
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from cryptography.fernet import Fernet
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import github as gh


@pytest.fixture
def review_api(monkeypatch):
    app = FastAPI()
    app.include_router(gh.router)
    app.dependency_overrides[gh.owner] = lambda: "test/reviewer"
    app.dependency_overrides[gh.credentials] = lambda: "test-token"
    monkeypatch.setattr(gh.settings, "GITHUB_TOKEN_KEY", Fernet.generate_key().decode())
    rows = [dict(filename="orders.py", patch="@@ -1 +1 @@\n-return a\n+return b", status="modified", additions=1, deletions=1)]
    pr = dict(state="open", base={"sha":"base","ref":"main"}, head={"sha":"revision"}, changed_files=1, html_url="https://github.com/example/project/pull/1")
    posted = []
    async def upstream(token, method, url, **kwargs):
        if method == "POST":
            assert url.endswith("/pulls/1/reviews")
            posted.append(kwargs["json"])
            return {"id":42,"html_url":pr["html_url"]+"#review-42"}
        if url.endswith("/files"): return rows
        if url.endswith("/pulls/1"): return pr
        if url.endswith("/pulls"): return [{"number":1,"title":"Update orders","user":{"login":"developer"}}]
        assert url == "/repos/example/project"
        return {"private":False,"permissions":{"push":True}}
    monkeypatch.setattr(gh, "github", upstream)
    monkeypatch.setattr(gh.audit_ledger, "append", lambda *args: None)
    return TestClient(app), rows, pr, posted


@pytest.mark.parametrize("source,visible", [("return b",True),("api_key = 'fixture-value'\nreturn b",False)])
def test_stream_opens_only_screened_source(review_api,monkeypatch,source,visible):
    client, rows, _, _ = review_api
    rows[0]["sha"]="blob"
    upstream=gh.github
    async def with_source(token,method,url,**kwargs):
        if url.endswith("/contents/orders.py"):
            assert kwargs["params"] == {"ref":"revision"}
            return dict(type="file",sha="blob",size=len(source),encoding="base64",content=base64.b64encode(source.encode()).decode())
        return await upstream(token,method,url,**kwargs)
    monkeypatch.setattr(gh,"github",with_source)
    model=SimpleNamespace(ainvoke=AsyncMock(return_value=SimpleNamespace(content="Check b.")))
    monkeypatch.setattr(gh.LLMFactory,"get_chat_model",lambda:model)
    review=client.get("/github/pulls/1/review?repo=example/project").json()["review"]
    response=client.post("/github/pull-review/analyze/stream",json={"review":review,"path":"orders.py"})
    events=[json.loads(line) for line in response.iter_lines()]
    assert events[0]["type"]=="step" and events[-1]=={"type":"result","notes":"Check b."}
    assert [e["lines"] for e in events if e["type"]=="source"] == ([["return b"]] if visible else [])
    assert "fixture-value" not in response.text and "fixture-value" not in str(model.ainvoke.await_args)


def test_open_review_analyze_and_submit(review_api, monkeypatch):
    client, _, pr, posted = review_api
    model = SimpleNamespace(ainvoke=AsyncMock(return_value=SimpleNamespace(content="Check whether b is defined.")))
    monkeypatch.setattr(gh.LLMFactory, "get_chat_model", lambda:model)
    assert client.get("/github/pulls?repo=example/project").json()["items"][0]["author"] == "developer"
    result = client.get("/github/pulls/1/review?repo=example/project").raise_for_status().json()
    assert result["complete"] and result["files"][0]["diff"]
    action = {"review":result["review"]}
    notes = client.post("/github/pull-review/analyze",json={**action,"path":"orders.py"}).raise_for_status().json()
    assert "defined" in notes["notes"] and not posted
    assert client.post("/github/pull-review/submit",json={**action,"event":"REQUEST_CHANGES","body":"Please define b."}).status_code == 200
    assert posted == [dict(commit_id="revision",event="REQUEST_CHANGES",body="Please define b.")]
    pr["head"]["sha"] = "updated"
    assert client.post("/github/pull-review/submit",json={**action,"event":"APPROVE","body":""}).status_code == 409
    assert len(posted)==1


@pytest.mark.parametrize("field,value", [("filename",".env"), ("previous_filename","secrets/config.json"),
                                          ("patch",None), ("patch","@@ -1 +1 @@\n-old\n+api_key = 'test-value'"),
                                          ("additions",99)])
def test_withheld_diffs_prevent_approval_and_analysis(review_api,field,value):
    client, rows, _, posted = review_api
    rows[0][field] = value
    result = client.get("/github/pulls/1/review?repo=example/project").raise_for_status().json()
    assert not result["complete"] and result["files"][0]["diff"] is None
    action = {"review":result["review"]}
    assert client.post("/github/pull-review/analyze",json={**action,"path":rows[0]["filename"]}).status_code == 422
    assert client.post("/github/pull-review/submit",json={**action,"event":"APPROVE","body":""}).status_code == 422
    assert not posted


def test_public_diff_cannot_publish(review_api, monkeypatch):
    diff = b"diff --git a/test.py b/test.py\n--- a/test.py\n+++ b/test.py\n@@ -1 +1 @@\n-x=1\n+x=2\n"
    monkeypatch.setattr(gh, "download_diff", AsyncMock(return_value=diff))
    assert gh.public_files(diff.replace(b"test.py", b".env"))[0]["diff"] is None
    client, _, _, posted = review_api
    review = client.get("/github/public/pulls/1/review?repo=example/project").raise_for_status().json()
    assert review["files"][0]["diff"]
    response = client.post("/github/pull-review/submit", json={
        "review": review["review"], "event": "COMMENT", "body": "Checked"
    })
    assert response.status_code == 409
    assert not posted
