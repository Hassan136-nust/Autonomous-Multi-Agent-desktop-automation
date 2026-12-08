"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { apiFetch } from "@/lib/api";
import { useHuntrSocket } from "@/lib/socket";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  ChevronUp,
  ExternalLink,
  Loader2,
  Mail,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";

type NotchBotState = "idle" | "working" | "approval" | "question" | "finished" | "error";

interface NotchApprovalItem {
  kind: "workflow" | "email_draft";
  id: string;
  runId?: string;
  title: string;
  target: string;
  riskLevel: string;
  riskScore?: number;
  href: string;
}

export const DynamicApprovalNotch: React.FC = () => {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  const [userCollapsed, setUserCollapsed] = useState(false);
  const [botState, setBotState] = useState<NotchBotState>("idle");
  const [activeWf, setActiveWf] = useState<any | null>(null);
  const [pendingApproval, setPendingApproval] = useState<NotchApprovalItem | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [eyeOffset, setEyeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);
  const lastAlertKeyRef = useRef<string>("");

  const { events } = useHuntrSocket(activeWf?.workflow_id);

  // Hide on auth pages
  const hiddenRoute = pathname === "/login" || pathname === "/signup";

  // Cursor-following eyes (Coucou Mochi style)
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 4.5;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 3.0;
      setEyeOffset({ x: nx, y: ny });
    };
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  // Natural blink loop
  useEffect(() => {
    const timer = setInterval(() => {
      setBlinking(true);
      setTimeout(() => setBlinking(false), 140);
    }, 3800);
    return () => clearInterval(timer);
  }, []);

  const syncNotchState = useCallback(async () => {
    if (hiddenRoute) return;
    try {
      const [wfRes, appRes, mailRes] = await Promise.allSettled([
        apiFetch<{ active_workflow?: any }>("/api/v1/workflows/active"),
        apiFetch<{ pending_count: number; approvals: any[] }>("/api/v1/approvals/pending"),
        apiFetch<{ latest_run?: any }>("/api/v1/email-triage/status"),
      ]);

      const aw = wfRes.status === "fulfilled" ? wfRes.value.active_workflow || null : null;
      setActiveWf(aw);

      const wfApprovals =
        appRes.status === "fulfilled" && Array.isArray(appRes.value.approvals)
          ? appRes.value.approvals
          : [];

      const mailRun = mailRes.status === "fulfilled" ? mailRes.value.latest_run : null;
      const pendingDrafts = Array.isArray(mailRun?.drafts)
        ? mailRun.drafts.filter((d: any) => d.status === "awaiting_approval")
        : [];

      const totalCount = wfApprovals.length + pendingDrafts.length;
      setPendingCount(totalCount);

      if (wfApprovals.length > 0) {
        const first = wfApprovals[0];
        const pa = first.pending_action || {};
        const item: NotchApprovalItem = {
          kind: "workflow",
          id: first.workflow_id,
          title: pa.description || first.goal || "Action awaiting approval",
          target: pa.target || "workspace",
          riskLevel: pa.risk_level || "HIGH",
          riskScore: pa.risk_score,
          href: "/approvals",
        };
        setPendingApproval(item);
        setBotState("approval");
        const alertKey = `wf:${item.id}:${item.title}`;
        if (lastAlertKeyRef.current !== alertKey) {
          lastAlertKeyRef.current = alertKey;
          setUserCollapsed(false);
          setExpanded(true);
        }
        return;
      }

      if (pendingDrafts.length > 0 && mailRun) {
        const d = pendingDrafts[0];
        const item: NotchApprovalItem = {
          kind: "email_draft",
          id: d.draft_id,
          runId: mailRun.run_id,
          title: `Reply to ${d.recipient_name}: ${d.subject}`,
          target: d.to_email,
          riskLevel: d.risk_level || "HIGH",
          riskScore: d.risk_score,
          href: "/email-triage",
        };
        setPendingApproval(item);
        setBotState("approval");
        const alertKey = `draft:${item.id}`;
        if (lastAlertKeyRef.current !== alertKey) {
          lastAlertKeyRef.current = alertKey;
          setUserCollapsed(false);
          setExpanded(true);
        }
        return;
      }

      setPendingApproval(null);
      if (aw?.status === "awaiting_input") {
        setBotState("question");
        const qKey = `q:${aw.workflow_id}:${aw.clarifying_prompt || ""}`;
        if (lastAlertKeyRef.current !== qKey) {
          lastAlertKeyRef.current = qKey;
          setUserCollapsed(false);
          setExpanded(true);
        }
      } else if (aw?.status === "executing" || aw?.status === "planning") {
        setBotState("working");
      } else if (aw?.status === "completed") {
        setBotState("finished");
      } else if (aw?.status === "failed" || aw?.status === "stopped") {
        setBotState("error");
      } else {
        setBotState("idle");
        lastAlertKeyRef.current = "";
      }
    } catch {
      // Backend offline
    }
  }, [hiddenRoute]);

  useEffect(() => {
    syncNotchState();
    const timer = setInterval(syncNotchState, 5000);
    return () => clearInterval(timer);
  }, [syncNotchState]);

  useEffect(() => {
    if (events.length === 0 || hiddenRoute) return;
    const latest = events[0];
    const inner = latest.event === "system.event_feed" ? latest.payload?.event_type : latest.event;
    if (
      inner === "approval.requested" ||
      inner === "agent.clarification_requested" ||
      inner === "approval.granted" ||
      inner === "approval.rejected" ||
      inner === "workflow.completed"
    ) {
      syncNotchState();
    }
  }, [events, hiddenRoute, syncNotchState]);

  if (hiddenRoute) return null;

  const handleQuickDecision = async (decision: "approved" | "rejected") => {
    if (!pendingApproval) return;
    setSubmitting(true);
    try {
      if (pendingApproval.kind === "workflow") {
        await apiFetch(`/api/v1/approvals/${pendingApproval.id}/decide`, {
          method: "POST",
          body: JSON.stringify({
            decision,
            reason: `Dynamic Notch quick ${decision}`,
          }),
        });
      } else if (pendingApproval.runId) {
        await apiFetch(
          `/api/v1/email-triage/runs/${pendingApproval.runId}/drafts/${pendingApproval.id}/decide`,
          {
            method: "POST",
            body: JSON.stringify({
              decision,
              use_real_smtp: decision === "approved",
              reason: `Dynamic Notch quick ${decision}`,
            }),
          }
        );
      }
      toast[decision === "approved" ? "success" : "error"](
        decision === "approved" ? "Approved from Dynamic Notch" : "Rejected from Dynamic Notch"
      );
      setExpanded(false);
      await syncNotchState();
    } catch (err: any) {
      toast.error(err?.message || "Notch decision failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickClarify = async () => {
    if (!activeWf?.workflow_id || !replyText.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/v1/workflows/${activeWf.workflow_id}/provide-input`, {
        method: "POST",
        body: JSON.stringify({ answer: replyText.trim() }),
      });
      setReplyText("");
      toast.success("Sent response to agent");
      setExpanded(false);
      await syncNotchState();
    } catch (err: any) {
      toast.error(err?.message || "Failed to send input");
    } finally {
      setSubmitting(false);
    }
  };

  const isExpanded = expanded && !userCollapsed;
  const eyeColor =
    botState === "approval"
      ? "#FBBF24"
      : botState === "question"
      ? "#C084FC"
      : botState === "finished"
      ? "#34D399"
      : botState === "error"
      ? "#FB7185"
      : botState === "working"
      ? "#38BDF8"
      : "#E9D5FF";

  const pillBorder =
    botState === "approval"
      ? "border-amber-400/60 shadow-[0_10px_35px_rgba(245,158,11,0.28)]"
      : botState === "question"
      ? "border-purple-400/60 shadow-[0_10px_35px_rgba(168,85,247,0.28)]"
      : "border-white/15 shadow-[0_10px_30px_rgba(15,12,24,0.35)]";

  return (
    <div className="fixed top-0 left-1/2 -translate-x-1/2 z-[9990] flex flex-col items-center pointer-events-none">
      <motion.div
        layout
        transition={{ type: "spring", stiffness: 380, damping: 30 }}
        onClick={() => {
          if (!isExpanded) {
            setUserCollapsed(false);
            setExpanded(true);
          }
        }}
        className={`pointer-events-auto bg-[#121018]/95 backdrop-blur-xl text-white border-x border-b ${pillBorder} ${
          isExpanded
            ? "w-[92vw] max-w-[600px] rounded-b-[24px] px-5 py-4"
            : "min-w-[228px] max-w-[320px] h-[36px] rounded-b-[18px] px-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#191622]"
        }`}
      >
        {/* Compact Notch Strip */}
        {!isExpanded && (
          <>
            <div className="flex items-center gap-2.5">
              {/* Mini Mascot Face */}
              <div className="w-6 h-5 rounded-[7px] bg-[#1E1A2B] border border-white/10 flex items-center justify-center gap-1 shrink-0">
                <span
                  className="w-1.5 rounded-full transition-all duration-100"
                  style={{
                    height: blinking ? "2px" : "6px",
                    backgroundColor: eyeColor,
                    transform: `translate(${eyeOffset.x * 0.4}px, ${eyeOffset.y * 0.4}px)`,
                  }}
                />
                <span
                  className="w-1.5 rounded-full transition-all duration-100"
                  style={{
                    height: blinking ? "2px" : "6px",
                    backgroundColor: eyeColor,
                    transform: `translate(${eyeOffset.x * 0.4}px, ${eyeOffset.y * 0.4}px)`,
                  }}
                />
              </div>

              <span className="font-mono text-[11px] font-semibold tracking-tight truncate">
                {botState === "approval"
                  ? `Approval Needed (${pendingCount})`
                  : botState === "question"
                  ? "Agent Question"
                  : botState === "working"
                  ? "Agent Working..."
                  : botState === "finished"
                  ? "Task Completed"
                  : "HUNTR Notch"}
              </span>
            </div>

            {botState === "approval" ? (
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            ) : botState === "working" ? (
              <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-purple-400/70 shrink-0" />
            )}
          </>
        )}

        {/* Expanded Dynamic Island Panel */}
        <AnimatePresence>
          {isExpanded && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {/* Expressive Squircle Mascot */}
                  <div className="w-12 h-11 rounded-2xl bg-gradient-to-br from-[#241E36] to-[#171324] border border-white/15 flex items-center justify-center gap-2 shrink-0 shadow-inner">
                    <span
                      className="w-2.5 rounded-full transition-all duration-100"
                      style={{
                        height: blinking ? "2px" : botState === "approval" ? "11px" : "9px",
                        backgroundColor: eyeColor,
                        transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
                      }}
                    />
                    <span
                      className="w-2.5 rounded-full transition-all duration-100"
                      style={{
                        height: blinking ? "2px" : botState === "approval" ? "11px" : "9px",
                        backgroundColor: eyeColor,
                        transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
                      }}
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-purple-200 font-bold">
                        {botState === "approval"
                          ? "Approval Required"
                          : botState === "question"
                          ? "Clarification Needed"
                          : botState === "working"
                          ? "Agent Running"
                          : "HUNTR Live Notch"}
                      </span>
                      {pendingApproval?.riskLevel && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                          {pendingApproval.riskLevel}
                          {pendingApproval.riskScore ? ` · ${pendingApproval.riskScore}/100` : ""}
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-white truncate mt-1">
                      {pendingApproval
                        ? pendingApproval.title
                        : botState === "question"
                        ? activeWf?.clarifying_prompt || "Agent needs your input"
                        : activeWf?.goal || "All agents idle — no pending approvals."}
                    </div>

                    {pendingApproval?.target && (
                      <div className="text-[11px] font-mono text-slate-300 truncate">
                        Target: {pendingApproval.target}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setUserCollapsed(true);
                    setExpanded(false);
                  }}
                  className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 cursor-pointer shrink-0"
                  aria-label="Collapse Notch"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
              </div>

              {/* Action Bar inside Notch */}
              {pendingApproval && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <Link
                    href={pendingApproval.href}
                    onClick={() => setExpanded(false)}
                    className="text-[11px] font-mono text-purple-300 hover:text-white flex items-center gap-1"
                  >
                    {pendingApproval.kind === "email_draft" ? (
                      <Mail className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    Open Full View
                    <ExternalLink className="w-3 h-3" />
                  </Link>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickDecision("rejected");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-400/30 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickDecision("approved");
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0F1714] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      Approve
                    </button>
                  </div>
                </div>
              )}

              {!pendingApproval && botState === "question" && (
                <div className="flex items-center gap-2 pt-1 border-t border-white/10">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply to agent right from the Notch..."
                    className="flex-1 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    disabled={submitting || !replyText.trim()}
                    onClick={handleQuickClarify}
                    className="px-3 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </div>
              )}

              {!pendingApproval && botState !== "question" && (
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 pt-1 border-t border-white/10">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                    Notch auto-expands whenever an agent needs approval.
                  </span>
                  <Link href="/approvals" className="text-purple-300 hover:text-white underline">
                    Approval Center
                  </Link>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
