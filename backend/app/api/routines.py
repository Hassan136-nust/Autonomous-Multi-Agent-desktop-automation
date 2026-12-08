"""Record and preview folder organization using relative paths and content digests."""
import re
from collections import defaultdict
from pathlib import PurePosixPath
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from app.api.github import owner
from app.agents.github_issue import protected_path
from app.agents.routine_agent import pattern, suggest
from app.database.models import DesktopRoutine, RoutineFeedback
from app.database.session import get_db

router=APIRouter(prefix="/routines",tags=["Desktop routines"])


def safe_path(path):
    if (not path or len(path)>512 or PurePosixPath(path).is_absolute() or "\\" in path or ":" in path
            or any(p in {"",".",".."} or p.startswith(".") for p in path.split("/")) or protected_path(path)):
        raise ValueError("Choose a relative, non-sensitive file path inside the selected folder.")
    return path


class File(BaseModel):
    path: str
    digest: str = Field(pattern=r"^[a-f0-9]{64}$")
    _path=field_validator("path")(safe_path)


class Recording(BaseModel):
    before: list[File] = Field(max_length=500)
    after: list[File] = Field(max_length=500)


class Step(BaseModel):
    action: Literal["copy", "move", "rename"]
    source: str
    target: str
    _paths=field_validator("source","target")(safe_path)


class Recipe(BaseModel):
    name: str = Field(min_length=1,max_length=100)
    steps: list[Step] = Field(min_length=1,max_length=100)


def index(files):
    result={f.path:f.digest for f in files}
    if len(result)!=len(files): raise HTTPException(422,"Duplicate file paths in folder snapshot.")
    return result


def validate_steps(steps):
    targets=[s.target.casefold() for s in steps]
    sources={s.source.casefold() for s in steps}
    moves=[s.source.casefold() for s in steps if s.action != "copy"]
    if any(s.action == "rename" and PurePosixPath(s.source).parent != PurePosixPath(s.target).parent for s in steps):
        raise HTTPException(422, "Rename changes the name within its folder. Use Move for a different folder.")
    if (len(set(targets))!=len(targets) or sources.intersection(targets) or
            any(sum(s.source.casefold()==m for s in steps)>1 for m in moves)):
        raise HTTPException(422,"Give each step a distinct destination and each moved file a single use.")


@router.post("/record")
def record(req: Recording, who=Depends(owner)):
    before,after=index(req.before),index(req.after)
    removed, retained, added = defaultdict(list), defaultdict(list), defaultdict(list)
    steps, skipped = [], []
    for path, digest in before.items():
        if path not in after:
            removed[digest].append(path)
        elif after[path] == digest:
            retained[digest].append(path)
        else:
            skipped.append(path)
    for path,digest in after.items():
        if path not in before:
            added[digest].append(path)
    for digest, destinations in added.items():
        gone, kept = removed[digest], retained[digest]
        if len(gone) == len(destinations) == 1:
            source, target = gone[0], destinations[0]
            if source.casefold() == target.casefold():
                skipped.append(target)
                continue
            action = "rename" if PurePosixPath(source).parent == PurePosixPath(target).parent else "move"
            steps.append(Step(action=action, source=source, target=target))
        elif not gone and len(kept) == 1:
            steps.extend(Step(action="copy", source=kept[0], target=target) for target in destinations)
        else:
            skipped.extend(destinations)
    moved = {s.source for s in steps if s.action != "copy"}
    skipped.extend(path for paths in removed.values() for path in paths if path not in moved)
    return dict(steps=steps[:100], skipped=skipped + [s.target for s in steps[100:]])


@router.get("")
async def list_routines(who=Depends(owner),db=Depends(get_db)):
    rows=(await db.scalars(select(DesktopRoutine).where(DesktopRoutine.owner==who).order_by(DesktopRoutine.name))).all()
    return [dict(id=r.id,name=r.name,steps=r.steps) for r in rows]


@router.post("")
async def save(req: Recipe,who=Depends(owner),db=Depends(get_db)):
    validate_steps(req.steps)
    row=DesktopRoutine(id=str(uuid4()),owner=who,name=req.name,steps=[s.model_dump() for s in req.steps])
    db.add(row);await db.commit()
    return {"id":row.id}


