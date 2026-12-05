"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MediaPipeHandTracker } from "@/components/gestures/MediaPipeHandTracker";
import { apiFetch } from "@/lib/api";
import { useOrrerySocket } from "@/lib/socket";
import toast from "react-hot-toast";
import { Camera, CheckCircle2, ChevronDown, OctagonAlert, ShieldAlert } from "lucide-react";

export const FloatingCameraDock: React.FC = () => {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [activeWf, setActiveWf] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { events } = useOrrerySocket(activeWf?.workflow_id);

  // Do not duplicate webcam on landing hero or /approvals (full tracker is already mounted there)
  const hiddenRoute = pathname === "/" || pathname === "/approvals" || pathname === "/login" || pathname === "/signup";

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

  if (hiddenRoute) return null;

  const isAwaitingApproval = activeWf?.status === "awaiting_approval" && Boolean(activeWf?.pending_approval);
  const isAwaitingInput = activeWf?.status === "awaiting_input";
  const pa = activeWf?.pending_approval;

  const handleGesture = async (gestureType: "thumbs_up" | "open_palm") => {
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

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2.5">
      {open && (
        <div className="w-80 sm:w-96 glass-card rounded-[24px] p-4 shadow-2xl border border-[#C7B5E2]/80 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold text-[#583996]">
              FLOATING CAMERA &amp; LIVE SYNC GATE
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-full hover:bg-white text-[#585066] cursor-pointer"
              aria-label="Minimize Camera Dock"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {activeWf ? (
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

          <MediaPipeHandTracker compact onGestureConfirmed={handleGesture} />

          {isAwaitingApproval && (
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
        onClick={() => setOpen((v) => !v)}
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
  );
};
