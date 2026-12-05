# -*- coding: utf-8 -*-
"""
Workspace Real Error Scanner (Slice A)
Deterministic multi-language error detection across an opened project directory:
- Python AST syntax parsing (exact line/column errors)
- JSON schema/syntax validation
- Security/credential & risky-call pattern scanning
- Optional bounded pytest / TypeScript (tsc --noEmit) compiler checks via SafeTerminalRunner
"""

import ast
import json
import os
from typing import Any, Dict, List, Optional

from app.agents.security import SecurityAgent
from app.execution.filesystem import FilesystemService
from app.execution.terminal import SafeTerminalRunner


class WorkspaceErrorScanner:
    """Scans a workspace safely (respecting secret/traversal/venv exclusions) for real code errors."""

    @classmethod
    def _extract_snippet(cls, full_path: str, line_no: int) -> str:
        if line_no <= 0:
            return ""
        try:
            with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                lines = f.readlines()
            if 1 <= line_no <= len(lines):
                return lines[line_no - 1].rstrip("\r\n")[:160]
        except Exception:
            pass
        return ""

    @classmethod
    def scan_static(cls, base_dir: str, limit_files: int = 200) -> Dict[str, Any]:
        files = FilesystemService.safe_list_files(base_dir, ".", limit=limit_files)
        real_base = os.path.realpath(base_dir)
        diagnostics: List[Dict[str, Any]] = []

        for rel in files:
            full_path = FilesystemService.resolve_safe_path(base_dir, rel)
            lower = rel.lower()

            try:
                with open(full_path, "r", encoding="utf-8", errors="replace") as f:
                    src = f.read(128_000)
            except Exception as exc:
                diagnostics.append({
                    "id": f"io:{rel}",
                    "file": rel,
                    "line": 1,
                    "col": 1,
                    "severity": "warning",
                    "tool": "filesystem",
                    "message": f"Unable to read file: {exc}",
                    "snippet": "",
                })
                continue

            # 1. Python real AST syntax parser & genuine risky call scan (no string false positives)
            if lower.endswith(".py"):
                try:
                    tree = ast.parse(src, filename=rel)
                except SyntaxError as err:
                    ln = int(err.lineno or 1)
                    diagnostics.append({
                        "id": f"py:{rel}:{ln}",
                        "file": rel,
                        "line": ln,
                        "col": int(err.offset or 1),
                        "severity": "error",
                        "tool": "python_ast",
                        "message": err.msg or "Python syntax error",
                        "snippet": cls._extract_snippet(full_path, ln),
                    })
                    tree = None

                if tree is not None:
                    for node in ast.walk(tree):
                        if isinstance(node, ast.Call):
                            fn_name = node.func.id if isinstance(node.func, ast.Name) else ""
                            has_shell_true = any(
                                kw.arg == "shell"
                                and isinstance(kw.value, ast.Constant)
                                and kw.value.value is True
                                for kw in node.keywords
                            )
                            if fn_name == "eval" or has_shell_true:
                                ln = int(getattr(node, "lineno", 1))
                                diagnostics.append({
                                    "id": f"sec:{rel}:{ln}",
                                    "file": rel,
                                    "line": ln,
                                    "col": int(getattr(node, "col_offset", 0)) + 1,
                                    "severity": "warning",
                                    "tool": "security_lint",
                                    "message": "Dynamic call detected (eval() or shell=True)",
                                    "snippet": cls._extract_snippet(full_path, ln),
                                })

            # 2. JSON syntax parser
            elif lower.endswith(".json"):
                try:
                    json.loads(src)
                except json.JSONDecodeError as err:
                    diagnostics.append({
                        "id": f"json:{rel}:{err.lineno}",
                        "file": rel,
                        "line": err.lineno,
                        "col": err.colno,
                        "severity": "error",
                        "tool": "json_parser",
                        "message": err.msg,
                        "snippet": cls._extract_snippet(full_path, err.lineno),
                    })

            # 3. Hardcoded secret signature scan across all text files
            for pat in SecurityAgent.CREDENTIAL_SIGNATURES:
                m = pat.search(src)
                if m:
                    ln = src[: m.start()].count("\n") + 1
                    diagnostics.append({
                        "id": f"cred:{rel}:{ln}",
                        "file": rel,
                        "line": ln,
                        "col": 1,
                        "severity": "error",
                        "tool": "secret_scanner",
                        "message": "Hardcoded credential/API key signature detected",
                        "snippet": "[REDACTED_CREDENTIAL_LINE]",
                    })
                    break

        error_count = sum(1 for d in diagnostics if d["severity"] == "error")
        warning_count = sum(1 for d in diagnostics if d["severity"] != "error")
        return {
            "root_path": real_base,
            "scanned_files": len(files),
            "files": files,
            "error_count": error_count,
            "warning_count": warning_count,
            "diagnostics": diagnostics,
            "compiler_checks": [],
        }

    @classmethod
    async def scan_project(cls, base_dir: str, run_compilers: bool = False) -> Dict[str, Any]:
        report = cls.scan_static(base_dir)
        real_base = report["root_path"]

        if run_compilers:
            checks: List[Dict[str, Any]] = []
            has_py = any(f.endswith(".py") for f in report["files"])
            has_ts = any(f == "tsconfig.json" or f.endswith("/tsconfig.json") for f in report["files"])

            if has_py:
                res = await SafeTerminalRunner.run_command(
                    "pytest --collect-only -q",
                    cwd=real_base,
                    timeout_seconds=12,
                )
                checks.append({
                    "tool": "pytest_collect",
                    "ok": bool(res.get("success")),
                    "returncode": res.get("returncode", -1),
                    "summary": (res.get("stdout") or res.get("stderr") or "").strip()[:500],
                })
                if not res.get("success") and res.get("returncode") not in (5, -1):
                    report["diagnostics"].append({
                        "id": "compiler:pytest_collect",
                        "file": "pytest",
                        "line": 1,
                        "col": 1,
                        "severity": "error",
                        "tool": "pytest_collect",
                        "message": "Pytest test collection reported errors",
                        "snippet": (res.get("stderr") or res.get("stdout") or "").strip()[:160],
                    })

            if has_ts:
                res_ts = await SafeTerminalRunner.run_command(
                    "npx tsc --noEmit",
                    cwd=real_base,
                    timeout_seconds=15,
                )
                checks.append({
                    "tool": "tsc_noemit",
                    "ok": bool(res_ts.get("success")),
                    "returncode": res_ts.get("returncode", -1),
                    "summary": (res_ts.get("stdout") or res_ts.get("stderr") or "").strip()[:500],
                })

            report["compiler_checks"] = checks
            report["error_count"] = sum(1 for d in report["diagnostics"] if d["severity"] == "error")
            report["warning_count"] = sum(1 for d in report["diagnostics"] if d["severity"] != "error")

        return report
