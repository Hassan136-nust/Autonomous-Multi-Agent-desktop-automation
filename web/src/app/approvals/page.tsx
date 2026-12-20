"use client";

import React, { useCallback, useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { MediaPipeHandTracker } from "@/components/gestures/MediaPipeHandTracker";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Edit3,
  HelpCircle,
  Loader2,
  OctagonAlert,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

interface PendingApproval {
  workflow_id: string;
  goal: string;
  mode: string;
  pending_action: {
    step?: number;
    description?: string;
    assigned_agent?: string;
    operation?: string;
    target?: string;
    risk_level?: string;
    risk_score?: number;
    rule_score?: number;
    ml_score?: number;
    risk_factors?: Record<string, number>;
    what_if_preview?: {
      what_will_change?: string;
      affected_files_and_services?: string[];
      what_could_go_wrong?: string;
      is_reversible?: string;
      failure_recovery_plan?: string;
    };
    agent_qa?: Array<{ question: string; answer: string }>;
  };
}

export default function ApprovalsPage() {
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [trustRecords, setTrustRecords] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Modify & Request Info states
  const [showModify, setShowModify] = useState(false);
  const [modTarget, setModTarget] = useState("");
  const [modOp, setModOp] = useState("read");
  const [question, setQuestion] = useState("");
  const [approveSimilar, setApproveSimilar] = useState(false);

  const [history, setHistory] = useState<
    Array<{ time: string; workflowId: string; action: string; status: string }>
  >([]);

  const fetchPending = useCallback(async () => {
    try {
      const [res, trustRes] = await Promise.all([
        apiFetch<{ pending_count: number; approvals: PendingApproval[] }>("/api/v1/approvals/pending"),
        apiFetch<{ trust_records: any[] }>("/api/v1/governance/trust-scores"),
      ]);
      const list = res.approvals || [];
      setApprovals(list);
      setTrustRecords(trustRes.trust_records || []);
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
    const requested = new URLSearchParams(window.location.search).get("review");
    if (requested) setSelectedId(requested);
    fetchPending();
    const timer = setInterval(fetchPending, 4000);
    return () => clearInterval(timer);
  }, [fetchPending]);

  const activeApproval = approvals.find((a) => a.workflow_id === selectedId) || approvals[0] || null;

  useEffect(() => {
    if (activeApproval?.pending_action) {
      setModTarget(activeApproval.pending_action.target || "");
      setModOp(activeApproval.pending_action.operation || "write");
    }
  }, [activeApproval?.workflow_id]);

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
      for (let i = 0; i < 4; i++) {
        const step = await apiFetch<any>(`/api/v1/workflows/${wf.workflow_id}/step`, {
          method: "POST",
        });
        if (step.status === "awaiting_approval") {
          toast.success("Risk Gate paused — ready for review or webcam gesture");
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

  const sendDecision = async (
    decision: "approved" | "rejected" | "modified" | "request_info",
    extra?: Record<string, any>
  ) => {
    if (!activeApproval) {
      toast.error("No pending approval active");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<any>(`/api/v1/approvals/${activeApproval.workflow_id}/decide`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          approve_similar: approveSimilar,
          ...extra,
        }),
      });
      setHistory((prev) => [
        {
          time: new Date().toLocaleTimeString(),
          workflowId: activeApproval.workflow_id.slice(0, 8),
          action: decision.toUpperCase(),
          status: res.status || "processed",
        },
        ...prev.slice(0, 9),
      ]);
      if (decision === "modified") {
        toast.success(res.message || "Parameters modified & re-scored");
        setShowModify(false);
      } else if (decision === "request_info") {
        toast.success("Agent answered RISK_QUERY");
        setQuestion("");
      } else if (decision === "approved") {
        toast.success("Action approved!");
      } else {
        toast.error("Action rejected & Earned Autonomy updated");
      }
      await fetchPending();
    } catch (err: any) {
      toast.error(err?.message || "Decision failed");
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
          action: gestureType === "thumbs_up" ? "THUMBS_UP (Approve)" : "OPEN_PALM (Hard Stop)",
          status: res.status || "processed",
        },
        ...prev.slice(0, 9),
      ]);
      toast[gestureType === "thumbs_up" ? "success" : "error"](
        gestureType === "thumbs_up" ? "THUMBS UP: Action Approved!" : "OPEN PALM: Emergency Stop Triggered!"
      );
      await fetchPending();
    } catch (err: any) {
      toast.error(err?.message || "Gesture API failed");
    } finally {
      setSubmitting(false);
    }
  };

  const pa = activeApproval?.pending_action;
  const factors = pa?.risk_factors;
  const whatIf = pa?.what_if_preview;

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              HITL GOVERNANCE · WHAT-IF PREVIEW · EARNED AUTONOMY · MEDIAPIPE
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Approval Center &amp; Touchless Risk Gate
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

        {/* Earned Autonomy Agent Trust Strip */}
        {trustRecords.length > 0 && (
          <div className="glass-card rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] font-mono font-bold text-[#585066] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              EARNED AUTONOMY TRUST SCORES
            </div>
            <div className="flex flex-wrap gap-2">
              {trustRecords.map((tr: any, i: number) => (
                <div
                  key={i}
                  className="px-3 py-1.5 rounded-full bg-white/85 border border-[#C7B5E2]/50 font-mono text-[11px] flex items-center gap-2"
                >
                  <span className="font-bold text-[#1C1921]">{tr.agent_role}</span>
                  <span className="text-[#585066]">({tr.action_class})</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                    {Math.round((tr.trust_score || 0) * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Real 21-Landmark MediaPipe Hand Tracker */}
          <MediaPipeHandTracker onGestureConfirmed={sendGestureToBackend} />

          {/* Right: Active Risk Gate Queue + 5-Question What-If + 4 Controls */}
          <div className="glass-card rounded-[28px] p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-xs font-mono font-bold text-[#585066]">
                  PENDING APPROVAL QUEUE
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
                    Click <strong>Stage Live Risk Gate</strong> above to pause a risky operation and test Approve / Modify / Request Info / Gestures.
                  </p>
                </div>
              ) : (
                <>
                  {/* Header Score Card (Rule vs ML Blend) */}
                  <div className="bg-white/85 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2 border border-[#C7B5E2]/40">
                    <div>
                      <div className="text-[10px] font-mono text-[#585066]">
                        {activeApproval.workflow_id.slice(0, 8)} · {activeApproval.mode.toUpperCase()}
                      </div>
                      <div className="text-sm font-bold text-[#1C1921] mt-0.5">
                        {pa?.description || activeApproval.goal}
                      </div>
                      <div className="text-[11px] font-mono text-purple-700 mt-0.5">
                        {pa?.operation} → {pa?.target}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 font-mono text-[11px] font-bold">
                        {pa?.risk_level || "HIGH"} ({pa?.risk_score ?? "--"}/100)
                      </span>
                      {pa?.ml_score !== undefined && (
                        <div className="text-[10px] font-mono text-[#585066] mt-1">
                          Rule: {pa.rule_score} · ML Blend: {pa.ml_score}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 5-Question What-If Impact Preview */}
                  {whatIf && (
                    <div className="rounded-2xl bg-[#F5F2FA] border border-[#C7B5E2]/45 p-4 space-y-1.5 text-xs">
                      <div className="text-[10px] font-mono font-bold text-[#583996]">
                        5-QUESTION WHAT-IF IMPACT PREVIEW
                      </div>
                      <div><strong>1. What changes:</strong> {whatIf.what_will_change}</div>
                      <div><strong>2. Affected scope:</strong> {(whatIf.affected_files_and_services || []).join(", ")}</div>
                      <div><strong>3. Failure risk:</strong> {whatIf.what_could_go_wrong}</div>
                      <div><strong>4. Reversible:</strong> {whatIf.is_reversible}</div>
                      <div><strong>5. Recovery:</strong> {whatIf.failure_recovery_plan}</div>
                    </div>
                  )}

                  {/* Factor breakdown */}
                  {factors && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-[10px]">
                      {Object.entries(factors).map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-white/80 p-2 text-center border border-[#C7B5E2]/30">
                          <div className="text-[#585066] uppercase">{k.slice(0, 6)}</div>
                          <div className="font-bold text-[#1C1921]">{Number(v).toFixed(2)}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Modify Parameters Inline Form */}
                  {showModify && (
                    <div className="rounded-2xl bg-white p-3.5 border border-purple-300 space-y-2 text-xs">
                      <div className="font-mono text-[10px] font-bold text-purple-900">
                        MODIFY ACTION &amp; RE-SCORE RISK
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={modOp}
                          onChange={(e) => setModOp(e.target.value)}
                          className="rounded-xl border border-[#C7B5E2] px-2.5 py-1.5 text-xs"
                        >
                          <option value="read">read (Low)</option>
                          <option value="write">write (Medium)</option>
                          <option value="delete">delete (High/Crit)</option>
                        </select>
                        <input
                          value={modTarget}
                          onChange={(e) => setModTarget(e.target.value)}
                          placeholder="Target file or resource..."
                          className="flex-1 rounded-xl border border-[#C7B5E2] px-3 py-1.5 text-xs font-mono"
                        />
                        <button
                          onClick={() =>
                            sendDecision("modified", {
                              modified_target: modTarget,
                              modified_operation: modOp,
                            })
                          }
                          className="bg-purple-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          Re-score
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Request Info (RISK_QUERY) Box & Answers */}
                  <div className="flex gap-2">
                    <input
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="Request Info: ask agent about impact or rollback..."
                      className="flex-1 rounded-full bg-white/90 border border-[#C7B5E2]/60 px-3.5 py-1.5 text-xs focus:outline-none"
                    />
                    <button
                      onClick={() => sendDecision("request_info", { question })}
                      disabled={submitting}
                      className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#1C1921] flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-purple-700" />
                      Ask
                    </button>
                  </div>

                  {Array.isArray(pa?.agent_qa) && pa.agent_qa.length > 0 && (
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {pa.agent_qa.map((qa, idx) => (
                        <div key={idx} className="rounded-xl bg-purple-50 border border-purple-200 p-2.5 text-[11px]">
                          <strong>Q:</strong> {qa.question}
                          <div className="text-purple-950 mt-0.5">{qa.answer}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Approval Fatigue Protection Option */}
                  <label className="flex items-center gap-2 text-[11px] text-[#585066] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={approveSimilar}
                      onChange={(e) => setApproveSimilar(e.target.checked)}
                      className="accent-purple-700"
                    />
                    <span>Approve similar narrow-scope actions in this workflow (fatigue protection)</span>
                  </label>
                </>
              )}

              {history.length > 0 && (
                <div className="pt-1 space-y-1 max-h-24 overflow-y-auto font-mono text-[10px]">
                  {history.map((h, i) => (
                    <div key={i} className="flex justify-between px-3 py-1 rounded-xl bg-white/75">
                      <span>[{h.time}] {h.workflowId} · {h.action}</span>
                      <span className="text-purple-700 font-bold">{h.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Control Buttons */}
            <div className="grid grid-cols-3 gap-2.5 pt-2">
              <button
                onClick={() => sendDecision("approved")}
                disabled={!activeApproval || submitting}
                className="bg-[#1C1921] text-white py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#312B3B] disabled:opacity-45 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Approve
              </button>
              <button
                onClick={() => setShowModify((v) => !v)}
                disabled={!activeApproval || submitting}
                className="glass-pill text-[#1C1921] py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white disabled:opacity-45 cursor-pointer"
              >
                <Edit3 className="w-4 h-4 text-purple-700" />
                Modify
              </button>
              <button
                onClick={() => sendDecision("rejected", { reason: "Rejected by human operator" })}
                disabled={!activeApproval || submitting}
                className="bg-rose-600 text-white py-2.5 px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-rose-700 disabled:opacity-45 cursor-pointer"
              >
                <OctagonAlert className="w-4 h-4" />
                Reject
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
