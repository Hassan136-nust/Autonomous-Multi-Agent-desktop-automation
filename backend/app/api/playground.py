"""Private, versioned text workspaces. No host paths or execution of project code."""
import difflib
import io
import json
import re
import uuid
import zipfile
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import JSON, Column, String, update
from sqlalchemy.exc import IntegrityError

from app.agents.github_repair import repair
from app.api.auth import get_current_user
from app.database.session import Base, get_db

router = APIRouter(prefix="/playground", tags=["Playground"])
SAMPLE = {
    "cart.py": "def add_item(item, cart=[]):\n    cart.append(item)\n    return cart\n",
    "settings.json": '{\n  "debug": true,\n  "verify_tls": false,\n  "currency": "USD",\n}\n',
    "brief.md": "# Campus shop\nCheck the cart before our class demo.\n",
    "notes.txt": "A new customer sometimes sees the previous cart.\n",
}
AGENTS = {"coding": "Code repair", "organize": "Sort files", "security": "Safer settings"}
LIMIT = 12


class Playground(Base):
    __tablename__ = "orbii_playgrounds"
    owner = Column(String(100), primary_key=True)
    revision = Column(String(32), nullable=False)
    snapshots = Column(JSON, nullable=False)


class Plan(BaseModel):
    revision: str
    agent: Literal["coding", "organize", "security", "restore"]
    target: str | None = None


class Apply(Plan):
    selected: list[str] = Field(max_length=12)


class Load(BaseModel):
    revision: str
    files: dict[str, str] | None = Field(default=None, max_length=12)


def checkpoint(title, files):
    return dict(id=uuid.uuid4().hex, title=title, files=files,
                time=datetime.now(timezone.utc).isoformat())


def view(revision, snapshots):
    return {"revision": revision, "files": snapshots[-1]["files"],
            "history": [{k: v for k, v in item.items() if k != "files"} for item in snapshots]}


async def workspace(session=Depends(get_current_user), db=Depends(get_db)):
    user = session["user"]
    owner = f"{user['tenant_id']}:{user['id']}"
    row = await db.get(Playground, owner)
    if row is None:
        row = Playground(owner=owner, revision=uuid.uuid4().hex,
                         snapshots=[checkpoint("Campus shop", SAMPLE)])
        db.add(row)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            row = await db.get(Playground, owner)
            if row is None:
                raise
    return row


def check(row, revision):
    if row.revision != revision:
        raise HTTPException(409, "Workspace changed. Refresh before reviewing again.")


async def save(db, row, revision, title, files):
    check(row, revision)
    snapshots = (row.snapshots + [checkpoint(title, files)])[-LIMIT:]
    token = uuid.uuid4().hex
    result = await db.execute(update(Playground).where(
        Playground.owner == row.owner, Playground.revision == revision
    ).values(revision=token, snapshots=snapshots).execution_options(synchronize_session=False))
    if result.rowcount != 1:
        raise HTTPException(409, "Another change was saved. Refresh to review it.")
    await db.commit()
    return view(token, snapshots)


def propose(agent, path, source):
    if agent == "organize" and "/" not in path:
        folder = {"py": "src", "json": "config", "md": "docs", "txt": "docs"}[path.rsplit(".", 1)[1]]
        return f"{folder}/{path}", source, "Move by file type. Relative references may need updating.", "Content unchanged"
    if agent == "coding" and path.endswith((".json", ".py")):
        try:
            after, reason, test = repair(source, path)
            return path, after, reason, test
        except (HTTPException, ValueError, SyntaxError, RecursionError, OverflowError):
            return None
    if agent == "security" and path.endswith(".json"):
        try:
            data = json.loads(source)
        except (ValueError, RecursionError):
            return None
        if not isinstance(data, dict):
            return None
        flags = {"debug": False, "verify_tls": True}
        keys = [k for k, value in flags.items() if data.get(k) is (not value)]
        if keys:
            after = source
            for key in keys:
                # Only rewrite a unique literal. Verify the parsed result before offering it.
                after, count = re.subn(r'("' + key + r'"\s*:\s*)(?:true|false)\b',
                                       lambda m: m[1] + json.dumps(flags[key]), after)
                if count != 1:
                    return None
                data[key] = flags[key]
            if json.loads(after) == data:
                return path, after, "Update " + ", ".join(keys) + " for safer defaults.", "JSON values verified"


