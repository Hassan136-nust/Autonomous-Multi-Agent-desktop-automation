import base64
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from cryptography.fernet import Fernet
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.api import verified_fixes as fixes
from app.services.regression_check import evaluate


def client():
    app=FastAPI()
    app.include_router(fixes.router)
    return TestClient(app)


def test_runner_declines_calls_and_unreproduced_failures():
    source="def ships(x):\n    return x >= 3"
    with pytest.raises(ValueError):
        evaluate(source,source.replace("x >= 3","unknown(x)"),"ships",[])
    assert not evaluate(source,source,"ships",[dict(input=3,expected=True)])["verified"]


def test_verified_fix_from_review(monkeypatch):
    c=client()
    c.app.dependency_overrides[fixes.gh.owner]=lambda:"owner"
    c.app.dependency_overrides[fixes.gh.credentials]=lambda:"token"
    monkeypatch.setattr(fixes.gh.settings,"GITHUB_TOKEN_KEY",Fernet.generate_key().decode())
    source="def ships(n):\n    return n > 3\n"
    snapshot=dict(repo="demo/app",head="abc",base="def",number=2)
    monkeypatch.setattr(fixes.gh,"current_review",AsyncMock(return_value=(snapshot,"/pulls/2")))
    async def upstream(token,method,url,**kwargs):
        if url.endswith("/files"):
            return [dict(filename="a.py",sha="blob",status="modified",patch="@@ -0,0 +1 @@\n+    return n > 3",additions=1,deletions=0)]
        if "/contents/" in url:
            return dict(type="file",size=len(source),sha="blob",encoding="base64",content=base64.b64encode(source.encode()).decode())
        return dict(state="open",base=dict(sha="def"),head=dict(sha="abc",ref="feature",repo=dict(full_name="demo/app")))
    monkeypatch.setattr(fixes.gh,"github",upstream)
    monkeypatch.setattr(fixes,"resolve",AsyncMock(return_value=(source.replace("> 3",">= 3"),"Include threshold.","passed")))
    result=c.post("/verified-fixes/prepare",json=dict(path="a.py",review="test",function="ships",finding="Include three.",
            cases=[dict(input=3,expected=True)])).raise_for_status().json()
    proposal=fixes.gh.unseal(result["proposal"],"owner","screened-patch",900)
    assert result["verified"] and proposal["base"]=="feature" and proposal["blob"]=="blob"
