"""Build a cited meeting brief and an unsent calendar event from selected messages."""
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.api.auth import get_current_user
from app.api.github import screen

router = APIRouter(prefix="/meeting-prep", tags=["Meeting preparation"], dependencies=[Depends(get_current_user)])


class Message(BaseModel):
    id: str = Field(min_length=1,max_length=200)
    subject: str = Field(min_length=1,max_length=300)
    sender: str = Field(min_length=1,max_length=300)
    body: str = Field(min_length=1,max_length=16000)


class Thread(BaseModel):
    messages: list[Message] = Field(min_length=1,max_length=30)


@router.post("/brief")
def prepare(thread: Thread):
    agenda, questions, commitments, updates = [], [], [], []
    decisions = []
    seen = set()
    for msg in thread.messages:
        screen("\n".join((msg.subject,msg.sender,msg.body)),"The selected email")
        subject=re.sub(r"^(?:(?:re|fw|fwd):\s*)+","",msg.subject,flags=re.I).strip() or msg.subject
        for text in [subject]+re.split(r"(?<=[.!?])\s+|\n+",msg.body):
            text=text.strip()
            if not text or text.casefold() in seen: continue
            if text==subject: bucket=agenda
            elif text.startswith(">"): continue
            elif "?" in text: bucket=questions
            elif re.search(r"\b(?:agreed|confirmed|rescheduled|works better|works for me|let['’]s meet)\b",text,re.I): bucket=decisions
            elif re.search(r"\b(?:I|we)(?:['’]ll| will)\b|\b(?:promised|agreed to|will send|will share)\b",text,re.I): bucket=commitments
            elif re.search(r"\b(?:discuss|review|decide|agenda|align|confirm)\b",text,re.I): bucket=agenda
            elif not text.startswith(">"): bucket=updates
            else: continue
            seen.add(text.casefold())
            bucket.append(dict(text=text,source=msg.id,sender=msg.sender))
    return dict(agenda=agenda,questions=questions,commitments=commitments,decisions=decisions[::-1],updates=updates[::-1])


class CalendarDraft(BaseModel):
    title: str = Field(min_length=1,max_length=300)
    description: str = Field(max_length=20000)
    starts: datetime
    minutes: int = Field(ge=5,le=480)


def ical_text(text):
    return text.replace("\\","\\\\").replace("\r\n","\n").replace("\r","\n").replace("\n","\\n").replace(";","\\;").replace(",","\\,")


def fold(line):
    chunks=[""]
    for char in line:
        if len((chunks[-1]+char).encode())>75: chunks.append(" ")
        chunks[-1]+=char
    return "\r\n".join(chunks)


@router.post("/calendar")
def calendar(req: CalendarDraft):
    if req.starts.tzinfo is None: raise HTTPException(422,"Select a start time with a time zone.")
    def stamp(dt): return dt.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Orbii//Meeting Prep//EN","BEGIN:VEVENT",
           f"UID:{uuid.uuid4()}@orbii", "DTSTAMP:"+stamp(datetime.now(timezone.utc)),
           "DTSTART:"+stamp(req.starts),"DTEND:"+stamp(req.starts+timedelta(minutes=req.minutes)),
           "SUMMARY:"+ical_text(req.title),"DESCRIPTION:"+ical_text(req.description),"STATUS:TENTATIVE","END:VEVENT","END:VCALENDAR"]
    return Response("\r\n".join(map(fold,lines))+"\r\n",media_type="text/calendar",
                    headers={"Content-Disposition":'attachment; filename="meeting-draft.ics"'})
