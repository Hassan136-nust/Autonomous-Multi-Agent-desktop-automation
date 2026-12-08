"""Reversible file organization in a dedicated, disposable sample workspace."""
import hashlib
import json
import os
import uuid
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.api.auth import get_current_user
from app.core.audit_ledger import audit_ledger
from app.risk_engine.policy import PolicyGateway

router = APIRouter(prefix="/file-demo", tags=["Portfolio demos"])
_samples = TemporaryDirectory(prefix="orrery-samples-")
SOURCE = "Inbox/meeting-notes.txt"
DESTINATION = "Documents/meeting-notes.txt"


class Decision(BaseModel):
    revision: str


def workspace(session=Depends(get_current_user)):
    tenant = session["user"]["tenant_id"]
    root = Path(_samples.name, hashlib.sha256(tenant.encode()).hexdigest())
    return root, session["user"]["email"]


def preview(root):
    moved = (root / DESTINATION).exists()
    source, target = (DESTINATION, SOURCE) if moved else (SOURCE, DESTINATION)
    if not moved and not (root / SOURCE).exists():
        (root / SOURCE).parent.mkdir(parents=True, exist_ok=True)
        (root / SOURCE).write_text("Meeting notes\nReview the proposed filing change.\n", encoding="utf-8")
    content = (root / source).read_bytes()
    version = root / "revision"
    if not version.exists():
        version.write_text(uuid.uuid4().hex)
    revision = hashlib.sha256(json.dumps([root.name, version.read_text(), source, target, content.hex()]).encode()).hexdigest()
    risk = PolicyGateway.evaluate_and_enforce("write", target, context={"in_shadow_workspace": False})
    return {"source": source, "target": target, "moved": moved, "revision": revision,
            "risk_level": risk["risk_level"], "decision": risk["decision"]}


@router.get("")
async def inspect(scope=Depends(workspace)):
    return preview(scope[0])


@router.post("/approve")
async def approve(req: Decision, scope=Depends(workspace)):
    root, operator = scope
    change = preview(root)
    if change["revision"] != req.revision:
        raise HTTPException(409, "The sample changed. Review its current location.")
    if change["decision"] == "BLOCKED":
        raise HTTPException(403, "Policy blocked this move")
    source, target = root / change["source"], root / change["target"]
    target.parent.mkdir(parents=True, exist_ok=True)
    os.rename(source, target)
    (root / "revision").write_text(uuid.uuid4().hex)
    audit_ledger.append(root.name[:36], "demo.move_reverted" if change["moved"] else "demo.move_approved",
                        operator, change)
    return preview(root)
