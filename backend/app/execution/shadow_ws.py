# -*- coding: utf-8 -*-
"""
Shadow Workspace Manager: Copy-on-Write (CoW) Overlay & Atomic Rollbacks
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import os
import shutil
import difflib
from typing import Dict, Any, List, Optional


class ShadowWorkspace:
    def __init__(self, base_dir: str = "./sandbox"):
        self.base_dir = os.path.abspath(base_dir)
        self.shadow_dir = os.path.abspath(os.path.join(base_dir, ".shadow_overlay"))
        os.makedirs(self.base_dir, exist_ok=True)
        os.makedirs(self.shadow_dir, exist_ok=True)

    def stage_file_write(self, relative_path: str, new_content: str) -> Dict[str, Any]:
        """
        Stages file write inside the isolated shadow overlay instead of touching the live file.
        Computes a unified diff against the live version.
        """
        live_path = os.path.join(self.base_dir, relative_path)
        shadow_path = os.path.join(self.shadow_dir, relative_path)

        os.makedirs(os.path.dirname(shadow_path), exist_ok=True)

        original_content = ""
        if os.path.exists(live_path):
            with open(live_path, "r", encoding="utf-8", errors="ignore") as f:
                original_content = f.read()

        # Write to shadow workspace
        with open(shadow_path, "w", encoding="utf-8") as f:
            f.write(new_content)

        # Generate unified diff
        diff_lines = list(difflib.unified_diff(
            original_content.splitlines(keepends=True),
            new_content.splitlines(keepends=True),
            fromfile=f"a/{relative_path}",
            tofile=f"b/{relative_path}"
        ))
        diff_str = "".join(diff_lines) if diff_lines else "No textual differences"

        return {
            "relative_path": relative_path,
            "status": "staged_in_shadow",
            "diff": diff_str,
            "is_new_file": not os.path.exists(live_path)
        }

    def promote_to_live(self, relative_path: str) -> bool:
        """
        Atomically copies the shadow file to the live project root upon human approval.
        """
        shadow_path = os.path.join(self.shadow_dir, relative_path)
        live_path = os.path.join(self.base_dir, relative_path)

        if not os.path.exists(shadow_path):
            return False

        os.makedirs(os.path.dirname(live_path), exist_ok=True)
        shutil.copy2(shadow_path, live_path)
        os.remove(shadow_path)
        return True

    def discard_shadow(self, relative_path: Optional[str] = None):
        """Discards shadow workspace changes (instant rollback)."""
        if relative_path:
            shadow_path = os.path.join(self.shadow_dir, relative_path)
            if os.path.exists(shadow_path):
                os.remove(shadow_path)
        else:
            if os.path.exists(self.shadow_dir):
                shutil.rmtree(self.shadow_dir)
                os.makedirs(self.shadow_dir, exist_ok=True)


shadow_workspace = ShadowWorkspace()
