"use client";
import { WorkspaceAgent } from "@/components/layout/WorkspaceAgent";
import "@/app/github/workspace.css";

import React, { useCallback, useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Clock,
  Coins,
  Edit3,
  Eye,
  EyeOff,
  Inbox,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";

interface TriageEmail {
  id: string;
  sender: string;
  sender_name: string;
  subject: string;
  received_at: string;
  sanitized_body: string;
  injection_detected: boolean;
  category: "Urgent" | "Client" | "Invoice" | "Spam";
  priority: string;
  classification_reason: string;
}

interface TriageDraft {
  draft_id: string;
  email_id: string;
  category: string;
  to_email: string;
  recipient_name: string;
  subject: string;
  body: string;
  tone: string;
  status: "awaiting_approval" | "saved" | "sent" | "rejected";
  risk_level: string;
  risk_score: number;
  delivery_mode?: string;
}

interface TriageRun {
  run_id: string;
  workflow_id: string;
  created_at: string;
  source_mode: string;
  trigger_source: string;
  tone: string;
  counts: Record<string, number>;
  injections_blocked: number;
  cost_governor: {
    routing_model: string;
    tier1_tokens_used: number;
    tokens_saved: number;
    budget: {
      used_tokens: number;
      max_tokens: number;
      utilization_pct: number;
    };
  };
  briefing_bullets: string[];
  emails: TriageEmail[];
  drafts: TriageDraft[];
  risk_verdict: {
    risk_score: number;
    risk_level: string;
    requires_approval: boolean;
  };
  status: string;
}

interface SchedulerState {
  enabled: boolean;
  schedule_type: "daily_9am" | "every_2h" | "custom_time" | "manual";
  custom_time?: string;
  source_mode: string;
  tone: string;
  last_run_at: string | null;
  next_run_at: string | null;
}

interface MailConfigStatus {
  owner_key?: string;
  is_authenticated?: boolean;
  source?: string;
  imap_configured: boolean;
  smtp_configured: boolean;
  configured_email: string;
  from_name?: string;
  smtp_from: string;
  imap_host: string;
  imap_port?: number;
  smtp_host: string;
  smtp_port?: number;
  has_password?: boolean;
  masked_password?: string;
}

export default function EmailTriagePage() {
  const [scheduler, setScheduler] = useState<SchedulerState>({
    enabled: false,
    schedule_type: "daily_9am",
    custom_time: "09:00",
    source_mode: "demo",
    tone: "professional",
    last_run_at: null,
    next_run_at: null,
  });
  const [mailConfig, setMailConfig] = useState<MailConfigStatus | null>(null);
  const [customTime, setCustomTime] = useState("09:00");
  const [useRealSmtp, setUseRealSmtp] = useState(false);
  const [isEditingAccount, setIsEditingAccount] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [showAcctPass, setShowAcctPass] = useState(false);
  const [acctEmail, setAcctEmail] = useState("");
  const [acctPass, setAcctPass] = useState("");
  const [acctFromName, setAcctFromName] = useState("");
  const [acctImapHost, setAcctImapHost] = useState("imap.gmail.com");
  const [acctSmtpHost, setAcctSmtpHost] = useState("smtp.gmail.com");
  const [run, setRun] = useState<TriageRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  type RunSummary = Pick<TriageRun,"run_id"|"created_at"|"source_mode">;
  const [history,setHistory]=useState<RunSummary[]>([]);
  const [inboxFiles,setInboxFiles]=useState<File[]>([]);
  const [sourceMode, setSourceMode] = useState<"demo" | "local_folder" | "imap">("demo");
  const [defaultTone, setDefaultTone] = useState<"professional" | "concise" | "friendly">("professional");
  const [activeCategory, setActiveCategory] = useState<string>("All");

  // Optional IMAP fields
  const [imapHost, setImapHost] = useState("");
  const [imapUser, setImapUser] = useState("");
  const [imapPass, setImapPass] = useState("");

  // Draft editing state
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editTone, setEditTone] = useState("professional");
  const [busyDraftId, setBusyDraftId] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await apiFetch<{
        scheduler: SchedulerState;
        mail_config?: MailConfigStatus;
        history:RunSummary[];
        latest_run: TriageRun | null;
      }>("/api/v1/email-triage/status");
      if (res.scheduler) {
        setScheduler(res.scheduler);
        if (res.scheduler.custom_time) setCustomTime(res.scheduler.custom_time);
      }
      if (res.mail_config) {
        setMailConfig(res.mail_config);
        setAcctEmail(res.mail_config.configured_email || "");
        setAcctFromName(res.mail_config.from_name || "");
        setAcctImapHost(res.mail_config.imap_host || "imap.gmail.com");
        setAcctSmtpHost(res.mail_config.smtp_host || "smtp.gmail.com");
        if (res.mail_config.imap_configured) {
          setSourceMode("imap");
          setIsEditingAccount(false);
        } else {
          setIsEditingAccount(true);
        }
      }
      setHistory(res.history);
      setRun(res.latest_run || null);
      const raw=sessionStorage.getItem("orbii:reply-review");
      if(raw){
        sessionStorage.removeItem("orbii:reply-review");
        try {
          const item=JSON.parse(raw);
          const source=await apiFetch<TriageRun>("/api/v1/email-triage/runs/"+encodeURIComponent(item.run));
          const draft=source.drafts.find(d=>d.draft_id===item.draft && d.status==="awaiting_approval");
          if(!draft || typeof item.text!=="string")throw new Error();
          setRun(source);
          setEditingDraftId(draft.draft_id);
          setEditTone(draft.tone||"professional");
          const subject=item.text.match(/^Subject:\s*(.+)\r?\n/i);
          setEditSubject(subject?.[1]||draft.subject);
          setEditBody(item.text.slice(subject?.[0].length||0).trim());
          toast.success("Review your Canvas reply. Save edits before approving.");
        }catch{toast.error("That draft is no longer available for editing.")}
      }
    } catch {
      // Backend might still be starting
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Listen for Phase 2 spatial drag-and-drop & reorder events from Camera Dock
  useEffect(() => {
    const onSpatialDrop = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.itemType !== "email_draft" && detail.type !== "email_draft") return;
      const draftId = detail.id;
      const zoneId = detail.zoneId;
      if (zoneId === "approve_or_stage") {
        decideDraft(draftId, "approved");
      } else if (zoneId === "reject_or_archive") {
        decideDraft(draftId, "rejected");
      }
    };
    const onSpatialReorder = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.itemType !== "email_draft") return;
      setRun((prev) => {
        if (!prev) return prev;
        const list = [...prev.drafts];
        const fromIdx = list.findIndex((d) => d.draft_id === detail.sourceId);
        const toIdx = list.findIndex((d) => d.draft_id === detail.targetId);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        return { ...prev, drafts: list };
      });
    };
    window.addEventListener("huntr:spatial-drop", onSpatialDrop);
    window.addEventListener("huntr:spatial-reorder", onSpatialReorder);
    return () => {
      window.removeEventListener("huntr:spatial-drop", onSpatialDrop);
      window.removeEventListener("huntr:spatial-reorder", onSpatialReorder);
    };
  });

  const handleRunNow = async () => {
    setRunning(true);
    try {
      const payload: Record<string, unknown> = {
        source_mode: sourceMode,
        tone: defaultTone,
      };
      if(sourceMode==="local_folder"){
        if(!inboxFiles.length || inboxFiles.length>30 || inboxFiles.some(f=>f.size>250000))throw new Error("Choose 1 to 30 email files, up to 250 KB each.");
        payload.files=await Promise.all(inboxFiles.map(async f=>({name:f.name,content:await f.text()})));
      }
      if (sourceMode === "imap" && !mailConfig?.imap_configured) {
        payload.imap_config = {
          host: imapHost || acctImapHost || "imap.gmail.com",
          port: 993,
          username: imapUser || acctEmail,
          password: imapPass || acctPass,
          mailbox: "INBOX",
        };
      }
      const res = await apiFetch<TriageRun>("/api/v1/email-triage/run", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setHistory(prev=>[res,...prev]);
      setRun(res);
      toast.success(`Inbox triaged: ${res.emails.length} emails, ${res.drafts.length} drafts awaiting approval`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to run inbox triage");
    } finally {
      setRunning(false);
    }
  };

  const handleSaveAccount = async () => {
    if (!acctEmail.trim()) {
      toast.error("Please enter your email address");
      return;
    }
    if (!mailConfig?.has_password && !acctPass.trim()) {
      toast.error("Please enter your App Password");
      return;
    }
    setSavingAccount(true);
    try {
      const res = await apiFetch<{ status: string; mail_config: MailConfigStatus }>(
        "/api/v1/email-triage/mail-config",
        {
          method: "POST",
          body: JSON.stringify({
            email: acctEmail.trim(),
            app_password: acctPass.trim() || undefined,
            from_name: acctFromName.trim(),
            imap_host: acctImapHost.trim() || "imap.gmail.com",
            imap_port: 993,
            smtp_host: acctSmtpHost.trim() || "smtp.gmail.com",
            smtp_port: 465,
          }),
        }
      );
      setMailConfig(res.mail_config);
      setAcctPass("");
      setIsEditingAccount(false);
      setSourceMode("imap");
      toast.success("Email account saved securely for your profile");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save email account");
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDeleteAccount = async () => {
    setSavingAccount(true);
    try {
      const res = await apiFetch<{ deleted: boolean; mail_config: MailConfigStatus }>(
        "/api/v1/email-triage/mail-config",
        { method: "DELETE" }
      );
      setMailConfig(res.mail_config);
      setAcctPass("");
      if (!res.mail_config.imap_configured) {
        setAcctEmail("");
        setAcctFromName("");
        setIsEditingAccount(true);
      }
      toast.success("Saved email profile removed");
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove email profile");
    } finally {
      setSavingAccount(false);
    }
  };

  const handleScheduleSave = async (
    scheduleType: "daily_9am" | "every_2h" | "custom_time" | "manual",
    enabled: boolean,
    explicitCustomTime?: string
  ) => {
    try {
      const res = await apiFetch<SchedulerState>("/api/v1/email-triage/schedule", {
        method: "POST",
        body: JSON.stringify({
          enabled,
          schedule_type: scheduleType,
          custom_time: scheduleType === "custom_time" ? explicitCustomTime || customTime : undefined,
          source_mode: sourceMode,
          tone: defaultTone,
        }),
      });
      setScheduler(res);
      toast.success(
        res.enabled
          ? scheduleType === "custom_time"
            ? `Custom daily schedule active at ${res.custom_time}`
            : `Schedule active: ${scheduleType === "daily_9am" ? "Daily at 9:00 AM" : "Every 2 Hours"}`
          : "Automatic schedule paused (Manual mode)"
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to update schedule");
    }
  };

  const startEdit = (draft: TriageDraft) => {
    setEditingDraftId(draft.draft_id);
    setEditSubject(draft.subject);
    setEditBody(draft.body);
    setEditTone(draft.tone || "professional");
  };

  const saveModify = async (draftId: string) => {
    if (!run) return;
    setBusyDraftId(draftId);
    try {
      const res = await apiFetch<{ draft: TriageDraft }>(
        `/api/v1/email-triage/runs/${run.run_id}/drafts/${draftId}/modify`,
        {
          method: "POST",
          body: JSON.stringify({
            subject: editSubject,
            body: editBody,
            tone: editTone,
          }),
        }
      );
      setRun({
        ...run,
        drafts: run.drafts.map((d) => (d.draft_id === draftId ? res.draft : d)),
      });
      setEditingDraftId(null);
      toast.success("Draft updated and logged to Audit Ledger");
    } catch (err: any) {
      toast.error(err?.message || "Failed to modify draft");
    } finally {
      setBusyDraftId(null);
    }
  };

  const decideDraft = async (draftId: string, decision: "approved" | "rejected") => {
    if (!run) return;
    setBusyDraftId(draftId);
    try {
      const res = await apiFetch<{ draft: TriageDraft; workflow_status: string }>(
        `/api/v1/email-triage/runs/${run.run_id}/drafts/${draftId}/decide`,
        {
          method: "POST",
          body: JSON.stringify({
            decision,
            use_real_smtp: decision === "approved" && useRealSmtp && Boolean(mailConfig?.smtp_configured),
            reason: decision === "approved" ? "Human approved in Email Triage" : "Rejected by operator",
          }),
        }
      );
      setRun({
        ...run,
        status: res.workflow_status,
        drafts: run.drafts.map((d) => (d.draft_id === draftId ? res.draft : d)),
      });
      toast.success(
        decision === "approved"
          ? `${res.draft.status==="sent"?"Accepted by SMTP":"Saved to outbox"}`
          : "Draft rejected — external send blocked"
      );
    } catch (err: any) {
      let message = err?.message || "Decision failed";
      try { message = JSON.parse(message).detail || message; } catch { /* Network error */ }
      toast.error(String(message));
    } finally {
      setBusyDraftId(null);
    }
  };

  const filteredEmails =
    run?.emails.filter((e) => activeCategory === "All" || e.category === activeCategory) || [];

  const categoryBadgeColor = (cat: string) => {
    if (cat === "Urgent") return "bg-rose-100 text-rose-700 border-rose-200";
    if (cat === "Client") return "bg-indigo-100 text-indigo-700 border-indigo-200";
    if (cat === "Invoice") return "bg-amber-100 text-amber-800 border-amber-200";
    return "bg-slate-100 text-slate-600 border-slate-200";
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F7F4FC] via-[#F2EEF9] to-[#EAE4F7] text-[#1C1921]">
      <HoverSidebar />

      <main className="pl-24 pr-8 py-8 max-w-7xl mx-auto space-y-6">
        <div className="gh-shell">
          <header className="gh-hero">
            <WorkspaceAgent role="email" activity={
              running ? "Sorting inbox" : busyDraftId ? "Updating draft" : savingAccount ? "Saving settings" : ""
            }/>
            <div className="gh-intro">
              <small>Orbii / EXECUTIVE WORKSPACE</small>
              <h1>Email triage</h1>
              <p>Sort your inbox, read a five-point briefing and review draft replies before anything is sent.</p>
            </div>
          </header>
        </div>
          <div className="flex flex-wrap items-center gap-2">
            {history.length>1 && <label>Inbox run <select disabled={running||!!busyDraftId} value={run?.run_id??""} onChange={async e=>{
              setRunning(true);
              try{setRun(await apiFetch<TriageRun>("/api/v1/email-triage/runs/"+e.target.value));setEditingDraftId(null);}
              catch{toast.error("Could not load this inbox run.");}finally{setRunning(false);}
            }}>{history.map(item=><option key={item.run_id} value={item.run_id}>{new Date(item.created_at).toLocaleString()} · {item.source_mode}</option>)}</select></label>}
            <button
              onClick={loadStatus}
              className="px-3.5 py-2 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-sm font-medium flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            <button
              onClick={handleRunNow}
              disabled={running}
              className="px-5 py-2.5 rounded-xl bg-[#1C1921] hover:bg-[#2E2936] text-white text-sm font-semibold flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {running ? "Triaging Inbox..." : "Run Inbox Triage Now"}
            </button>
          </div>

        {/* Trigger & Schedule Controls */}
        <section className="glass-card rounded-[24px] p-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-2 min-w-0">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-purple-600" />
              Automation Schedule
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleScheduleSave("daily_9am", true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  scheduler.enabled && scheduler.schedule_type === "daily_9am"
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-white/80 text-slate-700 border-slate-200 hover:bg-white"
                }`}
              >
                Daily 9:00 AM
              </button>
              <button
                onClick={() => handleScheduleSave("every_2h", true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  scheduler.enabled && scheduler.schedule_type === "every_2h"
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-white/80 text-slate-700 border-slate-200 hover:bg-white"
                }`}
              >
                Every 2 Hours
              </button>
              <button
                onClick={() => handleScheduleSave("manual", false)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  !scheduler.enabled
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-white/80 text-slate-700 border-slate-200 hover:bg-white"
                }`}
              >
                Manual Only
              </button>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="time"
                value={customTime}
                onChange={(e) => setCustomTime(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-white/90 border border-slate-200 text-xs font-semibold"
              />
              <button
                onClick={() => handleScheduleSave("custom_time", true, customTime)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  scheduler.enabled && scheduler.schedule_type === "custom_time"
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-white/80 text-slate-700 border-slate-200 hover:bg-white"
                }`}
              >
                Set Custom Daily Time
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {scheduler.enabled && scheduler.next_run_at
                ? `Next scheduled run (${scheduler.source_mode}): ${new Date(scheduler.next_run_at).toLocaleString()}`
                : "Automatic background schedule is currently paused."}
            </p>
          </div>

          <div className="space-y-2 min-w-0">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Inbox className="w-3.5 h-3.5 text-purple-600" />
              Inbox Source & Reply Tone
            </label>
            <div className="flex flex-col sm:flex-row gap-2 min-w-0">
              <select
                value={sourceMode}
                onChange={(e) => setSourceMode(e.target.value as any)}
                className="w-full min-w-0 sm:flex-1 px-3 py-2 rounded-xl bg-white/90 border border-slate-200 text-xs font-medium truncate"
              >
                <option value="imap">
                  {mailConfig?.imap_configured
                    ? `Real Inbox (${mailConfig.configured_email})`
                    : "Live IMAP Mailbox"}
                </option>
                <option value="demo">Demo Daily Inbox (5 sample emails)</option>
                <option value="local_folder">Import local email files</option>
              </select>
              <select
                value={defaultTone}
                onChange={(e) => setDefaultTone(e.target.value as any)}
                className="w-full sm:w-36 shrink-0 px-3 py-2 rounded-xl bg-white/90 border border-slate-200 text-xs font-medium"
              >
                <option value="professional">Professional</option>
                <option value="concise">Concise</option>
                <option value="friendly">Friendly</option>
              </select>
            </div>
            {sourceMode==="local_folder" && <label>Email files <input type="file" multiple accept=".eml,.txt,.json" onChange={e=>setInboxFiles(Array.from(e.target.files||[]))}/></label>}
            <p className="text-xs text-slate-500">
              {sourceMode === "imap" && mailConfig?.imap_configured
                ? `Using saved account: ${mailConfig.configured_email}`
                : sourceMode === "imap"
                ? "Configure & save your email credentials below."
                : "Using sample/local inbox source."}
            </p>
          </div>

          <div className="space-y-2 min-w-0">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-emerald-600" />
              Cost Governor Routing
            </label>
            {run ? (
              <div className="bg-white/75 rounded-xl p-3 border border-emerald-200/70 text-xs space-y-1">
                <div className="font-semibold text-emerald-800">{run.cost_governor.routing_model}</div>
                <div className="text-slate-600">
                  Tokens used: <span className="font-semibold">{run.cost_governor.budget.used_tokens}</span> /{" "}
                  {run.cost_governor.budget.max_tokens} ({run.cost_governor.budget.utilization_pct}%)
                </div>
                <div className="text-emerald-700 font-medium">
                  Estimated saved vs heavy model: ~{run.cost_governor.tokens_saved} tokens
                </div>
              </div>
            ) : (
              <div className="bg-white/60 rounded-xl p-3 border border-slate-200 text-xs text-slate-500">
                Run triage to view Tier-1 cheaper-model routing metrics.
              </div>
            )}
          </div>
        </section>

        {/* Per-User Saved Email Account (Save & Edit) */}
        <section className="glass-card rounded-[24px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  My Email & SMTP/IMAP Credentials
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                    <UserCheck className="w-3 h-3" />
                    {mailConfig?.is_authenticated ? mailConfig.owner_key : "Default Profile"}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Encrypted & saved per logged-in user. Returning users see their saved account with an Edit option.
                </p>
              </div>
            </div>

            {mailConfig?.imap_configured && !isEditingAccount && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditingAccount(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Email / Password
                </button>
                {mailConfig.source === "user_profile" && (
                  <button
                    onClick={handleDeleteAccount}
                    disabled={savingAccount}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            )}
          </div>

          {mailConfig?.imap_configured && !isEditingAccount ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="bg-white/80 rounded-xl p-3 border border-slate-200/80">
                <div className="text-slate-400 font-semibold uppercase text-[10px]">Email Address</div>
                <div className="font-bold text-slate-800 mt-0.5 truncate">{mailConfig.configured_email}</div>
              </div>
              <div className="bg-white/80 rounded-xl p-3 border border-slate-200/80">
                <div className="text-slate-400 font-semibold uppercase text-[10px]">App Password</div>
                <div className="font-bold text-emerald-700 mt-0.5">
                  {mailConfig.masked_password || "•••• •••• •••• ••••"} (Saved)
                </div>
              </div>
              <div className="bg-white/80 rounded-xl p-3 border border-slate-200/80">
                <div className="text-slate-400 font-semibold uppercase text-[10px]">IMAP / SMTP Hosts</div>
                <div className="font-semibold text-slate-700 mt-0.5 truncate">
                  {mailConfig.imap_host} · {mailConfig.smtp_host}
                </div>
              </div>
              <div className="bg-white/80 rounded-xl p-3 border border-slate-200/80">
                <div className="text-slate-400 font-semibold uppercase text-[10px]">Sender Display Name</div>
                <div className="font-semibold text-slate-700 mt-0.5 truncate">
                  {mailConfig.from_name || mailConfig.smtp_from || "Default"}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600">Email Address</label>
                <input
                  type="email"
                  placeholder="you@gmail.com"
                  value={acctEmail}
                  onChange={(e) => setAcctEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600">
                  App Password {mailConfig?.has_password ? "(optional to keep)" : ""}
                </label>
                <div className="relative">
                  <input
                    type={showAcctPass ? "text" : "password"}
                    placeholder={mailConfig?.has_password ? "Leave blank to keep saved" : "16-char App Password"}
                    value={acctPass}
                    onChange={(e) => setAcctPass(e.target.value)}
                    className="w-full px-3 py-2 pr-8 rounded-xl bg-white border border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAcctPass((v) => !v)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showAcctPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600">From Name (Optional)</label>
                <input
                  placeholder="e.g. NavGo"
                  value={acctFromName}
                  onChange={(e) => setAcctFromName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-600">IMAP / SMTP Host</label>
                <div className="flex gap-1.5">
                  <input
                    placeholder="imap.gmail.com"
                    value={acctImapHost}
                    onChange={(e) => setAcctImapHost(e.target.value)}
                    className="w-1/2 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                  />
                  <input
                    placeholder="smtp.gmail.com"
                    value={acctSmtpHost}
                    onChange={(e) => setAcctSmtpHost(e.target.value)}
                    className="w-1/2 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveAccount}
                  disabled={savingAccount}
                  className="flex-1 px-4 py-2 rounded-xl bg-[#1C1921] hover:bg-[#2E2936] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {savingAccount ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Account
                </button>
                {mailConfig?.imap_configured && (
                  <button
                    onClick={() => setIsEditingAccount(false)}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {loading ? (
          <div className="glass-card rounded-[24px] p-12 flex items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            Loading Email Triage state...
          </div>
        ) : !run ? (
          <div className="glass-card rounded-[24px] p-12 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-purple-600 mx-auto" />
            <h2 className="text-lg font-bold">No Inbox Triage Run Yet</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Click <strong>Run Inbox Triage Now</strong> above to categorize emails, generate your 5-bullet briefing, and stage reply drafts for approval.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: 5-Bullet Briefing + Categorized Inbox */}
            <div className="lg:col-span-6 space-y-6">
              <section className="glass-card rounded-[24px] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    Daily 5-Bullet Executive Briefing
                  </h2>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
                    {run.run_id}
                  </span>
                </div>
                <ul className="space-y-2">
                  {run.briefing_bullets.map((b, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm bg-white/75 rounded-xl px-3.5 py-2.5 border border-slate-200/70">
                      <span className="w-5 h-5 rounded-full bg-purple-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="text-slate-700">{b}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="glass-card rounded-[24px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold">Categorized Inbox ({run.emails.length})</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {["All", "Urgent", "Client", "Invoice", "Spam"].map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setActiveCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          activeCategory === cat
                            ? "bg-[#1C1921] text-white"
                            : "bg-white/80 text-slate-600 hover:bg-white"
                        }`}
                      >
                        {cat} {cat !== "All" ? `(${run.counts[cat] ?? 0})` : ""}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {filteredEmails.map((em) => (
                    <div
                      key={em.id}
                      id={"mail-"+encodeURIComponent(em.id)}
                      data-spatial-draggable="true"
                      data-spatial-id={em.id}
                      data-spatial-type="inbox_email"
                      data-spatial-label={em.subject}
                      className="bg-white/80 rounded-2xl p-4 border border-slate-200/80 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-[#1C1921]">{em.subject}</div>
                          <div className="text-xs text-slate-500">
                            {em.sender_name} · {em.sender} · {em.received_at}
                          </div>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${categoryBadgeColor(em.category)}`}>
                          {em.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 whitespace-pre-line">{em.sanitized_body}</p>
                      {!em.injection_detected && <button className="mr-4 text-xs font-semibold text-purple-800" onClick={()=>{
                        const text = [em.subject,em.sanitized_body].join("\n");
                        if(text.length>12000){toast.error("Select a shorter message for Canvas.");return}
                        const draft=run.drafts.find(d=>d.email_id===em.id && d.status==="awaiting_approval");
                        sessionStorage.removeItem("orbii:reply-target");
                        if(draft)sessionStorage.setItem("orbii:reply-target",JSON.stringify({run:run.run_id,draft:draft.draft_id}));
                        sessionStorage.setItem("orbii:canvas-text",text);
                        window.location.assign("/air-canvas?from=email");
                      }}>Open in Air Canvas ↗</button>}
                      {!em.injection_detected && <button className="text-xs font-semibold text-purple-800" onClick={()=>{
                        try {
                          sessionStorage.setItem("orrery:meeting-input",JSON.stringify({run:run.run_id,message:em.id}));
                          window.location.assign("/meeting-prep");
                        } catch {toast.error("The selected messages could not be opened in this tab.");}
                      }}>Prepare meeting ↗</button>}
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span>Reason: {em.classification_reason}</span>
                        {em.injection_detected && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold">
                            <ShieldAlert className="w-3 h-3" />
                            Prompt Injection Stripped
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Right Column: Human-in-the-Loop Drafts & Approval Gate */}
            <div className="lg:col-span-6 space-y-6">
              <section className="glass-card rounded-[24px] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-amber-600" />
                      External Send Gate (Approval Required)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Risk Engine scored external `network_post` at{" "}
                      <strong className="text-amber-700">
                        {run.risk_verdict.risk_level} ({run.risk_verdict.risk_score})
                      </strong>
                      . Edit tone/text or approve to dispatch.
                    </p>
                    {mailConfig?.smtp_configured && (
                      <label className="inline-flex items-center gap-2 mt-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useRealSmtp}
                          onChange={(e) => setUseRealSmtp(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        Send via SMTP ({mailConfig.smtp_from || mailConfig.configured_email}) on approval.
                        {process.env.NEXT_PUBLIC_ORBII_PROXY === "1" && " On Render, Vercel processes the approved email and Gmail app password over HTTPS."}
                      </label>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  {run.drafts.map((draft) => {
                    const isEditing = editingDraftId === draft.draft_id;
                    const isBusy = busyDraftId === draft.draft_id;
                    return (
                      <div
                        key={draft.draft_id}
                        data-spatial-draggable="true"
                        data-spatial-id={draft.draft_id}
                        data-spatial-type="email_draft"
                        data-spatial-label={draft.subject}
                        className="bg-white/85 rounded-2xl p-4 border border-slate-200 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-purple-700">
                              To: {draft.recipient_name} ({draft.to_email})
                            </div>
                            <div className="font-bold text-sm mt-0.5">{draft.subject}</div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              draft.status === "sent"
                                ? "bg-emerald-100 text-emerald-700"
                                : draft.status === "rejected"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {draft.status === "sent"
                              ? `SENT (${draft.delivery_mode || "outbox"})`
                              : draft.status === "saved" ? "SAVED TO OUTBOX" : draft.status === "rejected"
                              ? "REJECTED"
                              : "AWAITING APPROVAL"}
                          </span>
                        </div>

                        {isEditing ? (
                          <div ref={el=>{if(el && !el.dataset.viewed){el.dataset.viewed="1";el.scrollIntoView({block:"center"})}}} className="space-y-2.5 bg-purple-50/70 p-3 rounded-xl border border-purple-200">
                            <div className="flex items-center gap-2">
                              <input
                                value={editSubject}
                                onChange={(e) => setEditSubject(e.target.value)}
                                className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium"
                                placeholder="Subject"
                              />
                              <select
                                value={editTone}
                                onChange={(e) => setEditTone(e.target.value)}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                              >
                                <option value="professional">Professional</option>
                                <option value="concise">Concise</option>
                                <option value="friendly">Friendly</option>
                              </select>
                            </div>
                            <textarea
                              rows={5}
                              value={editBody}
                              onChange={(e) => setEditBody(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => setEditingDraftId(null)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => saveModify(draft.draft_id)}
                                disabled={isBusy}
                                className="px-3 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Save Modifications
                              </button>
                            </div>
                          </div>
                        ) : (
                          <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans bg-slate-50/90 p-3 rounded-xl border border-slate-200/70">
                            {draft.body}
                          </pre>
                        )}

                        {draft.status === "awaiting_approval" && !isEditing && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-slate-500">
                              Tone: <strong>{draft.tone}</strong> · Risk: {draft.risk_level} ({draft.risk_score})
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => startEdit(draft)}
                                className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Modify
                              </button>
                              <button
                                onClick={() => decideDraft(draft.draft_id, "rejected")}
                                disabled={isBusy}
                                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                              <button
                                onClick={() => decideDraft(draft.draft_id, "approved")}
                                disabled={isBusy}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                              >
                                {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                {useRealSmtp && mailConfig?.smtp_configured ? "Approve & send email" : "Approve & save to outbox"}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
