"use client";

import React, { useCallback, useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { MediaPipeHandTracker } from "@/components/gestures/MediaPipeHandTracker";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Loader2,
  OctagonAlert,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

interface PendingApproval {
  workflow_id: string;
  goal: string;
  mode: string;
  pending_action: {
    step_number?: number;
    description?: string;
    assigned_agent?: string;
    risk_level?: string;
    risk_score?: number;
    factors?: Record<string, number>;
  };
}

export default function ApprovalsPage() {
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<
    Array<{ time: string; workflowId: string; action: string; status: string }>
  >([]);

  const fetchPending = useCallback(async () => {
    try {
      const res = await apiFetch<{ pending_count: number; approvals: PendingApproval[] }>(
        "/api/v1/approvals/pending"
      );
      const list = res.approvals || [];
      setApprovals(list);
      setSelectedId((prev) =>
        list.some((a) => a.workflow_id === prev) ? prev : list[0]?.workflow_id || ""
      );
    } catch {
      // Backend may be offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPending();
    const timer = setInterval(fetchPending, 4000);
    return () => clearInterval(timer);
  }, [fetchPending]);

  const activeApproval = approvals.find((a) => a.workflow_id === selectedId) || approvals[0] || null;

  const triggerTestRiskGate = async () => {
    setSubmitting(true);
    try {
      const wf = await apiFetch<any>("/api/v1/workflows", {
        method: "POST",
        body: JSON.stringify({
          mode: "it_admin",
          goal: "Clean up temporary system logs and stage configuration update",
        }),
      });
      // Step until Risk Gate pauses or completes (max 4 steps)
      for (let i = 0; i < 4; i++) {
        const step = await apiFetch<any>(`/api/v1/workflows/${wf.workflow_id}/step`, {
          method: "POST",
        });
        if (step.status === "awaiting_approval") {
          toast.success("Risk Gate paused — ready for webcam gesture or manual review");
          break;
        }
      }
      await fetchPending();
    } catch (err: any) {
      toast.error(err?.message || "Failed to stage Risk Gate workflow");
    } finally {
      setSubmitting(false);
    }
  };

  const sendGestureToBackend = async (gestureType: "thumbs_up" | "open_palm") => {
    if (!activeApproval) {
      toast.error("No pending approval active — click 'Stage Live Risk Gate' first");
      return;
    }
    setSubmitting(true);
    const backendGesture = gestureType === "thumbs_up" ? "thumbs_up" : "open_palm_stop";
    try {
      const res = await apiFetch<any>("/api/v1/gestures/event", {
        method: "POST",
        body: JSON.stringify({
          workflow_id: activeApproval.workflow_id,
          gesture_type: backendGesture,
          dwell_time_seconds: gestureType === "thumbs_up" ? 1.5 : 0.65,
        }),
      });
      setHistory((prev) => [
        {
          time: new Date().toLocaleTimeString(),
          workflowId: activeApproval.workflow_id.slice(0, 8),
          action: gestureType === "thumbs_up" ? "THUMBS_UP (Approve)" : "OPEN_PALM (Emergency Stop)",
          status: res.status || "processed",
        },
        ...prev.slice(0, 9),
      ]);
      if (gestureType === "thumbs_up") {
        toast.success("THUMBS UP (1.5s dwell): Action Approved!");
      } else {
        toast.error("OPEN PALM: Emergency Stop Triggered!");
      }
      await fetchPending();
    } catch (err: any) {
      toast.error(err?.message || "Gesture API request failed");
    } finally {
      setSubmitting(false);
    }
  };

  const riskScore = activeApproval?.pending_action?.risk_score ?? null;
  const factors = activeApproval?.pending_action?.factors;

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              TOUCHLESS HCI GOVERNANCE · 21-LANDMARK EDGE VISION
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Human Oversight &amp; Gesture Approval Gate
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchPending}
              className="glass-pill px-4 py-2 rounded-full text-xs font-semibold text-[#585066] hover:text-[#1C1921] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Queue ({approvals.length})
            </button>
            <button
              onClick={triggerTestRiskGate}
              disabled={submitting}
              className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-[#312B3B] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
              Stage Live Risk Gate
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Real 21-Landmark MediaPipe Hand Tracker */}
          <MediaPipeHandTracker onGestureConfirmed={sendGestureToBackend} />

          {/* Live Pending Approval Queue + Controls */}
          <div className="glass-card rounded-[28px] p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-mono font-bold text-[#585066]">
                  ACTIVE PENDING RISK GATE
                </div>
                {approvals.length > 1 && (
                  <select
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="rounded-full bg-white border border-[#C7B5E2]/60 px-3 py-1 text-xs font-mono text-[#1C1921]"
                  >
                    {approvals.map((a) => (
                      <option key={a.workflow_id} value={a.workflow_id}>
                        {a.workflow_id.slice(0, 8)} · {a.mode}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#585066]">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading pending approvals...
                </div>
              ) : !activeApproval ? (
                <div className="rounded-2xl bg-white/80 border border-dashed border-[#C7B5E2] p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#1C1921]">
                    No workflows currently paused at Risk Gate
                  </p>
                  <p className="text-xs text-[#585066]">
                    Run <strong>Step-by-Step Risk Gate</strong> on <code>/workflows</code> or click{" "}
                    <strong>Stage Live Risk Gate</strong> above to test Thumbs-Up / Open-Palm controls.
                  </p>
                </div>
              ) : (
                <>
                  <div className="bg-white/85 rounded-2xl p-4 flex items-center justify-between border border-[#C7B5E2]/40">
                    <div>
                      <div className="text-[10px] font-mono text-[#585066]">
                        WORKFLOW {activeApproval.workflow_id.slice(0, 8)} · {activeApproval.mode.toUpperCase()}
                      </div>
                      <div className="text-sm font-bold text-[#1C1921] mt-1">
                        {activeApproval.goal}
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-mono text-[11px] font-bold shrink-0">
                      {riskScore !== null ? `RISK ${riskScore}/100` : "HITL PAUSE"}
                    </span>
                  </div>

                  <div className="rounded-2xl bg-[#F5F2FA] border border-[#C7B5E2]/40 p-4 space-y-1.5">
                    <div className="text-[10px] font-mono font-bold text-[#583996]">
                      PAUSED STEP · {activeApproval.pending_action?.assigned_agent || "Risk & Shield"}
                    </div>
                    <p className="text-xs text-[#352F40] leading-relaxed">
                      {activeApproval.pending_action?.description ||
                        "High-impact action requires operator sign-off."}
                    </p>
                  </div>

                  {factors && (
                    <div className="space-y-1.5 font-mono text-xs">
                      {Object.entries(factors).map(([k, v]) => (
                        <div key={k} className="flex justify-between py-1 border-b border-[#C7B5E2]/30">
                          <span className="capitalize">{k.replace(/_/g, " ")}</span>
                          <span>{Number(v).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {history.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="text-[10px] font-mono font-bold text-[#585066]">
                    SESSION DECISION LOG
                  </div>
                  <div className="space-y-1 max-h-28 overflow-y-auto font-mono text-[11px]">
                    {history.map((h, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/75 border border-[#C7B5E2]/30"
                      >
                        <span>
                          [{h.time}] {h.workflowId} · {h.action}
                        </span>
                        <span className="text-purple-700 font-bold">{h.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => sendGestureToBackend("thumbs_up")}
                disabled={!activeApproval || submitting}
                className="bg-[#1C1921] text-white py-3 px-4 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#312B3B] disabled:opacity-45 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Manual Approve
              </button>
              <button
                onClick={() => sendGestureToBackend("open_palm")}
                disabled={!activeApproval || submitting}
                className="bg-rose-600 text-white py-3 px-4 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-700 disabled:opacity-45 cursor-pointer"
              >
                <OctagonAlert className="w-4 h-4" />
                Manual Emergency Stop
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
