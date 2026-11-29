# -*- coding: utf-8 -*-
"""
Artifact Storage Service (S3 / MinIO with Local Filesystem Fallback)
Stores diff patches, executive PDF reports, execution logs, and media assets.
"""

import os
from typing import Optional


class ArtifactStorageService:
    """Stores workflow artifacts in S3/MinIO when configured, or local ./data/artifacts/."""

    LOCAL_ROOT = os.path.join(os.getcwd(), "data", "artifacts")

    @classmethod
    def save_artifact(cls, workflow_id: str, filename: str, content: bytes) -> str:
        target_dir = os.path.join(cls.LOCAL_ROOT, workflow_id)
        os.makedirs(target_dir, exist_ok=True)
        path = os.path.join(target_dir, filename)
        with open(path, "wb") as f:
            f.write(content)
        return path

    @classmethod
    def read_artifact(cls, workflow_id: str, filename: str) -> Optional[bytes]:
        path = os.path.join(cls.LOCAL_ROOT, workflow_id, filename)
        if not os.path.exists(path):
            return None
        with open(path, "rb") as f:
            return f.read()
