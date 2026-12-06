# -*- coding: utf-8 -*-
"""
Windows OS Air-Mouse & Spatial Drag-Drop Controller (Phase 5)
Uses ctypes user32 SetCursorPos + mouse_event with explicit enable gate
and automatic LEFTUP release on OPEN_PALM / disable.
"""

from __future__ import annotations

import ctypes
import platform
from typing import Any, Dict

MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_WHEEL = 0x0800


class OSAirMouseController:
    def __init__(self) -> None:
        self.enabled: bool = False
        self.mouse_down: bool = False
        self.last_px: int = 0
        self.last_py: int = 0
        self._is_windows: bool = platform.system().lower() == "windows"

    def _screen_size(self) -> tuple[int, int]:
        if not self._is_windows:
            return (1920, 1080)
        user32 = ctypes.windll.user32
        w = int(user32.GetSystemMetrics(0)) or 1920
        h = int(user32.GetSystemMetrics(1)) or 1080
        return (w, h)

    def _set_cursor(self, px: int, py: int) -> None:
        if self._is_windows:
            ctypes.windll.user32.SetCursorPos(px, py)

    def _mouse_event(self, flags: int, data: int = 0) -> None:
        if self._is_windows:
            ctypes.windll.user32.mouse_event(flags, 0, 0, data, 0)

    def get_status(self) -> Dict[str, Any]:
        return {
            "enabled": self.enabled,
            "mouse_down": self.mouse_down,
            "platform": platform.system(),
            "last_px": self.last_px,
            "last_py": self.last_py,
        }

    def set_enabled(self, enabled: bool) -> Dict[str, Any]:
        if not enabled and self.mouse_down:
            self._mouse_event(MOUSEEVENTF_LEFTUP)
            self.mouse_down = False
        self.enabled = bool(enabled)
        return self.get_status()

    def apply_action(
        self,
        *,
        x: float = 0.5,
        y: float = 0.5,
        action: str = "move",
        scroll_delta_y: int = 0,
    ) -> Dict[str, Any]:
        if action == "release_all":
            if self.mouse_down:
                self._mouse_event(MOUSEEVENTF_LEFTUP)
                self.mouse_down = False
            return {"applied": True, "action": "release_all", **self.get_status()}

        if not self.enabled:
            return {"applied": False, "reason": "os_air_mouse_disabled", **self.get_status()}

        w, h = self._screen_size()
        nx = max(0.0, min(1.0, float(x)))
        ny = max(0.0, min(1.0, float(y)))
        px = int(round(nx * (w - 1)))
        py = int(round(ny * (h - 1)))
        self.last_px = px
        self.last_py = py

        if action in ("move", "drag_start", "drag_end", "click"):
            self._set_cursor(px, py)

        if action == "click":
            if self.mouse_down:
                self._mouse_event(MOUSEEVENTF_LEFTUP)
                self.mouse_down = False
            self._mouse_event(MOUSEEVENTF_LEFTDOWN)
            self._mouse_event(MOUSEEVENTF_LEFTUP)
        elif action == "drag_start":
            if not self.mouse_down:
                self._mouse_event(MOUSEEVENTF_LEFTDOWN)
                self.mouse_down = True
        elif action == "drag_end":
            if self.mouse_down:
                self._mouse_event(MOUSEEVENTF_LEFTUP)
                self.mouse_down = False
        elif action == "scroll" and scroll_delta_y != 0:
            # Windows wheel: +120 is up, -120 is down
            wheel_units = int(-scroll_delta_y * 2)
            self._mouse_event(MOUSEEVENTF_WHEEL, wheel_units)

        return {"applied": True, "action": action, **self.get_status()}


os_air_mouse = OSAirMouseController()
