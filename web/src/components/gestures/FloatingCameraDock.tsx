"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AirCursorState, MediaPipeHandTracker } from "@/components/gestures/MediaPipeHandTracker";
import { CameraReview, currentCameraReview, openCameraGate } from "./cameraGate";
import { apiFetch } from "@/lib/api";
import { useHuntrSocket } from "@/lib/socket";
import toast from "react-hot-toast";
import {
  Archive,
  Camera,
  CheckCircle2,
  X,
  GripVertical,
  Monitor,
  MousePointer2,
  OctagonAlert,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

interface SpatialDragItem {
  id: string;
  type: string;
  label: string;
}

const SMART_DROP_ZONES = [
  {
    id: "approve_or_stage",
    label: "Approve / Stage in Shadow",
    color: "border-emerald-400 bg-emerald-50/95 text-emerald-800",
    activeColor: "ring-4 ring-emerald-400/40 scale-105 bg-emerald-100",
    icon: CheckCircle2,
  },
  {
    id: "analyze_ai",
    label: "Analyze / Triage with AI",
    color: "border-purple-400 bg-purple-50/95 text-purple-800",
    activeColor: "ring-4 ring-purple-400/40 scale-105 bg-purple-100",
    icon: Sparkles,
  },
  {
    id: "reject_or_archive",
    label: "Reject / Archive",
    color: "border-rose-400 bg-rose-50/95 text-rose-800",
    activeColor: "ring-4 ring-rose-400/40 scale-105 bg-rose-100",
    icon: Archive,
  },
];

const SWIPE_ROUTES = [
  "/dashboard",
  "/workflows",
  "/email-triage",
  "/universe",
  "/approvals",
  "/audit",
  "/settings",
];

export const FloatingCameraDock: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<CameraReview>();
  const openGate = useCallback(() => {
    if (pathname === "/dashboard") return;
    setReview(currentCameraReview());
    setOpen(true);
  }, [pathname]);
  useEffect(() => {
    window.addEventListener(openCameraGate, openGate);
    return () => window.removeEventListener(openCameraGate, openGate);
  }, [openGate]);
  useEffect(() => {
    if (!open || !review) return;
    const close = () => setOpen(false);
    if (review.signal.aborted) close();
    else review.signal.addEventListener("abort", close, {once:true});
    return () => review.signal.removeEventListener("abort", close);
  }, [open, review]);
  useEffect(() => {
    if (pathname === "/dashboard" || pathname === "/playground") setOpen(false);
  }, [pathname]);
  const [activeWf, setActiveWf] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [airCursorEnabled, setAirCursorEnabled] = useState(true);
  const [osAirMouseEnabled, setOsAirMouseEnabled] = useState(false);
  const osDraggingRef = useRef<boolean>(false);
  const lastOsSyncRef = useRef<number>(0);
  const [airCursor, setAirCursor] = useState<AirCursorState>({
    active: false,
    x: 0.5,
    y: 0.5,
    pinching: false,
    clicked: false,
    dragging: false,
    dragEnded: false,
    dragCanceled: false,
    scrollDeltaY: 0,
    swipe: null,
    gesture: "NONE",
  });
  const [hoverLabel, setHoverLabel] = useState<string>("");
  const [clickPulse, setClickPulse] = useState<boolean>(false);
  const [dragItem, setDragItem] = useState<SpatialDragItem | null>(null);
  const [hoveredDropZone, setHoveredDropZone] = useState<string | null>(null);
  const dragItemRef = useRef<SpatialDragItem | null>(null);
  const prevUniverseCursorRef = useRef<{ x: number; y: number } | null>(null);
  const lastBackendGestureRef = useRef<number>(0);
  const { events } = useHuntrSocket(activeWf?.workflow_id);

  // Do not duplicate webcam on landing hero or /approvals (full tracker is already mounted there)
  const hiddenRoute = ["/magic-lens","/ghost-hand","/memory-garden","/air-canvas"].includes(pathname) || pathname === "/playground" || pathname === "/dashboard" || pathname === "/" || pathname === "/approvals" || pathname === "/login" || pathname === "/signup";

  const refreshActive = useCallback(async () => {
    if (hiddenRoute) return;
    try {
      const res = await apiFetch<{ active_workflow?: any }>("/api/v1/workflows/active");
      setActiveWf(res.active_workflow || null);
    } catch {
      // Backend might be offline
    }
  }, [hiddenRoute]);

  useEffect(() => {
    refreshActive();
    const timer = setInterval(refreshActive, 6000);
    return () => clearInterval(timer);
  }, [refreshActive]);

  useEffect(() => {
    if (events.length === 0 || hiddenRoute) return;
    const latest = events[0];
    const innerEvent =
      latest.event === "system.event_feed" ? latest.payload?.event_type : latest.event;
    if (
      innerEvent === "approval.requested" ||
      innerEvent === "agent.clarification_requested" ||
      innerEvent === "approval.granted" ||
      innerEvent === "approval.rejected" ||
      innerEvent === "shadow.promoted_all" ||
      innerEvent === "workflow.completed"
    ) {
      refreshActive();
    }
  }, [events, hiddenRoute, refreshActive]);

  const toggleOsAirMouse = async () => {
    const next = !osAirMouseEnabled;
    try {
      await apiFetch("/api/v1/gestures/os-cursor/toggle", {
        method: "POST",
        body: JSON.stringify({ enabled: next }),
      });
      setOsAirMouseEnabled(next);
      if (!next) osDraggingRef.current = false;
      toast[next ? "success" : "error"](
        next
          ? "OS Desktop Air-Mouse ON (Point=Move, Pinch=Drag/Click, Palm=Stop)"
          : "OS Desktop Air-Mouse OFF"
      );
    } catch (err: any) {
      toast.error(err?.message || "Could not toggle OS Air-Mouse");
    }
  };

  const handleAirCursorUpdate = useCallback((state: AirCursorState) => {
    setAirCursor(state);
    if (typeof document === "undefined") return;

    // Phase 5: Real Windows Desktop Air-Mouse & File Drag-Drop
    if (osAirMouseEnabled) {
      const nowMs = performance.now();
      if (state.dragCanceled || state.gesture === "OPEN_PALM") {
        osDraggingRef.current = false;
        apiFetch("/api/v1/gestures/os-cursor", {
          method: "POST",
          body: JSON.stringify({ x: state.x, y: state.y, action: "release_all" }),
        }).catch(() => {});
      } else if (state.scrollDeltaY !== 0 && nowMs - lastOsSyncRef.current >= 45) {
        lastOsSyncRef.current = nowMs;
        apiFetch("/api/v1/gestures/os-cursor", {
          method: "POST",
          body: JSON.stringify({
            x: state.x,
            y: state.y,
            action: "scroll",
            scroll_delta_y: state.scrollDeltaY,
          }),
        }).catch(() => {});
      } else if (state.clicked) {
        apiFetch("/api/v1/gestures/os-cursor", {
          method: "POST",
          body: JSON.stringify({ x: state.x, y: state.y, action: "click" }),
        }).catch(() => {});
      } else if (state.dragging && !osDraggingRef.current) {
        osDraggingRef.current = true;
        apiFetch("/api/v1/gestures/os-cursor", {
          method: "POST",
          body: JSON.stringify({ x: state.x, y: state.y, action: "drag_start" }),
        }).catch(() => {});
      } else if (state.dragEnded && osDraggingRef.current) {
        osDraggingRef.current = false;
        apiFetch("/api/v1/gestures/os-cursor", {
          method: "POST",
          body: JSON.stringify({ x: state.x, y: state.y, action: "drag_end" }),
        }).catch(() => {});
      } else if (state.active && nowMs - lastOsSyncRef.current >= 35) {
        lastOsSyncRef.current = nowMs;
        apiFetch("/api/v1/gestures/os-cursor", {
          method: "POST",
          body: JSON.stringify({ x: state.x, y: state.y, action: "move" }),
        }).catch(() => {});
      }
    }

    // Phase 3: Air-Swipe Page Navigation
    if (state.swipe) {
      const idx = SWIPE_ROUTES.indexOf(pathname);
      if (idx >= 0) {
        const nextIdx =
          state.swipe === "right"
            ? (idx + 1) % SWIPE_ROUTES.length
            : (idx - 1 + SWIPE_ROUTES.length) % SWIPE_ROUTES.length;
        const targetRoute = SWIPE_ROUTES[nextIdx];
        toast(`Swipe ${state.swipe === "right" ? "→" : "←"} ${targetRoute}`, { icon: "👋" });
        router.push(targetRoute);
      }
    }

    // Phase 3: Two-Finger Touchless Scroll (or Phase 4: 3D Universe Zoom on /universe)
    if (state.scrollDeltaY !== 0) {
      if (pathname === "/universe") {
        window.dispatchEvent(
          new CustomEvent("huntr:universe-zoom", { detail: { deltaY: state.scrollDeltaY } })
        );
        return;
      }
      const px = Math.round(state.x * window.innerWidth);
      const py = Math.round(state.y * window.innerHeight);
      let el = document.elementFromPoint(px, py) as HTMLElement | null;
      let scrolledContainer = false;
      while (el && el !== document.body) {
        const style = window.getComputedStyle(el);
        const canScroll =
          (style.overflowY === "auto" || style.overflowY === "scroll") &&
          el.scrollHeight > el.clientHeight + 4;
        if (canScroll) {
          el.scrollBy({ top: state.scrollDeltaY, behavior: "auto" });
          scrolledContainer = true;
          break;
        }
        el = el.parentElement;
      }
      if (!scrolledContainer) {
        window.scrollBy({ top: state.scrollDeltaY, behavior: "auto" });
      }
    }

    if (state.dragCanceled) {
      if (dragItemRef.current) {
        dragItemRef.current = null;
        setDragItem(null);
        setHoveredDropZone(null);
        toast("Spatial drag canceled", { icon: "✋" });
      }
      setHoverLabel("");
      return;
    }

    if (!state.active) {
      setHoverLabel("");
      setHoveredDropZone(null);
      return;
    }

    const px = Math.round(state.x * window.innerWidth);
    const py = Math.round(state.y * window.innerHeight);
    const rawEl = document.elementFromPoint(px, py) as HTMLElement | null;

    // Phase 4: 3D Agent Universe Spatial Orbit & Raycast on /universe
    if (pathname === "/universe" && rawEl?.tagName === "CANVAS") {
      if (state.dragging) {
        if (prevUniverseCursorRef.current) {
          const dx = state.x - prevUniverseCursorRef.current.x;
          const dy = state.y - prevUniverseCursorRef.current.y;
          if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
            window.dispatchEvent(
              new CustomEvent("huntr:universe-orbit", { detail: { dx, dy } })
            );
          }
        }
        prevUniverseCursorRef.current = { x: state.x, y: state.y };
        setHoverLabel("3D Orbit (Pinch-Drag)");
        return;
      }
      prevUniverseCursorRef.current = null;
      window.dispatchEvent(
        new CustomEvent("huntr:universe-raycast", {
          detail: { clientX: px, clientY: py, select: state.clicked },
        })
      );
      if (state.clicked && activeWf?.workflow_id) {
        const nowTs = Date.now();
        if (nowTs - lastBackendGestureRef.current > 1200) {
          lastBackendGestureRef.current = nowTs;
          apiFetch("/api/v1/gestures/event", {
            method: "POST",
            body: JSON.stringify({
              workflow_id: activeWf.workflow_id,
              gesture_type: "point_hover",
              hand_landmarks: { x: state.x, y: state.y },
            }),
          }).catch(() => {});
        }
      }
      setHoverLabel(state.clicked ? "Inspect 3D Node" : "3D Raycast");
      return;
    }
    prevUniverseCursorRef.current = null;

    // 1. Start spatial drag if pinching & holding over a draggable element
    if (state.dragging && !dragItemRef.current) {
      const draggableEl = rawEl?.closest('[data-spatial-draggable="true"]') as HTMLElement | null;
      if (draggableEl) {
        const grabbed: SpatialDragItem = {
          id: draggableEl.dataset.spatialId || "item",
          type: draggableEl.dataset.spatialType || "card",
          label: draggableEl.dataset.spatialLabel || "Item",
        };
        dragItemRef.current = grabbed;
        setDragItem(grabbed);
      }
    }

    // 2. Highlight dropzone while dragging
    const dropZoneEl = rawEl?.closest("[data-spatial-dropzone]") as HTMLElement | null;
    const zoneId = dropZoneEl?.dataset.spatialDropzone || null;
    if (dragItemRef.current) {
      setHoveredDropZone(zoneId);
    } else {
      setHoveredDropZone(null);
    }

    // 3. Handle drag end -> drop onto Smart Drop Zone or reorder onto sibling draggable
    if (state.dragEnded) {
      const currentDrag = dragItemRef.current;
      dragItemRef.current = null;
      setDragItem(null);
      setHoveredDropZone(null);

      if (currentDrag) {
        if (zoneId) {
          window.dispatchEvent(
            new CustomEvent("huntr:spatial-drop", {
              detail: { ...currentDrag, zoneId },
            })
          );
          if (zoneId === "analyze_ai") {
            apiFetch("/api/v1/workflows", {
              method: "POST",
              body: JSON.stringify({
                mode: "chief_of_staff",
                goal: `Analyze spatially dropped ${currentDrag.type}: ${currentDrag.label}`,
              }),
            })
              .then(() => toast.success(`AI Workflow started for "${currentDrag.label}"`))
              .catch(() => toast.error("Could not start AI workflow"));
          } else {
            toast.success(`Dropped "${currentDrag.label}" → ${zoneId.replace(/_/g, " ")}`);
          }
        } else {
          const targetDraggable = rawEl?.closest('[data-spatial-draggable="true"]') as HTMLElement | null;
          const targetId = targetDraggable?.dataset.spatialId;
          const targetType = targetDraggable?.dataset.spatialType;
          if (targetId && targetId !== currentDrag.id && targetType === currentDrag.type) {
            window.dispatchEvent(
              new CustomEvent("huntr:spatial-reorder", {
                detail: {
                  sourceId: currentDrag.id,
                  targetId,
                  itemType: currentDrag.type,
                },
              })
            );
            toast.success(`Moved "${currentDrag.label}"`);
          }
        }
      }
      return;
    }

    const clickable = rawEl?.closest(
      'button, a, input, select, textarea, [role="button"], [data-spatial-clickable]'
    ) as HTMLElement | null;
    const draggableHover = rawEl?.closest('[data-spatial-draggable="true"]') as HTMLElement | null;

    if (dragItemRef.current) {
      setHoverLabel(`Moving: ${dragItemRef.current.label.slice(0, 22)}`);
    } else if (clickable) {
      const label =
        clickable.getAttribute("aria-label") ||
        clickable.innerText?.trim() ||
        clickable.tagName.toLowerCase();
      setHoverLabel(label.slice(0, 28));
    } else if (draggableHover) {
      setHoverLabel(`Grab: ${(draggableHover.dataset.spatialLabel || "Item").slice(0, 22)}`);
    } else {
      setHoverLabel("");
    }

    if (state.clicked && clickable) {
      setClickPulse(true);
      setTimeout(() => setClickPulse(false), 260);
      clickable.focus?.();
      clickable.click();
    }
  }, [pathname, router, osAirMouseEnabled, activeWf?.workflow_id]);

  if (hiddenRoute) return null;

  const isAwaitingApproval = activeWf?.status === "awaiting_approval" && Boolean(activeWf?.pending_approval);
  const isAwaitingInput = activeWf?.status === "awaiting_input";
  const pa = activeWf?.pending_approval;

  const handleGesture = async (gestureType: "thumbs_up" | "open_palm") => {
    if (review) {
      if (!review.signal.aborted) review.decide(gestureType);
      setOpen(false);
      return;
    }
    if (!activeWf?.workflow_id) {
      toast.error("No active workflow awaiting gesture decision");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<any>("/api/v1/gestures/event", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: activeWf.workflow_id,
          gesture_type: gestureType === "thumbs_up" ? "thumbs_up" : "open_palm_stop",
          dwell_time_seconds: gestureType === "thumbs_up" ? 1.5 : 0.65,
        }),
      });
      if (gestureType === "thumbs_up") {
        const promotedCount = res?.details?.promoted_files?.length ?? 0;
        toast.success(
          promotedCount > 0
            ? `Thumbs-Up Confirmed! Promoted ${promotedCount} file(s) to folder.`
            : `Thumbs-Up Approved (${res.status})`
        );
      } else {
        toast.error("Open Palm Stop triggered — action halted.");
      }
      await refreshActive();
    } catch (err: any) {
      toast.error(err?.message || "Gesture decision failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFallbackDecision = async (decision: "approved" | "rejected") => {
    if (!activeWf?.workflow_id) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<any>(`/api/v1/approvals/${activeWf.workflow_id}/decide`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          reason: `Quick dock ${decision}`,
        }),
      });
      toast[decision === "approved" ? "success" : "error"](
        res.message || `Action ${decision}`
      );
      await refreshActive();
    } catch (err: any) {
      toast.error(err?.message || "Approval request failed");
    } finally {
      setSubmitting(false);
    }
  };

  const cursorPx =
    typeof window !== "undefined" ? Math.round(airCursor.x * window.innerWidth) : 0;
  const cursorPy =
    typeof window !== "undefined" ? Math.round(airCursor.y * window.innerHeight) : 0;

  return (
    <>
      {/* Smart Drop-to-Agent Zones (visible during spatial pinch-drag) */}
      {open && airCursorEnabled && dragItem && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[9998] flex flex-wrap items-center justify-center gap-3 px-4 py-3 rounded-[24px] bg-white/90 backdrop-blur-xl shadow-2xl border border-purple-200">
          {SMART_DROP_ZONES.map((zone) => {
            const Icon = zone.icon;
            const isOver = hoveredDropZone === zone.id;
            return (
              <div
                key={zone.id}
                data-spatial-dropzone={zone.id}
                className={`px-4 py-2.5 rounded-2xl border-2 border-dashed flex items-center gap-2 text-xs font-bold transition-all ${
                  zone.color
                } ${isOver ? zone.activeColor : ""}`}
              >
                <Icon className="w-4 h-4" />
                <span>{zone.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Global Air-Cursor & Ghost Drag Card Overlay */}
      {open && airCursorEnabled && airCursor.active && (
        <div
          className="fixed top-0 left-0 pointer-events-none z-[9999]"
          style={{
            transform: `translate3d(${cursorPx}px, ${cursorPy}px, 0) translate(-50%, -50%)`,
          }}
        >
          <div
            className={`relative flex items-center justify-center transition-transform duration-100 ${
              airCursor.pinching || clickPulse ? "scale-75" : "scale-100"
            }`}
          >
            <div
              className={`w-9 h-9 rounded-full border-2 shadow-lg transition-colors ${
                clickPulse
                  ? "border-emerald-400 bg-emerald-400/25 ring-4 ring-emerald-400/30"
                  : dragItem
                  ? "border-purple-600 bg-purple-500/30 ring-4 ring-purple-400/30"
                  : airCursor.pinching
                  ? "border-amber-400 bg-amber-400/20"
                  : "border-purple-500 bg-purple-500/15"
              }`}
            />
            <div
              className={`absolute w-2.5 h-2.5 rounded-full ${
                clickPulse
                  ? "bg-emerald-400"
                  : dragItem
                  ? "bg-purple-700"
                  : airCursor.pinching
                  ? "bg-amber-400"
                  : "bg-purple-600"
              }`}
            />
            {dragItem ? (
              <div className="absolute left-6 top-6 px-3 py-1.5 rounded-xl bg-purple-900/95 text-white font-mono text-[11px] whitespace-nowrap shadow-xl flex items-center gap-1.5 border border-purple-400/40">
                <GripVertical className="w-3.5 h-3.5 text-purple-300" />
                <span>{dragItem.label.slice(0, 26)}</span>
              </div>
            ) : hoverLabel ? (
              <div className="absolute left-6 top-6 px-2 py-0.5 rounded-md bg-[#1C1921]/90 text-white font-mono text-[10px] whitespace-nowrap shadow">
                {airCursor.pinching ? `Click: ${hoverLabel}` : hoverLabel}
              </div>
            ) : null}
          </div>
        </div>
      )}

      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2.5">
      {open && (
        <div className="w-80 sm:w-96 max-w-[calc(100vw-2.5rem)] max-h-[calc(100dvh-6rem)] overflow-y-auto glass-card rounded-[24px] p-4 shadow-2xl border border-[#C7B5E2]/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono font-bold text-[#583996]">
              Camera Gate
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                hidden={!!review}
                onClick={() => setAirCursorEnabled((v) => !v)}
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer border ${
                  airCursorEnabled
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
                title="Toggle Air-Cursor (Point = Move, Pinch = Click)"
              >
                <MousePointer2 className="w-3 h-3" />
                {airCursorEnabled ? "Air-Cursor ON" : "Air-Cursor OFF"}
              </button>
              <button
                type="button"
                hidden={!!review}
                onClick={toggleOsAirMouse}
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer border ${
                  osAirMouseEnabled
                    ? "bg-amber-500 text-white border-amber-500"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
                title="Control real Windows OS cursor & desktop file drag-drop"
              >
                <Monitor className="w-3 h-3" />
                {osAirMouseEnabled ? "OS Desktop ON" : "OS Desktop"}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-full hover:bg-white text-[#585066] cursor-pointer"
                aria-label="Close camera dock"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {review ? (
            <div className="rounded-2xl bg-white/90 border border-purple-200 p-3 text-xs">
              <strong>GitHub approval</strong><p>{review.label}</p>
              <p>{review.instructions ?? "Hold a thumbs up for 1.5 seconds to publish. An open palm dismisses the patch."}</p>
            </div>
          ) : activeWf ? (
            <div className="rounded-2xl bg-white/90 border border-[#C7B5E2]/50 p-3 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <span className="text-[#585066]">WF {activeWf.workflow_id.slice(0, 8)}</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-bold uppercase ${
                    isAwaitingApproval
                      ? "bg-amber-100 text-amber-800"
                      : isAwaitingInput
                      ? "bg-purple-100 text-purple-900"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {activeWf.status}
                </span>
              </div>
              <div className="font-semibold text-[#1C1921] truncate">
                {pa?.description || activeWf.goal}
              </div>
              {pa?.target && (
                <div className="font-mono text-[11px] text-[#583996] truncate">
                  Target: {pa.target} · {pa.risk_level} ({pa.risk_score}/100)
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-white/80 p-2.5 text-[11px] font-mono text-[#585066]">
              No active workflow paused yet. Run a task on Desktop or /workflows.
            </div>
          )}

          <MediaPipeHandTracker
            compact
            airCursorEnabled={!review && airCursorEnabled}
            onAirCursorUpdate={review ? undefined : handleAirCursorUpdate}
            onGestureConfirmed={handleGesture}
          />
          {!review && <div className="text-[10px] font-mono text-[#585066] bg-white/70 rounded-xl px-2.5 py-1.5 flex flex-wrap gap-x-2 gap-y-0.5">
            <span><strong>Point:</strong> Move</span>
            <span>·</span>
            <span><strong>Tap-Pinch:</strong> Click</span>
            <span>·</span>
            <span><strong>Pinch-Hold:</strong> Drag</span>
            <span>·</span>
            <span><strong>2-Finger:</strong> Scroll</span>
            <span>·</span>
            <span><strong>Swipe:</strong> Page</span>
            <span>·</span>
            <span><strong>Palm:</strong> Freeze</span>
          </div>}

          {!review && isAwaitingApproval && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFallbackDecision("approved")}
                className="bg-[#1C1921] text-white py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Approve &amp; Write
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleFallbackDecision("rejected")}
                className="bg-rose-600 text-white py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <OctagonAlert className="w-3.5 h-3.5" />
                Reject
              </button>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => open ? setOpen(false) : openGate()}
        className={`px-4 py-2.5 rounded-full shadow-lg font-mono text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
          isAwaitingApproval
            ? "bg-[#1C1921] text-white ring-2 ring-amber-400"
            : isAwaitingInput
            ? "bg-[#583996] text-white"
            : "glass-card text-[#1C1921]"
        }`}
      >
        {isAwaitingApproval ? (
          <ShieldAlert className="w-4 h-4 text-amber-400" />
        ) : (
          <Camera className="w-4 h-4 text-[#583996]" />
        )}
        <span>
          {isAwaitingApproval
            ? "Camera Gate: Approval Waiting"
            : isAwaitingInput
            ? "Camera Dock: Input Needed"
            : "Camera Gate"}
        </span>
      </button>
    </div>
    </>
  );
};