class Preview(BaseModel):
    files:list[File]=Field(max_length=500)


class Organize(Preview):
    operation: Literal["sort", "prefix"]
    prefix: str = Field(default="", max_length=48, pattern=r"^[A-Za-z0-9_-]*$")


def build_plan(steps, files):
    names = {p.casefold() for p in files}
    plan = []
    targets = [step["target"].casefold() for step in steps]
    for step in steps:
        target = step["target"]
        reason = "" if step["source"] in files else "Source missing"
        if targets.count(target.casefold()) > 1:
            reason = "Multiple files have this destination"
        elif target.casefold() in names:
            reason = "Destination exists"
        elif any(str(parent).casefold() in names for parent in PurePosixPath(target).parents):
            reason = "Destination parent is a file"
        plan.append({**step, "digest":files.get(step["source"]), "reason":reason})
    return {"steps":plan, "ready":bool(plan) and all(not step["reason"] for step in plan)}


async def owned_routine(db, routine_id, who, *, lock=False):
    query = select(DesktopRoutine).where(DesktopRoutine.id == routine_id, DesktopRoutine.owner == who)
    row = await db.scalar(query.with_for_update() if lock else query)
    if row is None:
        raise HTTPException(404, "Routine unavailable.")
    return row


@router.post("/{routine_id}/learned-plan")
async def learned_plan(routine_id: str, req: Preview, who=Depends(owner), db=Depends(get_db)):
    row = await owned_routine(db, routine_id, who)
    files = index(req.files)
    memory = await db.get(RoutineFeedback, row.id)
    feedback = memory.examples if memory else []
    proposed, unmatched = suggest(files, row.steps, feedback)
    steps = []
    for item in proposed:
        try:
            Step.model_validate(item)
        except ValueError:
            unmatched += 1
        else:
            steps.append(item)
    if len(steps) > 100:
        raise HTTPException(422, "Choose a smaller folder. This plan exceeds 100 file changes.")
    return {**build_plan(steps, files), "unmatched":unmatched, "examples":len(row.steps) + len(feedback)}


@router.post("/{routine_id}/feedback")
async def remember(routine_id: str, req: Step, who=Depends(owner), db=Depends(get_db)):
    validate_steps([req])
    row = await owned_routine(db, routine_id, who, lock=True)
    if not pattern(req.model_dump()):
        raise HTTPException(422, "Teach a move that keeps the filename or a rename that adds a prefix.")
    memory = await db.get(RoutineFeedback, row.id)
    rows = [example for example in (memory.examples if memory else []) if example["source"] != req.source]
    examples = (rows + [req.model_dump()])[-100:]
    if memory:
        memory.examples = examples
    else:
        db.add(RoutineFeedback(routine_id=row.id, examples=examples))
    await db.commit()
    return {"examples":len(row.steps) + len(examples)}


@router.post("/organize")
def organize(req: Organize, who=Depends(owner)):
    if req.operation == "prefix" and (not req.prefix or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", req.prefix)):
        raise HTTPException(422, "Enter a prefix starting with a letter or number.")
    files = index(req.files)
    steps = []
    for source in sorted(files, key=str.casefold):
        if "/" in source:
            continue
        if req.operation == "sort":
            suffix = PurePosixPath(source).suffix[1:].lower()
            group = suffix if re.fullmatch(r"[a-z0-9]{1,16}", suffix) else "other"
            action, target = "move", f"By type/{group}/{source}"
        else:
            prefix = req.prefix + "_"
            if source.casefold().startswith(prefix.casefold()):
                continue
            action, target = "rename", prefix + source
        try:
            steps.append(Step(action=action, source=source, target=target))
        except ValueError:
            raise HTTPException(422, "The rule produces a protected or invalid destination. Choose another prefix or folder.")
    if len(steps) > 100:
        raise HTTPException(422, "Choose a folder with at most 100 matching files.")
    validate_steps(steps)
    return build_plan([step.model_dump() for step in steps], files)


@router.post("/{routine_id}/preview")
async def preview(routine_id:str,req:Preview,who=Depends(owner),db=Depends(get_db)):
    row=await db.get(DesktopRoutine,routine_id)
    if not row or row.owner!=who: raise HTTPException(404,"Routine unavailable.")
    return build_plan(row.steps, index(req.files))
