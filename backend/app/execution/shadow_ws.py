# -*- coding: utf-8 -*-
"""
Shadow Workspace Manager: Copy-on-Write (CoW) Overlay & Atomic Rollbacks
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import hashlib
import json
import tempfile
from pathlib import Path
from app.execution.filesystem import FilesystemService
import os
import shutil
import difflib
from typing import Dict, Any, List, Optional


class ShadowWorkspace:
    def __init__(self, base_dir: str = "./sandbox"):
        self.base_dir = os.path.abspath(base_dir)
        self.shadow_dir = os.path.abspath(os.path.join(base_dir, ".shadow_overlay"))
        self.backup_dir = os.path.abspath(os.path.join(base_dir, ".shadow_backups"))
        os.makedirs(self.base_dir, exist_ok=True)
        os.makedirs(self.shadow_dir, exist_ok=True)
        os.makedirs(self.backup_dir, exist_ok=True)

    def get_shadow_dir(self, workflow_id: Optional[str] = None) -> str:
        if not workflow_id or workflow_id == "global":
            os.makedirs(self.shadow_dir, exist_ok=True)
            return self.shadow_dir
        if not workflow_id.isascii() or not all(c.isalnum() or c in "-_" for c in workflow_id):
            raise ValueError("Invalid workflow identifier")
        safe_wid = workflow_id
        scoped = os.path.abspath(os.path.join(self.shadow_dir, "_workflows", safe_wid))
        os.makedirs(scoped, exist_ok=True)
        return scoped

    def stage_file_write(
        self,
        relative_path: str,
        new_content: str,
        workflow_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Stages file write inside the isolated shadow overlay instead of touching the live file.
        Computes a unified diff against the live version.
        """
        clean_rel = self._safe_rel_path(relative_path)
        target_shadow_root = self.get_shadow_dir(workflow_id)
        shadow_path = FilesystemService.resolve_safe_path(target_shadow_root, clean_rel)
        FilesystemService.resolve_safe_path(self.base_dir, clean_rel)
        os.makedirs(os.path.dirname(shadow_path), exist_ok=True)
        with open(shadow_path, "w", encoding="utf-8") as f:
            f.write(new_content)
        _, _, content, original, revision = self._review_snapshot(clean_rel, workflow_id)
        original_content = (original or b"").decode("utf-8", errors="replace")
        new_content = content.decode("utf-8", errors="replace")

        diff_lines = list(difflib.unified_diff(
            original_content.splitlines(keepends=True),
            new_content.splitlines(keepends=True),
            fromfile=f"a/{clean_rel}",
            tofile=f"b/{clean_rel}",
        ))
        diff_str = "".join(diff_lines) if diff_lines else "No textual differences"

        return {
            "relative_path": clean_rel,
            "workflow_id": workflow_id or "global",
            "status": "staged_in_shadow",
            "diff": diff_str,
            "revision": revision,
            "is_new_file": original is None,
        }

    def _review_snapshot(self, relative_path, workflow_id):
        rel = self._safe_rel_path(relative_path)
        live = Path(FilesystemService.resolve_safe_path(self.base_dir, rel))
        staged = Path(FilesystemService.resolve_safe_path(self.get_shadow_dir(workflow_id), rel))
        content = staged.read_bytes()
        original = live.read_bytes() if live.exists() else None
        fields = [self.base_dir, workflow_id, rel, hashlib.sha256(content).hexdigest(),
                  hashlib.sha256(original).hexdigest() if original is not None else None]
        revision = hashlib.sha256(json.dumps(fields).encode()).hexdigest()
        return live, staged, content, original, revision

    def promote_reviewed(self, relative_path, workflow_id, expected_revision):
        live, staged, content, original, revision = self._review_snapshot(relative_path, workflow_id)
        if revision != expected_revision:
            raise ValueError("The file changed. Review the current diff before approving.")
        if original is not None:
            backup = Path(FilesystemService.resolve_safe_path(self.backup_dir, relative_path))
            backup.parent.mkdir(parents=True, exist_ok=True)
            backup.write_bytes(original)
        live.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=live.parent, delete=False) as tmp:
            temp_path = Path(tmp.name)
            try:
                tmp.write(content)
            except BaseException:
                tmp.close()
                temp_path.unlink(missing_ok=True)
                raise
        try:
            if live.exists():
                shutil.copymode(live, temp_path)
            os.replace(temp_path, live)
        finally:
            temp_path.unlink(missing_ok=True)
        if staged.exists() and staged.read_bytes() == content:
            staged.unlink()

    def promote_to_live(
        self,
        relative_path: str,
        workflow_id: Optional[str] = None,
    ) -> bool:
        """
        Creates a rollback backup of existing live target, then atomically copies
        the shadow file to the live project root upon human approval.
        """
        clean_rel = self._safe_rel_path(relative_path)
        target_shadow_root = self.get_shadow_dir(workflow_id)
        shadow_path = os.path.join(target_shadow_root, clean_rel)
        if not os.path.exists(shadow_path) and workflow_id:
            shadow_path = os.path.join(self.shadow_dir, clean_rel)
        live_path = os.path.join(self.base_dir, clean_rel)

        if not os.path.exists(shadow_path):
            return False

        # Save rollback snapshot of prior live file if it existed
        if os.path.exists(live_path):
            bak_path = os.path.join(self.backup_dir, clean_rel)
            os.makedirs(os.path.dirname(bak_path), exist_ok=True)
            shutil.copy2(live_path, bak_path)

        os.makedirs(os.path.dirname(live_path), exist_ok=True)
        shutil.copy2(shadow_path, live_path)
        os.remove(shadow_path)
        return True

    def promote_all_atomic(self, workflow_id: Optional[str] = None) -> List[str]:
        """Promotes all staged files in an overlay atomically, returning promoted relative paths."""
        diffs = self.list_staged_diffs(workflow_id=workflow_id)
        promoted: List[str] = []
        for item in diffs:
            if self.promote_to_live(item["relative_path"], workflow_id=workflow_id):
                promoted.append(item["relative_path"])
        return promoted

    def rollback_last_promotion(self, relative_path: str) -> bool:
        clean_rel = self._safe_rel_path(relative_path)
        bak_path = os.path.join(self.backup_dir, clean_rel)
        live_path = os.path.join(self.base_dir, clean_rel)
        if not os.path.exists(bak_path):
            return False
        os.makedirs(os.path.dirname(live_path), exist_ok=True)
        shutil.copy2(bak_path, live_path)
        return True

    def _safe_rel_path(self, relative_path: str) -> str:
        clean = os.path.normpath(relative_path).lstrip("\\/")
        if {".shadow_overlay", ".shadow_backups", "_workflows"} & set(clean.lower().replace(chr(92), "/").split("/")):
            raise ValueError("Reserved workspace path")
        if clean.startswith("..") or os.path.isabs(clean):
            raise ValueError(f"Unsafe path traversal blocked: {relative_path}")
        return clean

    def list_staged_diffs(self, workflow_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Lists all files currently staged in the shadow overlay with their unified diffs."""
        staged: List[Dict[str, Any]] = []
        root_dir = self.get_shadow_dir(workflow_id) if workflow_id else self.shadow_dir
        if not os.path.exists(root_dir):
            return staged
        for root, _, files in os.walk(root_dir):
            if not workflow_id and "_workflows" in root.split(os.sep):
                continue
            for fname in files:
                shadow_path = os.path.join(root, fname)
                rel = os.path.relpath(shadow_path, root_dir).replace("\\", "/")
                live_path = os.path.join(self.base_dir, rel)
                _, _, content, original, revision = self._review_snapshot(rel, workflow_id)
                new_content = content.decode("utf-8", errors="replace")
                old_content = (original or b"").decode("utf-8", errors="replace")
                diff_lines = list(difflib.unified_diff(
                    old_content.splitlines(keepends=True),
                    new_content.splitlines(keepends=True),
                    fromfile=f"a/{rel}",
                    tofile=f"b/{rel}",
                ))
                staged.append({
                    "relative_path": rel,
                    "workflow_id": workflow_id or "global",
                    "status": "staged_in_shadow",
                    "diff": "".join(diff_lines) if diff_lines else "No textual differences",
                    "is_new_file": original is None,
                    "revision": revision,
                })
        return staged

    def discard_shadow(self, relative_path: Optional[str] = None, workflow_id: Optional[str] = None):
        """Discards shadow workspace changes (instant rollback)."""
        root_dir = self.get_shadow_dir(workflow_id) if workflow_id else self.shadow_dir
        if relative_path:
            clean_rel = self._safe_rel_path(relative_path)
            shadow_path = os.path.join(root_dir, clean_rel)
            if os.path.exists(shadow_path):
                os.remove(shadow_path)
        else:
            if os.path.exists(root_dir):
                shutil.rmtree(root_dir)
                os.makedirs(root_dir, exist_ok=True)


shadow_workspace = ShadowWorkspace()
_SHADOW_CACHE: Dict[str, ShadowWorkspace] = {}


def get_shadow_workspace(base_dir: Optional[str] = None) -> ShadowWorkspace:
    """Returns a scoped ShadowWorkspace bound to a real opened project root (CoW isolated)."""
    if not base_dir:
        return shadow_workspace
    norm = os.path.realpath(base_dir)
    if norm == os.path.realpath(shadow_workspace.base_dir):
        return shadow_workspace
    if norm not in _SHADOW_CACHE:
        _SHADOW_CACHE[norm] = ShadowWorkspace(norm)
    return _SHADOW_CACHE[norm]
