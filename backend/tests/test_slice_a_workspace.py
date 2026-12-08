# -*- coding: utf-8 -*-
"""
Slice A Tests — Project Workspace Explorer & Real Multi-Language Error Scanner:
1. WorkspaceErrorScanner detects real Python SyntaxError & invalid JSON with exact file:line
2. Filesystem & API block .env reads inside opened project (HTTP 403)
3. /projects/active, /{id}/files, /{id}/file, /{id}/scan-errors work end-to-end and clean up test project
"""

from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from tests.operator_session import register_operator
from app.execution.error_scanner import WorkspaceErrorScanner


def test_error_scanner_detects_real_python_and_json_errors(tmp_path: Path):
    (tmp_path / "good.py").write_text("def ok():\n    return 42\n", encoding="utf-8")
    (tmp_path / "broken.py").write_text("def bad(\n    return 1\n", encoding="utf-8")
    (tmp_path / "broken.json").write_text('{"a": 1, }', encoding="utf-8")
    (tmp_path / ".env").write_text("GROQ_API_KEY=secret_should_not_scan", encoding="utf-8")

    report = WorkspaceErrorScanner.scan_static(str(tmp_path))
    assert report["scanned_files"] == 3  # .env skipped cleanly
    assert ".env" not in report["files"]
    assert report["error_count"] >= 2
    tools = {d["tool"] for d in report["diagnostics"]}
    assert "python_ast" in tools
    assert "json_parser" in tools


def test_project_files_and_scan_errors_endpoints(tmp_path: Path):
    (tmp_path / "main.py").write_text("def hello():\n    print('hi'\n", encoding="utf-8")
    (tmp_path / ".env").write_text("SECRET=123", encoding="utf-8")

    with TestClient(app) as client:
        register_operator(client)
        created = client.post(
            "/api/v1/projects",
            json={"name": "SliceA-Temp-Workspace", "root_path": str(tmp_path)},
        )
        assert created.status_code == 200
        pid = created.json()["id"]

        try:
            active = client.get("/api/v1/projects/active")
            assert active.status_code == 200
            assert active.json()["active_project"]["id"] == pid

            files = client.get(f"/api/v1/projects/{pid}/files")
            assert files.status_code == 200
            assert "main.py" in files.json()["files"]
            assert ".env" not in files.json()["files"]

            # Secret blocking enforced on /file
            env_read = client.get(f"/api/v1/projects/{pid}/file?path=.env")
            assert env_read.status_code == 403

            ok_read = client.get(f"/api/v1/projects/{pid}/file?path=main.py")
            assert ok_read.status_code == 200
            assert "def hello" in ok_read.json()["content"]

            scan = client.post(f"/api/v1/projects/{pid}/scan-errors", json={"run_compilers": False})
            assert scan.status_code == 200
            data = scan.json()
            assert data["error_count"] >= 1
            assert any(d["file"] == "main.py" and d["tool"] == "python_ast" for d in data["diagnostics"])
        finally:
            client.delete(f"/api/v1/projects/{pid}")
