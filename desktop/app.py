# -*- coding: utf-8 -*-
"""
Orbii Lightweight Native Desktop App & Outbound Ed25519 Companion
Uses Windows Edge WebView2 (pywebview) + pystray System Tray + Cryptography Ed25519.
Theme matched to Next.js Web Console (#F5F2FA, #EBE4F7, #1C1921, #583996).
"""

import hashlib
import http.server
import json
import os
import platform
import socketserver
import subprocess
import threading
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

DESKTOP_DIR = Path(__file__).resolve().parent
SRC_DIR = DESKTOP_DIR / "src"
REPO_ROOT = DESKTOP_DIR.parent
ICON_PATH = DESKTOP_DIR / "src-tauri" / "app-icon.png"

FORBIDDEN_PATH_TOKENS = (
    ".env",
    ".pem",
    ".key",
    ".ssh",
    "id_rsa",
    "id_ed25519",
    "secrets.json",
    "..",
)


def generate_ed25519_material() -> tuple[str, str]:
    """Generates a local Ed25519 public key and SHA-256 fingerprint matching companion_ipc.py."""
    priv = Ed25519PrivateKey.generate()
    pub_bytes = priv.public_key().public_bytes(
        encoding=serialization.Encoding.Raw,
        format=serialization.PublicFormat.Raw,
    )
    pub_key_str = f"ssh-ed25519 {pub_bytes.hex()}"
    fp_hex = hashlib.sha256(pub_key_str.encode("utf-8")).hexdigest()[:16]
    return pub_key_str, f"ed25519:{fp_hex}"


def is_forbidden_path(target: str) -> bool:
    norm = (target or "").lower().replace("\\", "/")
    return any(tok in norm for tok in FORBIDDEN_PATH_TOKENS)


def resolve_safe_target(workspace_root: Path, target: str) -> Path:
    if is_forbidden_path(target):
        raise PermissionError(
            "Access denied: secret files and path traversal are blocked by Companion Security Core."
        )
    root = workspace_root.resolve()
    clean_rel = (target or ".").strip().lstrip("/\\")
    candidate = root if clean_rel in ("", ".") else (root / clean_rel)
    resolved = candidate.resolve()
    if resolved != root and root not in resolved.parents:
        raise PermissionError("Boundary violation: target escapes authorized workspace root.")
    return resolved


def _http_json(method: str, url: str, body: Optional[Dict[str, Any]] = None, timeout: float = 20.0) -> Any:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={"Content-Type": "application/json"} if data else {},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


