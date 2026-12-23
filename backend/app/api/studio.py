"""Orbii's private notebook, guided activities and ordered text workflows."""
from app.services import garden
from collections import Counter
from datetime import datetime, timezone
import re
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import Column, Integer, JSON, String, select, update, delete

from app.api.meeting_prep import prepare, Message, Thread
from app.api.auth import get_current_user
from app.database.session import Base, get_db

router = APIRouter(prefix="/studio", tags=["Orbii studio"])
Operation = Literal["clean", "summary", "keywords", "tasks", "outline", "explain", "recall", "brief", "reply"]
Source = Literal["Garden", "Magic Lens", "Air Canvas"]
Kind = Literal["memory", "flow", "lesson"]


class Entry(Base):
    __tablename__ = "orbii_studio"
    id = Column(String(32), primary_key=True)
    owner = Column(String(100), nullable=False, index=True)
    kind = Column(String(16), nullable=False)
    content = Column(JSON, nullable=False)
    created = Column(String(40), nullable=False)
    uses = Column(Integer, nullable=False, default=0)
    version = Column(Integer, nullable=False, default=1)


def owner(session=Depends(get_current_user)):
    user = session["user"]
    return f"{user['tenant_id']}:{user['id']}"


class Item(BaseModel):
    kind: Kind
    title: str = Field(min_length=1, max_length=100)
    text: str = Field(default="", max_length=12000)
    source: Source = "Garden"
    steps: list[Operation] = Field(default_factory=list, max_length=6)
    version: int = 0

    @model_validator(mode="after")
    def valid(self):
        if not self.title.strip() or (self.kind == "flow" and not self.steps):
            raise ValueError("Title and workflow steps required")
        if self.kind == "memory" and not self.text.strip():
            raise ValueError("Memory cannot be blank")
        if self.kind == "lesson" and self.title not in ("Magic Lens", "Memory Garden", "Air Canvas"):
            raise ValueError("Unknown lesson")
        return self


def serialize(row):
    return dict(row.content, kind=row.kind, id=row.id, created=row.created,
                uses=row.uses, version=row.version)


@router.get("/items")
async def items(kind: Kind, user=Depends(owner), db=Depends(get_db)):
    query = select(Entry).where(Entry.owner == user, Entry.kind == kind).order_by(Entry.created.desc())
    return [serialize(row) for row in (await db.scalars(query)).all()]


@router.post("/items")
async def create(item: Item, user=Depends(owner), db=Depends(get_db)):
    row = Entry(id=uuid4().hex, owner=user, kind=item.kind,
                created=datetime.now(timezone.utc).isoformat(),
                content=item.model_dump(exclude={"kind", "version"}))
    db.add(row)
    await db.commit()
    return serialize(row)


@router.put("/items/{key}")
async def edit(key: str, item: Item, user=Depends(owner), db=Depends(get_db)):
    result = await db.execute(update(Entry).where(
        Entry.owner == user, Entry.id == key, Entry.kind == item.kind, Entry.version == item.version
    ).values(content=item.model_dump(exclude={"kind", "version"}), version=Entry.version + 1))
    if not result.rowcount:
        raise HTTPException(409, "Entry changed or unavailable. Reload before editing.")
    await db.commit()
    return {"saved": True}


@router.delete("/items/{key}")
async def remove(key: str, version: int, user=Depends(owner), db=Depends(get_db)):
    result = await db.execute(delete(Entry).where(Entry.owner == user, Entry.id == key, Entry.version == version))
    if not result.rowcount:
        raise HTTPException(409, "Entry changed or unavailable. Reload before deleting.")
    await db.commit()
    return {"deleted": True}


@router.post("/items/{key}/use")
async def reuse(key: str, user=Depends(owner), db=Depends(get_db)):
    result = await db.execute(update(Entry).where(Entry.owner == user, Entry.id == key)
                              .values(uses=Entry.uses + 1))
    if not result.rowcount:
        raise HTTPException(404, "No such entry.")
    await db.commit()
    return {"saved": True}


