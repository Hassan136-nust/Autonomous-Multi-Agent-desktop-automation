# -*- coding: utf-8 -*-
"""
Code & Import-Graph Dependency Impact Analyzer (Phase 3)
Parses Python (ast.parse) and TypeScript/JS imports to discover real reverse
dependencies for Predictive Risk Intelligence and 3D Blast Radius calculation.
"""

import ast
import os
import re
from typing import List


class ImpactAnalyzer:
    TS_IMPORT_RE = re.compile(r"""(?:import|from)\s+['"]([^'"]+)['"]""")

    @classmethod
    def find_dependents(
        cls,
        target_resource: str,
        search_root: str = "./app",
        limit: int = 8,
    ) -> List[str]:
        """
        Finds source files inside `search_root` that import or reference
        the target module/resource stem.
        """
        if not target_resource or not os.path.exists(search_root):
            return []

        norm_target = target_resource.replace("\\", "/").strip("/")
        stem = os.path.splitext(os.path.basename(norm_target))[0]
        if not stem or len(stem) < 3 or norm_target.startswith("http"):
            return []

        dependents: List[str] = []
        for root, _, files in os.walk(search_root):
            if any(skip in root for skip in ("venv", "node_modules", "__pycache__", ".git", ".next")):
                continue
            for fname in files:
                if not fname.endswith((".py", ".ts", ".tsx", ".js")):
                    continue
                full_path = os.path.join(root, fname)
                rel = os.path.relpath(full_path, search_root).replace("\\", "/")
                if rel.endswith(norm_target) or os.path.splitext(fname)[0] == stem:
                    continue
                try:
                    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                        src = f.read(32000)
                except OSError:
                    continue

                matched = False
                if fname.endswith(".py"):
                    try:
                        tree = ast.parse(src)
                        for node in ast.walk(tree):
                            if isinstance(node, ast.Import):
                                if any(stem in alias.name.split(".") for alias in node.names):
                                    matched = True
                                    break
                            elif isinstance(node, ast.ImportFrom) and node.module:
                                if stem in node.module.split(".") or any(
                                    a.name == stem for a in node.names
                                ):
                                    matched = True
                                    break
                    except SyntaxError:
                        matched = stem in src
                else:
                    for m in cls.TS_IMPORT_RE.findall(src):
                        if stem in m:
                            matched = True
                            break

                if matched:
                    dependents.append(rel)
                    if len(dependents) >= limit:
                        return dependents
        return dependents
