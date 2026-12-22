"use client";

import React, { useCallback, useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { MediaPipeHandTracker } from "@/components/gestures/MediaPipeHandTracker";
import { apiFetch } from "@/lib/api";
import styles from "./approvals.module.css";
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

  const [offline, setOffline] = useState(false);
  const sequence = React.useRef(0);
  const fetchPending = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const [res, trustRes] = await Promise.all([
        apiFetch<{ pending_count: number; approvals: PendingApproval[] }>("/api/v1/approvals/pending"),
        apiFetch<{ trust_records: any[] }>("/api/v1/governance/trust-scores").catch(() => ({ trust_records: [] })),
      ]);
      if (request !== sequence.current) return;
      setOffline(false);
      const list = res.approvals || [];
      setApprovals(list);
      setTrustRecords(trustRes.trust_records || []);
      setSelectedId((prev) =>
        list.some((a) => a.workflow_id === prev) ? prev : list[0]?.workflow_id || ""
      );
    } catch {
      if (request === sequence.current) setOffline(true);
    } finally {
      if (request === sequence.current) setLoading(false);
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
    setApproveSimilar(false);
    setQuestion("");
    setShowModify(false);
    if (activeApproval?.pending_action) {
      setModTarget(activeApproval.pending_action.target || "");
      setModOp(activeApproval.pending_action.operation || "write");
    }
  }, [activeApproval?.workflow_id, activeApproval?.pending_action.step, activeApproval?.pending_action.operation, activeApproval?.pending_action.target]);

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
    if (offline || submitting) return;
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
          approve_similar: decision === "approved" && approveSimilar,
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
        toast.success("The agent replied");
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
    if (offline || submitting) return;
    if (!activeApproval) {
      toast.error("There is no request waiting for approval.");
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

      <main className={styles.page}>
        <header className={styles.hero}>
          <div>
            <span className={styles.badge}><ShieldCheck size={17}/> Security crew</span>
            <h1>Approvals</h1>
            <p>See what your agents want to change before you give the go-ahead.</p>
            <div className={styles.actions}>
              <button onClick={fetchPending}><RefreshCw size={16}/> Refresh queue</button>
              <button onClick={triggerTestRiskGate} disabled={submitting || offline}>
                {submitting ? <Loader2 className="animate-spin" size={16}/> : <ShieldAlert size={16}/>}
                Start a test workflow
              </button>
            </div>
          </div>
          <div className={styles.guard} aria-hidden="true"><i/><i/><span/></div>
        </header>
        <div className={styles.layout}>
          <aside className={styles.panel}>
            <h2>Gesture controls</h2>
            <p>Review the selected request before turning on your camera.</p>
            <MediaPipeHandTracker compact onGestureConfirmed={sendGestureToBackend} />
            <div className={styles.hands}>
              <span>👍 Thumbs up <b>Approve</b></span>
              <span>✋ Open palm <b>Emergency stop</b></span>
            </div>
          </aside>
          <section className={styles.panel}>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2>Review queue { !loading && !offline && <small>{approvals.length}</small>}</h2>
                {!offline && approvals.length > 1 && (
                  <select
                    aria-label="Request to review"
                    disabled={submitting}
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="rounded-full bg-white border border-[#C7B5E2]/60 px-3 py-1 text-xs font-mono text-[#1C1921]"
                  >
                    {approvals.map((a) => (
                      <option key={a.workflow_id} value={a.workflow_id}>
                        {a.pending_action.description || a.goal} · {a.workflow_id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#585066]">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading pending approvals...
                </div>
              ) : offline ? (
                <div className={styles.empty} role="alert">
                  <ShieldAlert size={36}/>
                  <h3>We couldn’t refresh your queue</h3>
                  <p>Check your connection or sign in again, then refresh.</p>
                </div>
              ) : !activeApproval ? (
                <div className={styles.empty}>
                  <span aria-hidden="true"/>
                  <h3>You’re all caught up</h3>
                  <p>When an agent needs permission, its request will appear here. Start a test workflow to try reviewing a real action.</p>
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
                        {pa?.risk_level || "Unrated"} ({pa?.risk_score ?? "--"}/100)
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
                    <dl className={styles.preview}>
                      {[
                        ["What changes", whatIf.what_will_change],
                        ["Affected files and services", whatIf.affected_files_and_services?.join(", ")],
                        ["What could go wrong", whatIf.what_could_go_wrong],
                        ["Can I undo it?", whatIf.is_reversible],
                        ["Recovery plan", whatIf.failure_recovery_plan],
                      ].map(([label, value]) => (
                        <div key={label}><dt>{label}</dt><dd>{value || "No details provided"}</dd></div>
                      ))}
                    </dl>
                  )}

                  {/* Factor breakdown */}
                  {factors && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-[10px]">
                      {Object.entries(factors).map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-white/80 p-2 text-center border border-[#C7B5E2]/30">
                          <div className="text-[#585066] uppercase">{k.replaceAll("_", " ")}</div>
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
                      placeholder="Ask about impact or recovery…"
                      className="flex-1 rounded-full bg-white/90 border border-[#C7B5E2]/60 px-3.5 py-1.5 text-xs focus:outline-none"
                    />
                    <button
                      onClick={() => sendDecision("request_info", { question })}
                      disabled={submitting || !question.trim()}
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
                    <span>Also approve similar actions in this workflow</span>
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
            {activeApproval && !offline && <div className={styles.decisions}>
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
            </div>}
          </section>
        </div>
        {/* Earned Autonomy Agent Trust Strip */}
        {!offline && trustRecords.length > 0 && (
          <div className="glass-card rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] font-mono font-bold text-[#585066] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Agent trust by action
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

      </main>
    </div>
  );
}