@router.post("/recall")
async def recall(req: garden.Question, user=Depends(owner), db=Depends(get_db)):
    rows = await db.scalars(select(Entry).where(Entry.owner == user, Entry.kind == "memory")
                            .order_by(Entry.created.desc()))
    return garden.rank(rows.all(), req.text)


class Ask(garden.Question):
    memories: list[garden.MemoryRef] = Field(min_length=1, max_length=3)
    allow_provider: bool = False


@router.post("/ask")
async def ask(req: Ask, user=Depends(owner), db=Depends(get_db)):
    if not req.allow_provider or not req.text.strip():
        raise HTTPException(422, "Enter a question and confirm sharing the selected notes.")
    notes = await garden.resolve(db, Entry, user, req.memories)
    answer = await garden.generate(
        "Answer the request using only the provided memories for personal facts. "
        "Cite supporting notes as [1], [2] in a short source note after the answer.",
        {"request": req.text, "memories": notes})
    await garden.record_usage(db, Entry, user, req.memories)
    return {"answer": answer, "sources": [note["title"] for note in notes]}


class Run(BaseModel):
    memories: list[garden.MemoryRef] = Field(default_factory=list, max_length=3)
    text: str = Field(min_length=1, max_length=12000)
    steps: list[Operation] = Field(min_length=1, max_length=6)
    allow_provider: bool = False