def plan(row, req):
    check(row, req.revision)
    files = row.snapshots[-1]["files"]
    changes = []
    if req.agent == "restore":
        saved = next((s for s in row.snapshots if s["id"] == req.target), None)
        if not saved:
            raise HTTPException(404, "Checkpoint unavailable.")
        desired = saved["files"]
        paths = sorted(set(files) | set(desired))
        title = "Restore " + saved["title"].removeprefix("Restore ")
    else:
        paths = sorted(files)
        title = AGENTS[req.agent]
    for path in paths:
        before = files.get(path)
        if req.agent == "restore":
            after = desired.get(path)
            if before == after:
                continue
            dest, reason, test = path, "Return to the selected checkpoint.", "Saved copy"
        else:
            proposal = propose(req.agent, path, before)
            if not proposal:
                continue
            dest, after, reason, test = proposal
            if dest != path and dest in files:
                raise HTTPException(409, "Destination already exists.")
        diff = list(difflib.unified_diff((before or "").splitlines(), (after or "").splitlines(),
                                         fromfile=path, tofile=dest, lineterm=""))
        changes.append(dict(path=path, dest=dest, after=after, reason=reason, test=test, diff=diff,
                            action="Remove" if after is None else "Add" if before is None else
                            "Move" if path != dest else "Edit"))
    return title, changes


@router.get("")
async def state(row=Depends(workspace)):
    return view(row.revision, row.snapshots)


@router.post("/preview")
def preview(req: Plan, row=Depends(workspace)):
    title, changes = plan(row, req)
    return {"title": title, "changes": [{k: v for k, v in c.items() if k != "after"} for c in changes]}


@router.post("/apply")
async def apply(req: Apply, row=Depends(workspace), db=Depends(get_db)):
    title, changes = plan(row, req)
    ids = {c["path"] for c in changes}
    selected = set(req.selected)
    if not selected or not selected <= ids or (req.agent == "restore" and selected != ids):
        raise HTTPException(422, "Review the current changes first.")
    files = row.snapshots[-1]["files"].copy()
    for c in changes:
        if c["path"] in selected:
            files.pop(c["path"], None)
            if c["after"] is not None:
                files[c["dest"]] = c["after"]
    return await save(db, row, req.revision, title, files)


@router.post("/load")
async def load(req: Load, row=Depends(workspace), db=Depends(get_db)):
    files = req.files
    if files is not None:
        if not files or len({p.lower() for p in files}) != len(files) or sum(len(s.encode()) for s in files.values()) > 49152:
            raise HTTPException(422, "Use unique names and up to 48 KB total.")
        for path, text in files.items():
            if (not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}\.(py|json|txt|md)", path)
                    or re.search(r"(?i)secret|credential|password|token|^env\.|^(con|prn|aux|nul|com\d|lpt\d)\.", path)
                    or "\x00" in text or re.search(r"(?i)private key|gh[pousr]_|github_pat_|(?:password|secret|api[_-]?key|token)[\"']?\s*[:=]", text)):
                raise HTTPException(422, "Use simple filenames and non-sensitive text only.")
    return await save(db, row, req.revision, "Imported files" if files else "Campus shop", files or SAMPLE)


@router.get("/export")
def export(row=Depends(workspace)):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        for path, text in row.snapshots[-1]["files"].items():
            archive.writestr(path, text)
    return Response(out.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": "attachment; filename=orbii-project.zip"})
