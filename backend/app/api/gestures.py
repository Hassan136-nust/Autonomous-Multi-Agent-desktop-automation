# -*- coding: utf-8 -*-
"""
Vision-Based Spatial Hand Gesture & Camera Event Ingestion Router
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

from app.api.auth import get_current_user
from fastapi import Depends, APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Dict, Any, Optional
from app.agents.orchestrator import chief_of_staff
from app.core.event_bus import event_bus
from app.core.audit_ledger import audit_ledger
from app.execution.os_mouse import os_air_mouse

router = APIRouter(prefix="/gestures", tags=["Vision-Based Spatial Hand Gestures"])


class OSCursorToggleRequest(BaseModel):
    enabled: bool


class OSCursorActionRequest(BaseModel):
    x: float = Field(default=0.5, ge=0.0, le=1.0)
    y: float = Field(default=0.5, ge=0.0, le=1.0)
    action: str = Field(
        default="move",
        description="move | click | drag_start | drag_end | scroll | release_all",
    )
    scroll_delta_y: int = Field(default=0)


class GestureEventRequest(BaseModel):
    workflow_id: str
    gesture_type: str = Field(
        ...,
        description="Gesture: thumbs_up | open_palm_stop | point_hover | pinch_rotate | swipe_mode"
    )
    dwell_time_seconds: float = Field(
        default=1.5,
        description="Time the gesture was held continuously"
    )
    hand_landmarks: Optional[Dict[str, Any]] = Field(
        default=None,
        description="21 3D landmarks (X, Y, Z) from Google MediaPipe Hands"
    )


@router.post("/event")
async def process_gesture_event(req: GestureEventRequest, session: dict = Depends(get_current_user)):
    """
    Ingests touchless gesture commands detected via standard webcam:
    - thumbs_up (Held >= 1.5s) -> Authorizes pending high-risk action
    - open_palm_stop           -> Instant emergency stop / pause
    - point_hover              -> 3D Raycasting focus in Three.js scene
    """
    wid = req.workflow_id
    state = await chief_of_staff.get_or_hydrate_workflow(wid)

    if not state or state.tenant_id != session["user"]["tenant_id"]:
        raise HTTPException(status_code=404, detail="Workflow not found")

    # 1. Thumbs-Up Approval Gesture (Requires >= 1.5s Dwell Time to prevent Midas Touch)
    if req.gesture_type == "thumbs_up":
        if req.dwell_time_seconds < 1.5:
            return {
                "status": "dwell_time_incomplete",
                "message": f"Dwell time {req.dwell_time_seconds}s insufficient. Hold for >= 1.5s."
            }

        if state.status == "awaiting_approval":
            res = await chief_of_staff.decide_approval(
                workflow_id=wid,
                decision="approved",
                reason="Touchless authorization via verified Thumbs-Up hand gesture (Dwell Time: 1.5s)"
            )
            if "error" in res:
                raise HTTPException(409, res["error"])
            return {"status": "approved_via_gesture", "details": res}
        else:
            return {"status": "ignored", "message": "No pending approval active for this workflow."}

    # 2. Open Palm Emergency Stop Gesture (Instant, zero dwell-time required)
    elif req.gesture_type == "open_palm_stop":
        res = await chief_of_staff.emergency_stop(
            workflow_id=wid,
            reason="Touchless Emergency Stop triggered via Open Palm gesture"
        )
        return {"status": "emergency_stop_triggered", "details": res}

    # 3. Spatial Hover / 3D Raycasting
    elif req.gesture_type == "point_hover":
        await event_bus.emit_event(
            "gesture.spatial_hover",
            workflow_id=wid,
            payload={"landmarks": req.hand_landmarks}
        )
        return {"status": "spatial_hover_broadcast"}

    return {"status": "gesture_received", "gesture": req.gesture_type}


@router.get("/os-cursor/status")
async def get_os_cursor_status():
    return os_air_mouse.get_status()


@router.post("/os-cursor/toggle")
async def toggle_os_cursor(req: OSCursorToggleRequest):
    return os_air_mouse.set_enabled(req.enabled)


@router.post("/os-cursor")
async def control_os_cursor(req: OSCursorActionRequest):
    valid_actions = ("move", "click", "drag_start", "drag_end", "scroll", "release_all")
    if req.action not in valid_actions:
        raise HTTPException(status_code=400, detail=f"Invalid action. Choose from: {valid_actions}")
    return os_air_mouse.apply_action(
        x=req.x,
        y=req.y,
        action=req.action,
        scroll_delta_y=req.scroll_delta_y,
    )