def extract(text, action):
    lines = [re.sub(r"[ \t]+", " ", s.strip()) for s in text.splitlines() if s.strip()]
    if action == "clean":
        return "\n".join(lines)
    sentences = re.split(r"(?<=[.!?])\s+|\n+", "\n".join(lines))
    if action == "outline":
        return "\n".join("• " + line for line in sentences)
    if action == "tasks":
        tasks = [s for s in sentences if re.search(
            r"(?i)\b(must|should|todo|please|need|action|send|review|prepare|complete|submit|fix|schedule|deadline|by|due|update|finish|test|assign)\b", s)]
        if not tasks:
            raise HTTPException(422, "No explicit task language found. Try an outline instead.")
        return "\n".join("☐ " + s for s in tasks)
    stop = set("that this these those there from then must your with they when will have were what about into should would could".split())
    words = [[w for w in re.findall(r"\b\w{4,}\b", s.lower()) if w not in stop] for s in sentences]
    counts = Counter(w for part in words for w in part)
    if action == "keywords":
        if not counts:
            raise HTTPException(422, "No keywords of four or more characters found.")
        return ", ".join(w for w, _ in counts.most_common(10))
    scores = [sum(counts[w] for w in set(part)) / max(1, len(part)) ** .5 for part in words]
    take = min(3, (len(sentences)+1)//2)
    positions = sorted(range(len(scores)), key=lambda i: -scores[i])[:take]
    return " ".join(sentences[i] for i in sorted(positions))


@router.post("/run")
async def run(req: Run, user=Depends(owner), db=Depends(get_db)):
    value = req.text.strip()
    if not value:
        raise HTTPException(422, "Enter some text first.")
    ai = [op for op in req.steps if op in ("explain", "reply")]
    if ai and (not req.allow_provider or len(ai) > 1):
        raise HTTPException(422, "Confirm sharing and use only one AI step.")
    if req.steps.count("recall") > 1:
        raise HTTPException(422, "Use Garden recall only once.")
    notes = await garden.resolve(db, Entry, user, req.memories) if "recall" in req.steps else []
    trace = []
    for step in req.steps:
        if step == "recall":
            value += "\n\nGarden notes\n" + "\n".join(n["title"] + " — " + n["text"] for n in notes)
        elif step == "brief":
            brief = prepare(Thread(messages=[Message(id="canvas", subject="Canvas notes", sender="Canvas", body=value)]))
            value = "\n\n".join(label + "\n" + "\n".join("• " + point["text"] for point in brief[key])
                for key, label in (("agenda","Agenda"), ("decisions","Decisions"), ("questions","Open questions"),
                                   ("commitments","Follow-ups"), ("updates","Updates")) if brief[key])
        elif step in ("explain", "reply"):
            task = ("Write an unsent email reply with a subject, greeting, concise answer and sign-off. "
                    "Use any supplied preferences for tone. Do not quote private notes."
                    if step == "reply" else "Explain this passage in plain language with an example in under 250 words.")
            value = await garden.generate(task, {"source": value})
        else:
            value = extract(value, step)
        if len(value) > 12000:
            raise HTTPException(422, "Result exceeds 12,000 characters. Shorten your input.")
        trace.append({"step": step, "text": value})
    if notes:
        await garden.record_usage(db, Entry, user, req.memories)
    return trace


class Guidance(BaseModel):
    page: Literal["memory-garden","air-canvas","magic-lens","github","workflows","meeting-prep"]
    ready: set[Literal["input","details","steps","saved","image","repo","pull","diff","review","output","consent","notes","messages"]] = Field(default_factory=set)
    stuck: bool = False


def next_action(page, flags):
    if page == "memory-garden":
        if "saved" in flags:
            return "reuse", "Open this saved note in Air Canvas to turn it into a brief or a task list."
        if "input" not in flags:
            return "title", "Name your memory. Try My HCI Supervisor."
        if "details" not in flags:
            return "details", "Add a fact in the note below the title. For example, My supervisor is Dr. Farzana Jabeen."
        return "save", "Your title and note are ready. Use the highlighted button to save this memory."
    if page == "air-canvas":
        if "output" in flags:
            return "output", "Inspect the final text. Expand a step to see what changed, or review a calendar draft."
        if "input" not in flags:
            return "input", "Paste a message or notes first. For task extraction include an action like “Please review the slides.”"
        if "steps" not in flags:
            return "recipe", "Choose a recipe or draw a loop to add the selected skill."
        if "notes" in flags:
            return "notes", "Select a matching memory. If there is no match, add a topic from the note or remove Garden notes."
        if "consent" in flags:
            return "consent", "Read the sharing notice before using AI. Remove the AI step to keep processing local to Orbii."
        return "run", "Run the steps in number order. You can also hold a thumbs up in gesture mode."
    if page == "magic-lens":
        if "input" in flags:
            return "run", "Correct any recognition errors, choose a skill and run it."
        if "image" in flags:
            return "read", "Draw a box around the text, then read the selection."
        return "capture", "Upload a clear screenshot or capture a window. Keep private details outside the crop."
    if page == "github":
        if "review" not in flags:
            return "review", "Choose Review a pull request to inspect an existing change."
        if "repo" not in flags:
            return "repo", "Choose the repository containing your pull request."
        if "pull" not in flags:
            return "pull", "Pick an open pull request. If the list is empty, check the repository."
        if "diff" not in flags:
            return "pull", "Check the changed file and coverage notice. Only screened changes can be analyzed."
        return "diff", "Read the highlighted changes before drafting feedback. Posting requires a separate decision."
    if page == "meeting-prep":
        if "output" in flags:
            return "calendar", "Check the title, local time and notes. Downloading a draft sends no invitations."
        if "messages" in flags:
            return "prepare", "Check which messages to include and prepare the brief."
        return "email", "Open Email Triage and select Prepare meeting on a message."
    if "input" in flags:
        return "preview", "Preview the plan to inspect the steps before executing. For a personal draft use Ask your Garden."
    return "goal", "Describe one outcome and include the relevant details. Start with the checklist example if you need a prompt."


@router.post("/coach")
async def coach(req: Guidance, user=Depends(owner), db=Depends(get_db)):
    target, hint = next_action(req.page, req.ready)
    lesson = req.page.replace("-", " ").title()
    practiced = any(c.get("title") == lesson for c in (await db.scalars(
        select(Entry.content).where(Entry.owner == user, Entry.kind == "lesson"))))
    return {"target": target, "hint": hint, "suggest": req.stuck or not practiced, "practiced": practiced}