class CompanionBridge:
    """Exposed to Edge WebView2 as window.pywebview.api (and mirrors Tauri 2 IPC commands)."""

    def __init__(
        self,
        backend_url: str = "http://127.0.0.1:8010",
        web_url: str = "http://127.0.0.1:3000",
        workspace_root: Path = REPO_ROOT,
    ) -> None:
        pub_key, fp = generate_ed25519_material()
        self.backend_url = backend_url.rstrip("/")
        self.web_url = web_url.rstrip("/")
        self.workspace_root = workspace_root.resolve()
        self.public_key = pub_key
        self.fingerprint = fp
        self.device_id: Optional[str] = None
        self.device_name: str = "Orbii-Desktop-WebView2"
        self.paired: bool = False
        self.active_project: Optional[Dict[str, Any]] = None
        self._window = None
        self._notch_window = None
        self._hud_url: str = ""

    def attach_window(self, window: Any, hud_url: str) -> None:
        self._window = window
        self._hud_url = hud_url

    def attach_notch_window(self, notch_window: Any) -> None:
        self._notch_window = notch_window

    def _get_screen_width(self) -> int:
        try:
            import webview
            if getattr(webview, "screens", None):
                return int(webview.screens[0].width) or 1920
        except Exception:
            pass
        try:
            if platform.system().lower() == "windows":
                import ctypes
                return int(ctypes.windll.user32.GetSystemMetrics(0)) or 1920
        except Exception:
            pass
        return 1920

    def resize_notch(self, args: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        expanded = bool((args or {}).get("expanded", False))
        w = 580 if expanded else 240
        h = 148 if expanded else 34
        screen_w = self._get_screen_width()
        x = max(0, (screen_w - w) // 2)
        if self._notch_window is not None:
            self._notch_window.resize(w, h)
            self._notch_window.move(x, 0)
        return {"expanded": expanded, "x": x, "y": 0, "width": w, "height": h}

    def get_companion_status(self, _args: Any = None) -> Dict[str, Any]:
        return {
            "os": platform.system().lower(),
            "paired": self.paired,
            "device_id": self.device_id,
            "device_name": self.device_name,
            "public_key": self.public_key,
            "fingerprint": self.fingerprint,
            "backend_url": self.backend_url,
            "web_url": self.web_url,
            "workspace_root": str(self.workspace_root),
            "active_project": self.active_project,
        }

    def check_backend_health(self, args: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        backend_url = str((args or {}).get("backendUrl") or self.backend_url).rstrip("/")
        health = _http_json("GET", f"{backend_url}/api/v1/health", timeout=6.0)
        active_wf = None
        try:
            wf_res = _http_json("GET", f"{backend_url}/api/v1/workflows/active", timeout=6.0)
            active_wf = wf_res.get("active_workflow")
        except Exception:
            pass
        return {"online": True, "health": health, "active_workflow": active_wf}

    def open_project_by_path(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        folder_raw = str(args.get("folderPath") or "").strip()
        if not folder_raw:
            raise ValueError("Folder path is required.")
        if is_forbidden_path(folder_raw):
            raise PermissionError("Forbidden path pattern detected.")

        raw_posix = folder_raw.replace("\\", "/").rstrip("/").lower() or "/"
        norm_lower = str(Path(folder_raw).resolve()).lower().rstrip("\\/")
        if (
            raw_posix in ("/", "/etc", "/root", "/usr", "c:", "c:/windows")
            or norm_lower in ("c:", "c:\\windows", "/", "/etc", "/root", "/usr")
            or norm_lower.startswith("c:\\windows\\")
            or raw_posix.startswith("/etc/")
        ):
            raise PermissionError("System directories cannot be registered as project roots.")

        target_dir = Path(folder_raw).resolve()
        if not target_dir.is_dir():
            raise ValueError(f"Directory does not exist: {target_dir}")

        proj_name = str(args.get("projectName") or target_dir.name or "Opened Project").strip()
        proj = _http_json(
            "POST",
            f"{backend_url}/api/v1/projects",
            {"name": proj_name, "root_path": str(target_dir), "policy_profile": "default-zero-trust"},
        )
        self.workspace_root = target_dir
        self.active_project = proj
        files_resp = _http_json("GET", f"{backend_url}/api/v1/projects/{proj['id']}/files?limit=150")
        return {
            "project": proj,
            "workspace_root": str(target_dir),
            "files": files_resp.get("files", []),
        }

    def pick_and_open_project(self, args: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        if self._window is None:
            raise RuntimeError("Native window not attached.")
        import webview

        selection = self._window.create_file_dialog(
            webview.FileDialog.FOLDER,
            directory=str(self.workspace_root),
        )
        if not selection:
            return {"cancelled": True}
        chosen = selection[0] if isinstance(selection, (list, tuple)) else str(selection)
        backend_url = str((args or {}).get("backendUrl") or self.backend_url).rstrip("/")
        return self.open_project_by_path({"backendUrl": backend_url, "folderPath": chosen})

    def scan_project_errors(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        project_id = str(args.get("projectId") or (self.active_project or {}).get("id") or "").strip()
        if not project_id:
            raise ValueError("No active project selected. Open a project folder first.")
        run_compilers = bool(args.get("runCompilers", False))
        return _http_json(
            "POST",
            f"{backend_url}/api/v1/projects/{project_id}/scan-errors",
            {"run_compilers": run_compilers},
            timeout=25.0,
        )

    def read_project_file(self, args: Dict[str, Any]) -> Dict[str, Any]:
        rel = str(args.get("relativePath") or "").strip()
        safe = resolve_safe_target(self.workspace_root, rel)
        content = safe.read_text(encoding="utf-8", errors="replace")[:24000]
        return {"relative_path": rel, "content": content}

    def run_workspace_fix_prompt(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        goal = str(args.get("goal") or "").strip()
        if not goal:
            raise ValueError("Enter a coding/fix prompt first.")
        project_id = str(args.get("projectId") or (self.active_project or {}).get("id") or "").strip() or None
        wf = _http_json(
            "POST",
            f"{backend_url}/api/v1/workflows",
            {"mode": "devops", "goal": goal, "project_id": project_id},
        )
        wid = wf["workflow_id"]
        res = _http_json(
            "POST",
            f"{backend_url}/api/v1/workflows/{wid}/workspace-fix",
            {
                "target_file": (args.get("targetFile") or None),
                "require_clarification": bool(args.get("requireClarification", False)),
            },
            timeout=25.0,
        )
        return res

    def submit_workflow_input(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        wid = str(args.get("workflowId") or "").strip()
        answer = str(args.get("answer") or "").strip()
        if not wid or not answer:
            raise ValueError("workflowId and answer are required.")
        return _http_json(
            "POST",
            f"{backend_url}/api/v1/workflows/{wid}/provide-input",
            {"answer": answer, "selected_file": (args.get("selectedFile") or None)},
            timeout=25.0,
        )

    def decide_shadow_diff(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        wid = str(args.get("workflowId") or "").strip()
        decision = str(args.get("decision") or "approved").strip()
        return _http_json(
            "POST",
            f"{backend_url}/api/v1/approvals/{wid}/decide",
            {"decision": decision, "reason": f"Desktop {decision} via Shadow Diff Review"},
            timeout=25.0,
        )

    def pair_companion_device(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        pairing_code = str(args.get("pairingCode") or "").strip()
        self.backend_url = backend_url
        res = _http_json(
            "POST",
            f"{backend_url}/api/v1/auth/pair/confirm",
            {"pairing_code": pairing_code, "public_key": self.public_key},
        )
        dev = res["device"]
        self.device_id = dev["device_id"]
        self.fingerprint = dev["fingerprint"]
        self.paired = True
        return self.get_companion_status()

    def request_and_auto_pair(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        device_name = str(args.get("deviceName") or self.device_name).strip() or self.device_name
        self.device_name = device_name
        req_res = _http_json(
            "POST",
            f"{backend_url}/api/v1/auth/pair/request",
            {"user_id": "desktop-operator", "device_name": device_name},
        )
        return self.pair_companion_device(
            {"backendUrl": backend_url, "pairingCode": req_res["pairing_code"]}
        )

    def run_local_companion_task(self, args: Dict[str, Any]) -> Dict[str, Any]:
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        operation = str(args.get("operation") or "").strip()
        target = str(args.get("target") or ".").strip()

        if is_forbidden_path(target):
            raise PermissionError(
                "Blocked by Companion Security Core: secret files & path traversal denied."
            )

        verdict = _http_json(
            "POST",
            f"{backend_url}/api/v1/governance/what-if",
            {"operation": "read", "target_resource": target, "mode": "devops"},
        )
        risk_score = float(verdict.get("risk_score", 100.0))
        risk_level = str(verdict.get("risk_level", "HIGH"))
        if verdict.get("requires_approval"):
            raise PermissionError(
                f"Risk Gate triggered ({risk_level}, score {risk_score:.1f}). Approve inside Web/Camera Gate first."
            )

        if operation == "list_dir":
            safe_dir = resolve_safe_target(self.workspace_root, target)
            rows = []
            for p in sorted(safe_dir.iterdir(), key=lambda x: x.name.lower()):
                rows.append(f"[{'dir' if p.is_dir() else 'file'}] {p.name}")
            output = "\n".join(rows)
        elif operation == "git_status":
            proc = subprocess.run(
                ["git", "status", "--short"],
                cwd=str(self.workspace_root),
                capture_output=True,
                text=True,
                timeout=8,
            )
            output = proc.stdout or "(clean working tree)"
        elif operation == "system_info":
            output = f"OS: {platform.system()} ({platform.machine()})\nWorkspace: {self.workspace_root}"
        elif operation == "open_workspace":
            safe_dir = resolve_safe_target(self.workspace_root, ".")
            if platform.system().lower() == "windows":
                os.startfile(str(safe_dir))  # type: ignore[attr-defined]
            output = f"Opened workspace folder: {safe_dir}"
        else:
            raise ValueError(f"Operation '{operation}' is not in Companion allow-list.")

        return {
            "ok": True,
            "operation": operation,
            "target": target,
            "risk_level": risk_level,
            "risk_score": risk_score,
            "output": output,
        }

    def trigger_kill_switch(self, args: Optional[Dict[str, Any]] = None) -> str:
        backend_url = str((args or {}).get("backendUrl") or self.backend_url).rstrip("/")
        data = _http_json("GET", f"{backend_url}/api/v1/workflows")
        stopped = 0
        for wf in data.get("workflows", []):
            if wf.get("status") not in ("completed", "stopped"):
                wf_id = wf.get("id")
                if wf_id:
                    try:
                        _http_json(
                            "POST",
                            f"{backend_url}/api/v1/workflows/{wf_id}/kill-switch",
                            {"tier": 3, "reason": "Desktop Kill Switch"},
                        )
                        stopped += 1
                    except Exception:
                        pass
        return f"Tier-3 Kill Switch executed across {stopped} active workflow(s)."

    def navigate_web_route(self, args: Dict[str, Any]) -> bool:
        route = str(args.get("route") or "hud")
        if self._window is None:
            return False
        self._window.evaluate_js(f"window.switchDesktopRoute({json.dumps(route)})")
        self._window.show()
        return True

    def os_cursor_action(self, args: Dict[str, Any]) -> Any:
        """Phase 5: Forward Air-Mouse move/click/drag/release commands to backend OS cursor controller."""
        backend_url = str(args.get("backendUrl") or self.backend_url).rstrip("/")
        if "toggle" in args:
            return _http_json(
                "POST",
                f"{backend_url}/api/v1/gestures/os-cursor/toggle",
                {"enabled": bool(args["toggle"])},
                timeout=3.0,
            )
        return _http_json(
            "POST",
            f"{backend_url}/api/v1/gestures/os-cursor",
            {
                "x": float(args.get("x", 0.5)),
                "y": float(args.get("y", 0.5)),
                "action": str(args.get("action") or "move"),
                "scroll_delta_y": int(args.get("scroll_delta_y", 0)),
            },
            timeout=2.0,
        )


def _start_static_hud_server() -> tuple[socketserver.TCPServer, str]:
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(SRC_DIR), **kwargs)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
            super().end_headers()

        def log_message(self, format, *args):
            pass

    server = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{port}/index.html"


def _start_system_tray(bridge: CompanionBridge, window: Any) -> None:
    try:
        import pystray
        from PIL import Image
    except Exception:
        return

    icon_img = (
        Image.open(ICON_PATH)
        if ICON_PATH.exists()
        else Image.new("RGBA", (64, 64), (88, 57, 150, 255))
    )

    def nav(route: str):
        return lambda _icon, _item: bridge.navigate_web_route({"route": route})

    watch_stop = threading.Event()
    watcher = None

    def start_pip(icon, _item):
        nonlocal watcher
        if watcher and watcher.is_alive():
            icon.notify("Stop the current Pip watch before starting another.")
            return
        if __package__:
            from .pip_watch import launch
        else:
            from pip_watch import launch
        watch_stop.clear()
        watcher = threading.Thread(target=launch, args=(watch_stop, icon.notify), daemon=True)
        watcher.start()

    def kill(_icon, _item):
        watch_stop.set()
        try:
            bridge.trigger_kill_switch({"backendUrl": bridge.backend_url})
        except Exception:
            pass
        window.show()

    def quit_app(icon, _item):
        watch_stop.set()
        icon.stop()
        if bridge._notch_window is not None:
            try:
                bridge._notch_window.destroy()
            except Exception:
                pass
        window.destroy()

    menu = pystray.Menu(
        pystray.MenuItem("Companion Launchpad", nav("hud")),
        pystray.MenuItem("Executive Dashboard", nav("/dashboard")),
        pystray.MenuItem("3D Agent Universe", nav("/universe")),
        pystray.MenuItem("Start Pip watch", start_pip),
        pystray.MenuItem("Stop Pip watch", lambda: watch_stop.set()),
        pystray.MenuItem("Workflow Studio", nav("/workflows")),
        pystray.MenuItem("Live Camera & Risk Gate", nav("/approvals")),
        pystray.MenuItem("Audit & Section 14 Evals", nav("/audit")),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Emergency Kill Switch", kill),
        pystray.MenuItem("Quit Orbii Console", quit_app),
    )
    tray = pystray.Icon("Orbii", icon_img, "Orbii Desktop Console", menu)
    threading.Thread(target=tray.run, daemon=True).start()


def launch_desktop_app() -> None:
    import webview

    server, hud_url = _start_static_hud_server()
    bridge = CompanionBridge()
    window = webview.create_window(
        title="Orbii · Autonomous Multi-Agent Desktop Console",
        url=hud_url,
        js_api=bridge,
        width=1340,
        height=860,
        min_size=(980, 640),
        background_color="#F5F2FA",
    )
    bridge.attach_window(window, hud_url)

    screen_w = bridge._get_screen_width()
    notch_url = hud_url.rsplit("/", 1)[0] + "/notch.html"
    notch_window = webview.create_window(
        title="Orbii Coucou Notch",
        url=notch_url,
        js_api=bridge,
        width=240,
        height=34,
        x=max(0, (screen_w - 240) // 2),
        y=0,
        frameless=True,
        on_top=True,
        resizable=False,
        background_color="#000000",
    )
    bridge.attach_notch_window(notch_window)

    def on_started():
        _start_system_tray(bridge, window)
        bridge.resize_notch({"expanded": False})

    try:
        webview.start(on_started, gui="edgechromium")
    finally:
        server.shutdown()


if __name__ == "__main__":
    launch_desktop_app()
