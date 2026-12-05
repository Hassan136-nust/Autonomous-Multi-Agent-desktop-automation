# -*- coding: utf-8 -*-
"""
Real-Time Event Dispatcher & Socket.IO Event Bus
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import asyncio
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
import socketio
from sqlalchemy import select

# Asynchronous Socket.IO Server with CORS enabled
sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")

SECTION_10_3_EVENT_TYPES = (
    "agent.initialized",
    "task.assigned",
    "agent.working",
    "message.sent",
    "agent.failed",
    "risk.scored",
    "approval.requested",
    "task.completed",
)


class EventBus:
    def __init__(self, socket_server: socketio.AsyncServer):
        self.sio = socket_server
        self.subscribers: List[Any] = []
        self.event_history: List[Dict[str, Any]] = []
        self._sequence_counters: Dict[str, int] = {}

    async def _persist_event(self, envelope: Dict[str, Any]) -> None:
        try:
            from app.database.session import AsyncSessionLocal
            from app.database.models import WorkflowEventLogRecord

            async with AsyncSessionLocal() as session:
                rec = WorkflowEventLogRecord(
                    id=envelope["id"],
                    schema_version=envelope["schema_version"],
                    workflow_id=envelope["workflow_id"],
                    event_type=envelope["event_type"],
                    agent_id=envelope["agent_id"],
                    sequence_no=envelope["sequence_no"],
                    payload=envelope["payload"],
                )
                session.add(rec)
                await session.commit()
        except Exception:
            # Non-fatal when called before init_db or in headless unit tests
            pass

    async def emit_event(
        self,
        event_type: str,
        workflow_id: str,
        payload: Dict[str, Any],
        agent_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Emits a structured event envelope to the room 'workflow:{workflow_id}'
        and to the global monitoring room 'global:3d_universe'.
        """
        seq = self._sequence_counters.get(workflow_id, 0) + 1
        self._sequence_counters[workflow_id] = seq

        envelope = {
            "id": str(uuid.uuid4()),
            "schema_version": "1.0",
            "sequence_no": seq,
            "event_type": event_type,
            "workflow_id": workflow_id,
            "agent_id": agent_id or "system",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "payload": payload
        }
        self.event_history.append(envelope)
        await self._persist_event(envelope)

        room = f"workflow:{workflow_id}"
        try:
            await self.sio.emit(event_type, envelope, room=room)
            await self.sio.emit("system.event_feed", envelope, room="global:3d_universe")
        except Exception:
            # Allows functioning cleanly in headless test environments without active WS client
            pass

        return envelope

    def record_sync_event(
        self,
        event_type: str,
        workflow_id: str,
        payload: Dict[str, Any],
        agent_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Synchronous helper for sync workflow constructors; persists asynchronously if a loop is running."""
        seq = self._sequence_counters.get(workflow_id, 0) + 1
        self._sequence_counters[workflow_id] = seq
        envelope = {
            "id": str(uuid.uuid4()),
            "schema_version": "1.0",
            "sequence_no": seq,
            "event_type": event_type,
            "workflow_id": workflow_id,
            "agent_id": agent_id or "system",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "payload": payload,
        }
        self.event_history.append(envelope)
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self._persist_event(envelope))
            loop.create_task(self.sio.emit(event_type, envelope, room=f"workflow:{workflow_id}"))
            loop.create_task(self.sio.emit("system.event_feed", envelope, room="global:3d_universe"))
        except RuntimeError:
            pass
        return envelope

    def get_events_for_workflow(self, workflow_id: str) -> List[Dict[str, Any]]:
        return [e for e in self.event_history if e.get("workflow_id") == workflow_id]

    async def fetch_events_for_workflow(
        self,
        workflow_id: str,
        event_type: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Reads immutable workflow event log from SQLite/Postgres with in-memory fallback."""
        mem_events = self.get_events_for_workflow(workflow_id)
        rows_out: List[Dict[str, Any]] = []
        try:
            from app.database.session import AsyncSessionLocal
            from app.database.models import WorkflowEventLogRecord

            async with AsyncSessionLocal() as session:
                stmt = (
                    select(WorkflowEventLogRecord)
                    .where(WorkflowEventLogRecord.workflow_id == workflow_id)
                    .order_by(WorkflowEventLogRecord.sequence_no.asc(), WorkflowEventLogRecord.timestamp.asc())
                )
                if event_type:
                    stmt = stmt.where(WorkflowEventLogRecord.event_type == event_type)
                res = await session.execute(stmt)
                for row in res.scalars().all():
                    rows_out.append({
                        "id": row.id,
                        "schema_version": row.schema_version,
                        "sequence_no": row.sequence_no,
                        "event_type": row.event_type,
                        "workflow_id": row.workflow_id,
                        "agent_id": row.agent_id,
                        "timestamp": row.timestamp.replace(tzinfo=timezone.utc).isoformat() if row.timestamp else "",
                        "payload": row.payload or {},
                    })
        except Exception:
            rows_out = []

        if not rows_out:
            rows_out = [
                e for e in mem_events
                if not event_type or e.get("event_type") == event_type
            ]
        return rows_out


event_bus = EventBus(sio)


# Socket.IO Event Handlers
@sio.event
async def connect(sid, environ):
    # Default join to global 3D visualization feed
    await sio.enter_room(sid, "global:3d_universe")


@sio.event
async def join_workflow(sid, data):
    workflow_id = data.get("workflow_id") if isinstance(data, dict) else data
    if workflow_id:
        room = f"workflow:{workflow_id}"
        await sio.enter_room(sid, room)
        await sio.emit("room_joined", {"room": room, "status": "active"}, to=sid)


@sio.event
async def disconnect(sid):
    pass
