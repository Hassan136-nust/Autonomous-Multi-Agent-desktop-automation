# -*- coding: utf-8 -*-
"""Unit & integration tests for the HUNTR Lightweight Desktop Companion."""

import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import app as desktop_app


def test_ed25519_key_and_fingerprint_match_backend_format():
    pub_key, fp = desktop_app.generate_ed25519_material()
    assert pub_key.startswith("ssh-ed25519 ")
    assert len(pub_key) > 40
    assert fp.startswith("ed25519:")
    assert len(fp) == len("ed25519:") + 16


def test_security_core_blocks_secrets_and_path_traversal():
    for bad in [".env", "backend/.env", ".ssh/id_rsa", "secrets.json", "../etc/passwd"]:
        assert desktop_app.is_forbidden_path(bad) is True
        with pytest.raises(PermissionError):
            desktop_app.resolve_safe_target(desktop_app.REPO_ROOT, bad)


def test_companion_bridge_blocks_env_and_allows_safe_dir_with_gateway(monkeypatch):
    bridge = desktop_app.CompanionBridge()
    with pytest.raises(PermissionError):
        bridge.run_local_companion_task(
            {"backendUrl": "http://127.0.0.1:8000", "operation": "list_dir", "target": "backend/.env"}
        )

    # Simulate low-risk Policy Gateway response
    monkeypatch.setattr(
        desktop_app,
        "_http_json",
        lambda method, url, body=None, timeout=6.0: {
            "risk_score": 8.0,
            "risk_level": "LOW",
            "requires_approval": False,
        },
    )
    res = bridge.run_local_companion_task(
        {"backendUrl": "http://127.0.0.1:8000", "operation": "list_dir", "target": "desktop"}
    )
    assert res["ok"] is True
    assert res["risk_level"] == "LOW"
    assert "[file] app.py" in res["output"]


def test_companion_bridge_blocks_forbidden_project_root_and_allows_safe_file_read(tmp_path: Path):
    (tmp_path / "sample.py").write_text("x = 123\n", encoding="utf-8")
    bridge = desktop_app.CompanionBridge(workspace_root=tmp_path)

    with pytest.raises(PermissionError):
        bridge.open_project_by_path({"folderPath": "/etc"})

    preview = bridge.read_project_file({"relativePath": "sample.py"})
    assert "x = 123" in preview["content"]

