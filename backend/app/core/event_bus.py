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

# Asynchronous Socket.IO Server with CORS enabled
sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")


class EventBus:
    def __init__(self, socket_server: socketio.AsyncServer):
        self.sio = socket_server
        self.subscribers: List[Any] = []
        self.event_history: List[Dict[str, Any]] = []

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
        envelope = {
            "id": str(uuid.uuid4()),
            "schema_version": "1.0",
            "event_type": event_type,
            "workflow_id": workflow_id,
            "agent_id": agent_id or "system",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "payload": payload
        }
        self.event_history.append(envelope)

        room = f"workflow:{workflow_id}"
        try:
            await self.sio.emit(event_type, envelope, room=room)
            await self.sio.emit("system.event_feed", envelope, room="global:3d_universe")
        except Exception:
            # Allows functioning cleanly in headless test environments without active WS client
            pass

        return envelope

    def get_events_for_workflow(self, workflow_id: str) -> List[Dict[str, Any]]:
        return [e for e in self.event_history if e.get("workflow_id") == workflow_id]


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
