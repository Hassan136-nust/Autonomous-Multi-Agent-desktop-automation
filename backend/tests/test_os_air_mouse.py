# -*- coding: utf-8 -*-
import sys
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app
from app.execution.os_mouse import os_air_mouse, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP


client = TestClient(app)


def test_os_air_mouse_safety_gate_and_drag_drop(monkeypatch):
    calls = []
    monkeypatch.setattr(os_air_mouse, "_screen_size", lambda: (1920, 1080))
    monkeypatch.setattr(os_air_mouse, "_set_cursor", lambda px, py: calls.append(("move", px, py)))
    monkeypatch.setattr(os_air_mouse, "_mouse_event", lambda flags, data=0: calls.append(("mouse", flags, data)))

    # 1. Disabled by default -> actions are blocked safely
    os_air_mouse.set_enabled(False)
    r0 = client.post("/api/v1/gestures/os-cursor", json={"x": 0.5, "y": 0.5, "action": "click"})
    assert r0.status_code == 200
    assert r0.json()["applied"] is False
    assert r0.json()["reason"] == "os_air_mouse_disabled"
    assert calls == []

    # 2. Enable OS Air-Mouse
    t1 = client.post("/api/v1/gestures/os-cursor/toggle", json={"enabled": True})
    assert t1.status_code == 200
    assert t1.json()["enabled"] is True

    # 3. Drag start -> move -> drag end
    d1 = client.post("/api/v1/gestures/os-cursor", json={"x": 0.25, "y": 0.25, "action": "drag_start"})
    assert d1.json()["applied"] is True
    assert d1.json()["mouse_down"] is True

    d2 = client.post("/api/v1/gestures/os-cursor", json={"x": 0.75, "y": 0.5, "action": "drag_end"})
    assert d2.json()["applied"] is True
    assert d2.json()["mouse_down"] is False

    assert ("mouse", MOUSEEVENTF_LEFTDOWN, 0) in calls
    assert ("mouse", MOUSEEVENTF_LEFTUP, 0) in calls

    # 4. Open Palm release_all safety check while mouse_down
    client.post("/api/v1/gestures/os-cursor", json={"x": 0.4, "y": 0.4, "action": "drag_start"})
    assert os_air_mouse.mouse_down is True
    rel = client.post("/api/v1/gestures/os-cursor", json={"x": 0.4, "y": 0.4, "action": "release_all"})
    assert rel.json()["applied"] is True
    assert rel.json()["mouse_down"] is False

    # Cleanup: disable again
    client.post("/api/v1/gestures/os-cursor/toggle", json={"enabled": False})


def test_desktop_companion_os_cursor_bridge(monkeypatch):
    import importlib.util

    desktop_app_path = Path(__file__).resolve().parents[2] / "desktop" / "app.py"
    spec = importlib.util.spec_from_file_location("desktop_app", desktop_app_path)
    desktop_app = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(desktop_app)

    recorded = []
    monkeypatch.setattr(
        desktop_app,
        "_http_json",
        lambda method, url, body=None, timeout=2.0: recorded.append((method, url, body)) or {"ok": True},
    )
    bridge = desktop_app.CompanionBridge()
    bridge.os_cursor_action({"toggle": True})
    bridge.os_cursor_action({"x": 0.5, "y": 0.5, "action": "click"})
    assert recorded[0][1].endswith("/api/v1/gestures/os-cursor/toggle")
    assert recorded[1][1].endswith("/api/v1/gestures/os-cursor")
