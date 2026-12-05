# -*- coding: utf-8 -*-
"""
Hardened Filesystem Access Service (Phase 4 - PDF Sections 9.4 & 13)
Canonicalizes real paths to defeat symlink escapes and hard-blocks reading
or listing secret files (.env, *.pem, *.key, .ssh, credentials).
"""

import os
from typing import Dict, Any, List
from app.risk_engine.classifier import ActionClassifier


class FilesystemService:
    FORBIDDEN_SEGMENTS = {".env", ".ssh", ".aws", ".git"}

    @classmethod
    def resolve_safe_path(
        cls,
        base_dir: str,
        relative_path: str,
        allow_secrets: bool = False,
    ) -> str:
        real_base = os.path.realpath(base_dir)
        joined = os.path.join(real_base, relative_path.lstrip("\\/"))
        real_target = os.path.realpath(joined)

        # Reject symlink or traversal escapes outside base_dir
        if real_target != real_base and not real_target.startswith(real_base + os.sep):
            raise PermissionError(f"Path escape or symlink outside workspace blocked: {relative_path}")

        if not allow_secrets:
            if ActionClassifier.is_secret_resource(relative_path) or ActionClassifier.is_secret_resource(real_target):
                raise PermissionError(f"Secret file access blocked by policy: {relative_path}")
            parts = set(relative_path.replace("\\", "/").lower().split("/"))
            if parts & cls.FORBIDDEN_SEGMENTS or os.path.basename(real_target).lower().startswith(".env"):
                raise PermissionError(f"Restricted secret/config segment blocked: {relative_path}")

        return real_target

    @classmethod
    def safe_read_text(
        cls,
        base_dir: str,
        relative_path: str,
        max_bytes: int = 8000,
        allow_secrets: bool = False,
    ) -> Dict[str, Any]:
        resolved = cls.resolve_safe_path(base_dir, relative_path, allow_secrets=allow_secrets)
        if not os.path.isfile(resolved):
            return {"found": False, "relative_path": relative_path, "content": ""}
        with open(resolved, "r", encoding="utf-8", errors="replace") as f:
            content = f.read(max_bytes)
        return {"found": True, "relative_path": relative_path, "content": content}

    @classmethod
    def safe_list_files(cls, base_dir: str, subdir: str = ".", limit: int = 100) -> List[str]:
        real_base = os.path.realpath(base_dir)
        target = real_base if subdir in (".", "", "/") else cls.resolve_safe_path(base_dir, subdir)
        if not os.path.exists(target):
            return []

        results: List[str] = []
        skip_dirs = {
            ".shadow_overlay",
            ".shadow_backups",
            ".git",
            "node_modules",
            "__pycache__",
            "venv",
            ".venv",
            ".next",
            "target",
            "dist",
            ".pytest_cache",
        }
        for root, dirs, files in os.walk(target, followlinks=False):
            dirs[:] = sorted(d for d in dirs if d not in skip_dirs)
            for fname in files:
                full = os.path.join(root, fname)
                if os.path.islink(full):
                    continue
                rel = os.path.relpath(full, real_base).replace("\\", "/")
                if ActionClassifier.is_secret_resource(rel) or fname.lower().startswith(".env"):
                    continue
                results.append(rel)
                if len(results) >= limit:
                    return sorted(results)
        return sorted(results)
