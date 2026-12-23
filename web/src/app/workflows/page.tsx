"use client";
import { GardenRecall } from "@/components/studio/GardenRecall";


import { AgentCrew, SWARM_NODES } from "./AgentCrew";
import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { ProjectSelector, ProjectItem } from "@/components/layout/ProjectSelector";
import { ShadowAndDocsPanel } from "@/components/workspace/ShadowAndDocsPanel";
import { FileOrganizationDemo } from "@/components/workspace/FileOrganizationDemo";
import { apiFetch } from "@/lib/api";
import { useHuntrSocket } from "@/lib/socket";
import toast from "react-hot-toast";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Code2,
  FileText,
  GitBranch,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  StepForward,
  StopCircle,
  XCircle,
} from "lucide-react";

const MODES = [
  { id: "chief_of_staff", label: "Chief of Staff" },
  { id: "deep_research", label: "Deep Research (Tavily)" },
  { id: "business_ops", label: "Business Ops" },
  { id: "it_admin", label: "IT Admin" },
  { id: "devops", label: "DevOps" },
];

function FormattedMarkdownBlock({ text }: { text: string }) {
  return (
    <div className="text-sm leading-relaxed text-[#352F40] space-y-3">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h2 className="text-lg font-bold text-[#1C1921] pt-2 pb-1 border-b border-[#C7B5E2]/40">
              {children}
            </h2>
          ),
          h2: ({ children }) => (
            <h3 className="text-base font-bold text-[#1C1921] pt-2">{children}</h3>
          ),
          h3: ({ children }) => (
            <h4 className="text-sm font-bold text-[#1C1921] pt-1.5">{children}</h4>
          ),
          p: ({ children }) => <p className="text-[#352F40] leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="space-y-1.5 pl-4 list-disc marker:text-purple-600">{children}</ul>,
          ol: ({ children }) => <ol className="space-y-1.5 pl-5 list-decimal marker:font-mono marker:text-purple-700 marker:font-bold">{children}</ol>,
          li: ({ children }) => <li className="text-[#352F40] pl-1">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-[#1C1921]">{children}</strong>,
          em: ({ children }) => <em className="italic text-[#4A4259]">{children}</em>,
          hr: () => <hr className="my-4 border-[#C7B5E2]/45" />,
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-purple-500 bg-[#F5F2FA] px-4 py-2.5 rounded-r-xl text-[#352F40] italic">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-purple-700 underline underline-offset-2 hover:text-purple-900 font-medium"
            >
              {children}
            </a>
          ),
          code: ({ className, children }) => {
            const isBlock = Boolean(className);
            if (isBlock) {
              return (
                <code className="block font-mono text-xs text-emerald-300">{children}</code>
              );
            }
            return (
              <code className="px-1.5 py-0.5 rounded bg-[#EBE4F7] text-[#583996] font-mono text-xs">
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="rounded-xl bg-[#161224] text-emerald-300 p-4 overflow-x-auto text-xs font-mono my-2">
              {children}
            </pre>
          ),
          table: ({ children }) => (
            <div className="my-3 w-full overflow-x-auto rounded-2xl border border-[#C7B5E2]/60 bg-white shadow-xs">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[#EBE4F7] text-[#1C1921] font-semibold border-b border-[#C7B5E2]">
              {children}
            </thead>
          ),
          tbody: ({ children }) => <tbody className="divide-y divide-[#C7B5E2]/40">{children}</tbody>,
          tr: ({ children }) => (
            <tr className="even:bg-[#F5F2FA]/60 hover:bg-purple-50/70 transition-colors">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-4 py-2.5 font-semibold text-[#1C1921] whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-2.5 text-[#352F40] align-top min-w-[140px]">
              {children}
            </td>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

function mapAgentRoleToIdx(role?: string): number {
  const r = String(role || "").toLowerCase();
  if (r.includes("plan")) return 1;
  if (r.includes("research")) return 2;
  if (r.includes("work") || r.includes("cod")) return 3;
  if (r.includes("test") || r.includes("valid") || r.includes("qa")) return 4;
  if (r.includes("secur") || r.includes("risk") || r.includes("shield")) return 5;
  if (r.includes("exec")) return 6;
  if (r.includes("verif")) return 7;
  return 0;
}

function readError(error: unknown, fallback: string) {
  if (!(error instanceof Error)) return fallback;
  try {
    const detail = JSON.parse(error.message).detail;
    return typeof detail === "string" ? detail : fallback;
  } catch {
    return error.message || fallback;
  }
}

function displayValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).join("\n\n");
  if (value && typeof value === "object") {
    return Object.entries(value).map(([key, entry]) =>
      "**" + key.replaceAll("_", " ") + "** " + displayValue(entry)
    ).join("\n\n");
  }
  return value == null ? "" : String(value);
}

export default function WorkflowsPage() {
  const [mode, setMode] = useState("chief_of_staff");
  const [preview, setPreview] = useState("");
  const [action, setAction] = useState<"run"|"preview"|"template"|"other">("other");
  const [runError, setRunError] = useState("");
  const [goal, setGoal] = useState("");
  const [activeProject, setActiveProject] = useState<ProjectItem | null>(null);
  const [workflow, setWorkflow] = useState<any>(null);
  const [reactOutput, setReactOutput] = useState<any>(null);
  const [collabOutput, setCollabOutput] = useState<any>(null);
  const [stepResult, setStepResult] = useState<any>(null);
  const [editableDag, setEditableDag] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeAgentIdx, setActiveAgentIdx] = useState<number>(-1);
  const [activeEdge, setActiveEdge] = useState<{ from: number; to: number; message: string } | null>(null);
  const [visitedNodes, setVisitedNodes] = useState<number[]>([]);
  const [handoffTrace, setHandoffTrace] = useState<Array<{ from: number; to: number; message: string }>>([]);
  const [workspaceTab, setWorkspaceTab] = useState<"execution" | "shadow" | "docs">("execution");
  const [clarifyingPrompt, setClarifyingPrompt] = useState<any | null>(null);
  const [clarifyAnswer, setClarifyAnswer] = useState("");

  const { connected, events } = useHuntrSocket(workflow?.workflow_id);

  // Sync editable DAG whenever workflow plan loads
  useEffect(() => {
    if (workflow?.plan_dag) {
      setEditableDag(workflow.plan_dag);
    } else {
      setEditableDag([]);
    }
  }, [workflow?.workflow_id, workflow?.plan_dag]);

  // Phase 2: Spatial drag-and-drop reordering for Execution DAG steps
  useEffect(() => {
    const onSpatialReorder = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      if (detail.itemType !== "dag_step") return;
      setWorkflow((prev: any) => {
        if (!prev?.plan_dag) return prev;
        const list = [...prev.plan_dag];
        const fromIdx = list.findIndex((s: any, idx: number) => String(s.step_number || s.step || idx) === detail.sourceId);
        const toIdx = list.findIndex((s: any, idx: number) => String(s.step_number || s.step || idx) === detail.targetId);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        return { ...prev, plan_dag: list };
      });
    };
    window.addEventListener("huntr:spatial-reorder", onSpatialReorder);
    return () => window.removeEventListener("huntr:spatial-reorder", onSpatialReorder);
  }, []);

  // Sync active workflow state from Desktop Companion / global Socket.IO events
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("draft")) {
      const draft = sessionStorage.getItem("huntr:goal-draft");
      if (draft) setGoal(draft);
      sessionStorage.removeItem("huntr:goal-draft");
      return;
    }
    const selected = params.get("resume");
    const syncActive = async () => {
      try {
        const aw = selected
          ? await apiFetch<any>(`/api/v1/workflows/${encodeURIComponent(selected)}`)
          : (await apiFetch<{ active_workflow?: any }>("/api/v1/workflows/active")).active_workflow;
        if (selected && aw?.workflow_id === selected) {
          setGoal(aw.goal);
          setMode(aw.mode);
          if (aw.artifacts?.react_output) setReactOutput(aw.artifacts.react_output);
          else if (aw.logs?.length) setStepResult({...aw, latest_result: aw.logs.at(-1)});
        }
        if (!aw) return;
        if (!workflow || workflow.workflow_id === aw.workflow_id || aw.status === "awaiting_input" || aw.status === "awaiting_approval") {
          setWorkflow(aw);
          if (!selected && aw.goal) {setGoal(aw.goal);setMode(aw.mode)}
          if (aw.status === "awaiting_input" && aw.clarifying_prompt) {
            setClarifyingPrompt(aw.clarifying_prompt);
            setActiveAgentIdx(1);
          } else {
            setClarifyingPrompt(null);
          }
          if (aw.status === "awaiting_approval" && aw.pending_approval) {
            setActiveAgentIdx(5);
            setStepResult({
              status: "awaiting_approval",
              pending_approval: aw.pending_approval,
              message: `Synced pending action: ${aw.pending_approval.description}`,
            });
          }
        }
      } catch {
        if (selected) toast.error("Could not open that workflow.");
      }
    };
    syncActive();
  }, []);

  // Drive swarm animation & auto-sync strictly from real backend Socket.IO events
  useEffect(() => {
    if (events.length === 0) return;
    const latest = events[0];
    const innerEvent =
      latest.event === "system.event_feed"
        ? latest.payload?.event_type || latest.payload?.event
        : latest.event;
    const payload =
      latest.event === "system.event_feed"
        ? latest.payload?.payload
        : latest.payload?.payload || latest.payload;

    if (innerEvent === "agent.handoff" && payload) {
      const from = mapAgentRoleToIdx(payload.sender);
      const to = mapAgentRoleToIdx(payload.recipient);
      const msgType = payload.message_type ? `[${payload.message_type}] ` : "";
      const msg = `${msgType}${String(payload.message || "Communicating...")}`;
      setActiveEdge({ from, to, message: msg });
      setActiveAgentIdx(to);
      setVisitedNodes((prev) => Array.from(new Set([...prev, from, to])));
      setHandoffTrace((prev) => [...prev.slice(-7), { from, to, message: msg }]);
    } else if (innerEvent === "agent.working" && payload) {
      const to = mapAgentRoleToIdx(payload.agent);
      const msg = String(payload.task || "Executing step...");
      setActiveEdge({ from: 0, to, message: msg });
      setActiveAgentIdx(to);
      setVisitedNodes((prev) => Array.from(new Set([...prev, 0, to])));
    } else if (innerEvent === "file.inspecting" && payload) {
      setActiveEdge({ from: 0, to: 3, message: `Inspecting ${payload.file} (${payload.lines || 0} lines)` });
      setActiveAgentIdx(3);
      setVisitedNodes((prev) => Array.from(new Set([...prev, 0, 3])));
    } else if (innerEvent === "file.patching" && payload) {
      setActiveEdge({ from: 3, to: 4, message: `Live Patch Staged: ${payload.file}` });
      setActiveAgentIdx(4);
      setVisitedNodes((prev) => Array.from(new Set([...prev, 3, 4])));
    } else if (
      innerEvent === "approval.requested" ||
      innerEvent === "agent.clarification_requested" ||
      innerEvent === "shadow.staged" ||
      innerEvent === "shadow.promoted_all"
    ) {
      if (innerEvent === "approval.requested") {
        setActiveEdge({ from: 4, to: 5, message: "Risk Gate: Human Authorization Required" });
        setActiveAgentIdx(5);
        setVisitedNodes((prev) => Array.from(new Set([...prev, 4, 5])));
      }
      apiFetch<{ active_workflow?: any }>("/api/v1/workflows/active")
        .then((res) => {
          const aw = res.active_workflow;
          if (!aw) return;
          if (new URLSearchParams(window.location.search).has("draft") ||
              new URLSearchParams(window.location.search).has("resume")) {
            if (aw.workflow_id !== workflow?.workflow_id) return;
          }
          setWorkflow(aw);
          setClarifyingPrompt(aw.status === "awaiting_input" ? aw.clarifying_prompt : null);
          if (aw.status === "awaiting_approval" && aw.pending_approval) {
            setStepResult({
              status: "awaiting_approval",
              pending_approval: aw.pending_approval,
              message: `Risk Gate: ${aw.pending_approval.description}`,
            });
          } else if (innerEvent === "shadow.promoted_all") {
            setWorkspaceTab("shadow");
          }
        })
        .catch(() => {});
    }
  }, [events]);

  const handleReset = () => {
    setRunError("");
    setPreview("");
    setAction("other");
    setClarifyingPrompt(null);
    setClarifyAnswer("");
    setWorkspaceTab("execution");
    setWorkflow(null);
    setReactOutput(null);
    setCollabOutput(null);
    setStepResult(null);
    setEditableDag([]);
    setActiveAgentIdx(-1);
    setActiveEdge(null);
    setVisitedNodes([]);
    setHandoffTrace([]);
  };

  const handlePreview = async () => {
    if (!goal.trim()) return;
    handleReset();
    setAction("preview");
    setLoading(true);
    setActiveAgentIdx(1);
    try {
      const response = await apiFetch<{plan:string}>("/api/v1/workflows/preview", {
        method:"POST", body:JSON.stringify({goal:goal.trim()}),
      });
      setPreview(response.plan);
    } catch (error) {
      setRunError(readError(error, "Unable to preview the plan."));
    } finally {
      setLoading(false);
    }
  };

  const handleLaunchFull = async () => {
    if (!goal.trim()) {
      toast.error("Please enter a goal for the agent team");
      return;
    }
    handleReset();
    setAction("run");
    setLoading(true);
    setReactOutput(null);
    setStepResult(null);
    setVisitedNodes([0, 1]);
    setHandoffTrace([{ from: 0, to: 1, message: "Planning your task" }]);
    setActiveEdge({ from: 0, to: 1, message: "Planning your task" });
    setActiveAgentIdx(1);
    setWorkspaceTab("execution");
    try {
      const created = await apiFetch<any>("/api/v1/workflows", {
        method: "POST",
        body: JSON.stringify({
          mode,
          goal: goal.trim(),
          project_id: activeProject?.id || null,
        }),
      });
      setWorkflow(created);

      const result = await apiFetch<any>(
        `/api/v1/workflows/${created.workflow_id}/run-react`,
        { method: "POST" }
      );
      setReactOutput(result);
      const ok = result.status !== "failed" && !!result.output?.trim();
      setWorkflow({...created, status: ok ? "completed" : "failed"});
      setActiveEdge(null);
      setActiveAgentIdx(0);
      if (!ok) setRunError(result.error || "No answer returned. Try a smaller task.");
    } catch (err: any) {
      setActiveEdge(null);
      setActiveAgentIdx(-1);
      setRunError(readError(err, "Backend unreachable on :8000"));
    } finally {
      setLoading(false);
    }
  };

  const handleDraftPlan = async () => {
    if (!goal.trim()) {
      toast.error("Please enter a goal for the Planner agent");
      return;
    }
    handleReset();
    setAction("template");
    setLoading(true);
    setReactOutput(null);
    setStepResult(null);
    setWorkspaceTab("execution");
    setActiveEdge({ from: 0, to: 1, message: "Writing the plan and checking risks" });
    setActiveAgentIdx(1);
    setVisitedNodes([0, 1]);
    try {
      const created = await apiFetch<any>("/api/v1/workflows", {
        method: "POST",
        body: JSON.stringify({
          mode,
          goal: goal.trim(),
          project_id: activeProject?.id || null,
        }),
      });
      setWorkflow(created);
      setActiveEdge(null);
      toast.success(`Plan ready. Review the steps below.`);
    } catch (err: any) {
      setRunError(readError(err, "Failed to generate draft plan"));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEditedPlan = async () => {
    if (!workflow?.workflow_id) return;
    try {
      const res = await apiFetch<any>(`/api/v1/workflows/${workflow.workflow_id}/plan`, {
        method: "PUT",
        body: JSON.stringify({ plan_dag: editableDag }),
      });
      setWorkflow((prev: any) => (prev ? { ...prev, plan_dag: res.plan_dag } : prev));
      toast.success("Draft Plan updated");
    } catch {
      toast.error("Failed to save edited plan");
    }
  };

  const handleRunCollaborative = async (injectBugOnce = false, simulateConflict = false) => {
    handleReset();
    setLoading(true);
    setReactOutput(null);
    setCollabOutput(null);
    setStepResult(null);
    setWorkspaceTab("execution");
    try {
      let targetWf;
      {
        if (!goal.trim()) {
          toast.error("Please enter a goal first");
          setLoading(false);
          return;
        }
        targetWf = await apiFetch<any>("/api/v1/workflows", {
          method: "POST",
          body: JSON.stringify({
            mode,
            goal: goal.trim(),
            project_id: activeProject?.id || null,
          }),
        });
        setWorkflow(targetWf);
      }

      const res = await apiFetch<any>(
        `/api/v1/workflows/${targetWf.workflow_id}/run-collaborative`,
        {
          method: "POST",
          body: JSON.stringify({
            inject_bug_once: injectBugOnce,
            simulate_conflict: simulateConflict,
          }),
        }
      );
      setCollabOutput(res);
      setWorkflow((prev: any) => (prev ? { ...prev, status: res.status } : prev));
      setActiveEdge(null);
      if (res.status === "awaiting_conflict_resolution") {
        setActiveAgentIdx(5);
        toast("Conflict escalated: choose Proposal A or Proposal B");
      } else {
        setActiveAgentIdx(7);
        toast.success(`8-Agent Collaboration finished (${res.retry_count || 0} retry cycles)`);
      }
    } catch (err: any) {
      setRunError(readError(err, "8-Agent collaboration failed"));
    } finally {
      setLoading(false);
    }
  };

  const handleResolveConflict = async (choice: "proposal_a" | "proposal_b") => {
    if (!workflow?.workflow_id) return;
    setLoading(true);
    try {
      const res = await apiFetch<any>(
        `/api/v1/workflows/${workflow.workflow_id}/resolve-conflict`,
        {
          method: "POST",
          body: JSON.stringify({
            chosen_proposal: choice,
            rationale: `Human operator selected ${choice}`,
          }),
        }
      );
      setWorkflow((prev: any) => (prev ? { ...prev, status: res.status || "completed" } : prev));
      setCollabOutput((prev: any) => (prev ? { ...prev, status: "completed" } : prev));
      setActiveAgentIdx(7);
      toast.success(`Resolved conflict via ${choice}`);
    } catch {
      toast.error("Conflict resolution failed");
    } finally {
      setLoading(false);
    }
  };

  const handleStepDAG = async () => {
    try {
      let targetWf = workflow;
      setRunError("");
      setLoading(true);
      if (!targetWf || targetWf.goal !== goal.trim() || targetWf.status === "completed" || targetWf.status === "stopped") {
        if (!goal.trim()) {
          toast.error("Enter a goal first");
          return;
        }
        targetWf = await apiFetch<any>("/api/v1/workflows", {
          method: "POST",
          body: JSON.stringify({ mode, goal: goal.trim() }),
        });
        setWorkflow(targetWf);
        setReactOutput(null);
        setCollabOutput(null);
        setVisitedNodes([0]);
        setHandoffTrace([]);
      }
      setLoading(true);
      setWorkspaceTab("execution");
      const res = await apiFetch<any>(`/api/v1/workflows/${targetWf.workflow_id}/step`, {
        method: "POST",
      });
      setStepResult(res);
      setWorkflow((prev: any) =>
        prev
          ? {
              ...prev,
              status: res.status ?? prev.status,
              current_step: res.current_step ?? prev.current_step,
            }
          : prev
      );
      const fromIdx = mapAgentRoleToIdx(res.latest_result?.sender || "supervisor");
      const toIdx = res.status === "awaiting_approval"
        ? 5
        : mapAgentRoleToIdx(res.latest_result?.recipient || "supervisor");
      const msg = res.status === "awaiting_approval"
        ? "Paused at Risk Gate — awaiting approval"
        : `Step ${res.current_step ?? 1} handoff completed`;
      setActiveEdge({ from: fromIdx, to: toIdx, message: msg });
      setActiveAgentIdx(toIdx);
      setVisitedNodes((prev) => Array.from(new Set([...prev, fromIdx, toIdx])));
      setHandoffTrace((prev) => [...prev.slice(-7), { from: fromIdx, to: toIdx, message: msg }]);

      if (res.status === "awaiting_approval") {
        toast.error("Paused at Risk Gate — Human Approval Required");
      } else {
        toast.success(`Step ${res.current_step ?? ""} of ${res.total_steps ?? ""} executed`);
      }
    } catch (err: any) {
      setRunError(readError(err, "Step execution failed"));
    } finally {
      setLoading(false);
    }
  };

  const handleApprovalDecision = async (decision: "approved" | "rejected") => {
    if (!workflow?.workflow_id) return;
    setLoading(true);
    try {
      const res = await apiFetch<any>(`/api/v1/approvals/${workflow.workflow_id}/decide`, {
        method: "POST",
        body: JSON.stringify({
          decision,
          reason: decision === "approved" ? "Approved by operator in console" : "Rejected at Risk Gate",
        }),
      });
      setStepResult(res);
      setWorkflow((prev: any) => (prev ? { ...prev, current_step: (prev.current_step || 0) + (decision==="approved"?1:0), status: res.status || decision } : prev));
      if (decision === "approved") {
        toast.success("Action approved — continuing execution");
      } else {
        toast.error("Action rejected — workflow halted");
      }
    } catch (err: any) {
      toast.error(err?.message || "Approval decision failed");
    } finally {
      setLoading(false);
    }
  };

  const handleKillSwitch = async (tier: "tier_1_pause" | "tier_2_freeze" | "tier_3_hard_stop") => {
    if (!workflow?.workflow_id) return;
    try {
      const res = await apiFetch<any>(`/api/v1/workflows/${workflow.workflow_id}/kill-switch`, {
        method: "POST",
        body: JSON.stringify({ tier }),
      });
      setLoading(false);
      setWorkflow((prev: any) => (prev ? { ...prev, status: res.status } : prev));
      if (tier === "tier_3_hard_stop") {
        setActiveAgentIdx(-1);
        toast.error(res.message || "Tier-3 Hard Stop & Shadow Rollback triggered");
      } else {
        toast(res.message || `Kill switch ${tier} activated`);
      }
    } catch {
      toast.error("Kill switch failed");
    }
  };

  const handleStop = async () => {
    if (!workflow?.workflow_id) return;
    try {
      await apiFetch(`/api/v1/workflows/${workflow.workflow_id}/stop`, {
        method: "POST",
        body: JSON.stringify({ reason: "Human operator triggered emergency stop" }),
      });
      setLoading(false);
      setActiveAgentIdx(-1);
      setWorkflow((prev: any) => (prev ? { ...prev, status: "stopped" } : prev));
      toast.error("Emergency stop triggered");
    } catch {
      toast.error("Stop signal failed");
    }
  };

  const handleWorkspaceFix = async () => {
    if (!goal.trim()) {
      toast.error("Describe the code fix or feature first");
      return;
    }
    handleReset();
    setLoading(true);
    setClarifyingPrompt(null);
    setActiveAgentIdx(3);
    try {
      const wf = await apiFetch<any>("/api/v1/workflows", {
        method: "POST",
        body: JSON.stringify({
          mode: "devops",
          goal: goal.trim(),
          project_id: activeProject?.id || null,
        }),
      });
      setWorkflow(wf);
      let fixRes;
      const controlUrl = process.env.NEXT_PUBLIC_CONTROL_PLANE_URL;
      if (controlUrl) {
        const queued = await fetch(`${controlUrl}/control/enqueue`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workflow_id: wf.workflow_id, operation: "workspace-fix" }),
        });
        if (!queued.ok) throw new Error(`Queue rejected the workflow (HTTP ${queued.status})`);
        const deadline = Date.now() + 90000;
        while (!fixRes && Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          const receipt = await apiFetch<any>(`/api/v1/workflows/${wf.workflow_id}/dispatch`);
          fixRes = receipt.result;
        }
        if (!fixRes) throw new Error("The queue has not returned a result yet. Check the workflow activity.");
      } else {
        fixRes = await apiFetch<any>(`/api/v1/workflows/${wf.workflow_id}/workspace-fix`, {
          method: "POST", body: JSON.stringify({ require_clarification: false }),
        });
      }
      setWorkflow((prev: any) => (prev ? { ...prev, status: fixRes.status } : prev));
      setStepResult(fixRes);
      if (fixRes.status === "awaiting_input") {
        setClarifyingPrompt(fixRes.clarifying_prompt);
        setActiveAgentIdx(1);
        toast("Agent needs clarifying input before patching");
      } else if (fixRes.status === "awaiting_approval") {
        setActiveAgentIdx(5);
        setWorkspaceTab("shadow");
        setStepResult({
          status: "awaiting_approval",
          pending_approval: fixRes.pending_approval,
          message: `Shadow fix staged for ${fixRes.target_file}. Review diff or Approve on /approvals with Live Camera.`,
        });
        toast.success(`Shadow patch staged for ${fixRes.target_file} — Approve in Risk Gate or Camera`);
      }
    } catch (err: any) {
      setRunError(readError(err, "Workspace fix failed"));
    } finally {
      setLoading(false);
    }
  };

  const handleProvideClarification = async (selectedFile?: string) => {
    const answerText = clarifyAnswer.trim() || (selectedFile ? `Fix ${selectedFile}` : "");
    if (!workflow?.workflow_id || !answerText) {
      toast.error("Enter a reply for the agent");
      return;
    }
    setLoading(true);
    try {
      const fixRes = await apiFetch<any>(`/api/v1/workflows/${workflow.workflow_id}/provide-input`, {
        method: "POST",
        body: JSON.stringify({ answer: answerText, selected_file: selectedFile || null }),
      });
      setClarifyingPrompt(null);
      setClarifyAnswer("");
      setWorkflow((prev: any) => (prev ? { ...prev, status: fixRes.status } : prev));
      setStepResult(fixRes);
      if (fixRes.status === "awaiting_approval") {
        setActiveAgentIdx(5);
        setWorkspaceTab("shadow");
        setStepResult({
          status: "awaiting_approval",
          pending_approval: fixRes.pending_approval,
          message: `Shadow patch staged for ${fixRes.target_file} — Approve in Shadow Tab or Live Camera.`,
        });
        toast.success(`Staged fix for ${fixRes.target_file} in Shadow Workspace`);
      }
    } catch (err: any) {
      setRunError(readError(err, "Clarification failed"));
    } finally {
      setLoading(false);
    }
  };

  const latestFormattedText = useMemo(() => {
    const payload = stepResult?.latest_result?.payload;
    return preview || displayValue(reactOutput?.output) || displayValue(collabOutput?.summary)
      || displayValue(payload?.findings) || displayValue(payload?.summary)
      || displayValue(payload) || displayValue(stepResult?.message || stepResult?.summary || stepResult?.output);
  }, [reactOutput, stepResult, collabOutput, preview]);

  const problem = runError || reactOutput?.error || stepResult?.error || collabOutput?.error;
  const hasResult = !!(reactOutput || stepResult || collabOutput);
  const files = reactOutput?.staged_files_count ?? collabOutput?.staged_files?.length ?? 0;
  const showSteps = workflow && action !== "run" && !reactOutput && !collabOutput;
  useEffect(() => {
    if (!loading && (preview || hasResult || problem || (workflow && action==="template"))) {
      document.getElementById("task-feedback")?.scrollIntoView({block:"start", behavior:"smooth"});
    }
  }, [loading, preview, hasResult, problem, action, workflow?.workflow_id]);

  const isGated = workflow?.status === "awaiting_approval";
  const isFinished = workflow?.status === "completed" && !problem;
  const isWorking = (loading || workflow?.status === "running") && !isGated && !isFinished;
  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              ORBII / WORKSPACE
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Workflows
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ProjectSelector onProjectChange={setActiveProject} />
            {workflow && (
              <button
                disabled={loading} onClick={handleReset}
                className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#585066] hover:text-[#1C1921] flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                New Run
              </button>
            )}
            <span
              className={`glass-pill px-3.5 py-1.5 rounded-full font-mono text-[11px] font-bold flex items-center gap-2 ${
                connected ? "text-emerald-700" : "text-[#585066]"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connected ? "bg-emerald-500 animate-ping" : "bg-slate-400"
                }`}
              />
              {connected ? "Live updates on" : "Connecting…"}
            </span>
          </div>
        </header>

        <AgentCrew
          working={isWorking}
          paused={isGated}
          finished={isFinished}
          active={activeAgentIdx}
          visited={visitedNodes}
          edge={activeEdge}
          trace={handoffTrace}
          status={workflow?.status}
          step={stepResult?.current_step}
          total={stepResult?.total_steps}
        />

        <section className="glass-card rounded-[28px] p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="goal" className="text-xl font-bold tracking-tight">What should the crew do?</label>


          </div>
          {mode === "it_admin" && <FileOrganizationDemo />}
          <GardenRecall goal={goal} />
          <div className="rounded-2xl bg-white border border-[#dcd1ee] focus-within:ring-2 focus-within:ring-violet-300">
            <textarea id="goal" value={goal} disabled={loading} onChange={e=>{setGoal(e.target.value);setPreview("")}}
              rows={3} className="w-full p-4 text-[15px] text-[#241939] outline-none resize-y"
              placeholder="Tell Orbii what you need, then add any details or text to work from." />
            <div className="flex gap-2 flex-wrap items-center px-4 pb-3 text-xs text-[#645477]">
              <span>Try a task</span>
              {[
                ["Draft an email", "Write a short email to my project supervisor requesting a meeting on Friday to review our prototype. Include a subject and a sign-off."],
                ["Create a checklist", "Make a five-item checklist for presenting a student software project. Include a backup plan for a failed internet connection."],
                ["Explain code", "Explain this Python function in plain English, give an example and handle empty inputs.\n\ndef average(values):\n    return sum(values) / len(values)"],
              ].map(([label,example])=><button key={label} disabled={loading} className="bg-[#f6f2ff] hover:bg-purple-100 rounded-full px-3 py-1.5 cursor-pointer font-medium"
                onClick={()=>{setGoal(example);setPreview(""); document.getElementById("goal")?.focus()}}>{label}</button>)}
            </div>
          </div>
          <div className="flex flex-wrap gap-3 items-center text-sm font-semibold">
            <button onClick={handleLaunchFull} disabled={loading || !goal.trim()}
              className="flex items-center gap-2 rounded-full bg-[#482985] text-white px-6 py-3 hover:bg-purple-800 disabled:opacity-60 cursor-pointer">
              {loading && action==="run" ? <Loader2 size={16} className="animate-spin"/> : <Play size={16}/>}
              {loading && action==="run" ? "Working…" : "Run task"}
            </button>
            <button data-coach="preview" onClick={handlePreview} disabled={loading || !goal.trim()}
              className="flex gap-2 items-center rounded-full px-5 py-3 text-[#492d79] bg-[#eee6fc] hover:bg-purple-100 disabled:opacity-60 cursor-pointer">
              <GitBranch size={16}/>{loading && action==="preview" ? "Planning…" : "Preview plan"}
            </button>
            <p className="text-xs font-normal text-[#655775]">Run for an answer, or preview the steps before doing any work.</p>
          </div>
          <details className="text-sm border-t border-purple-100 pt-3">
            <summary className="cursor-pointer font-semibold text-[#5e4089]">Project tools &amp; practice</summary>
            <div className="flex items-center gap-2 flex-wrap pt-3">
              <span>Step-by-step template</span>
            <select aria-label="Planning mode" value={mode} disabled={loading} onChange={e=>setMode(e.target.value)}
              className="rounded-full bg-[#eee7fb] text-purple-950 text-xs font-semibold px-4 py-2">
              {MODES.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
              <button disabled={!goal.trim() || loading} onClick={handleDraftPlan} className="text-purple-800 font-bold cursor-pointer">Open template →</button>
              <p className="w-full text-xs">Templates use preset steps for each role. Check each step before running it.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 pt-3">
              <button disabled={loading || !goal.trim()} onClick={handleWorkspaceFix} className="text-left rounded-2xl p-4 bg-white cursor-pointer hover:bg-purple-50 disabled:opacity-60">
                <b>Prepare a project fix</b><p>Describe a bug above. Review proposed file changes before applying them.</p>
              </button>
              <button disabled={loading || !goal.trim()} onClick={()=>handleRunCollaborative(true,false)} className="text-left rounded-2xl p-4 bg-white cursor-pointer hover:bg-purple-50 disabled:opacity-60">
                <b>Practice a test retry</b><p>Stages a sample Python file with an intentional error to show how retries work.</p>
              </button>
            </div>
          </details>
          <div className="flex flex-wrap items-center gap-3">
            {workflow && !isFinished && workflow.status !== "failed" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => handleKillSwitch("tier_1_pause")}
                  className="px-3.5 py-2 rounded-full bg-amber-100 text-amber-900 text-[11px] font-semibold hover:bg-amber-200 cursor-pointer"
                >
                  Pause
                </button>
                <button
                  onClick={() => handleKillSwitch("tier_2_freeze")}
                  className="px-3.5 py-2 rounded-full bg-orange-500 text-white text-[11px] font-semibold hover:bg-orange-600 cursor-pointer"
                >
                  Freeze Writes/Net
                </button>
                <button
                  onClick={() => handleKillSwitch("tier_3_hard_stop")}
                  className="bg-rose-600 text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-700 cursor-pointer"
                >
                  <StopCircle className="w-4 h-4" />
                  Hard Stop + Rollback
                </button>
              </div>
            )}
          </div>
        </section>
        <div id="task-feedback" className="scroll-mt-5 space-y-5">
        {problem && <div role="alert" className="rounded-2xl p-4 bg-rose-50 text-rose-900 break-words"><b>Task incomplete</b><p>{String(problem)}</p></div>}

        {/* Interactive Agent Clarifying Input Card (Slice B) */}
        {workflow?.status === "awaiting_input" && clarifyingPrompt && (
          <div className="rounded-[24px] bg-amber-50 border border-amber-300 p-5 space-y-3 shadow-sm">
            <div className="text-xs font-mono font-bold text-amber-900">
              AGENT CLARIFICATION NEEDED ({activeProject?.name || "Active Project"})
            </div>
            <p className="text-sm font-medium text-[#1C1921]">{clarifyingPrompt.question}</p>
            {Array.isArray(clarifyingPrompt.candidate_files) && clarifyingPrompt.candidate_files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {clarifyingPrompt.candidate_files.map((fname: string) => (
                  <button
                    key={fname}
                    type="button"
                    onClick={() => handleProvideClarification(fname)}
                    className="px-3 py-1 rounded-full bg-white border border-amber-300 text-xs font-mono text-[#1C1921] hover:bg-amber-100 cursor-pointer"
                  >
                    Fix {fname}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                value={clarifyAnswer}
                onChange={(e) => setClarifyAnswer(e.target.value)}
                placeholder="Type clarification / constraints for CodingAgent..."
                className="flex-1 rounded-full bg-white border border-amber-300 px-4 py-2 text-xs text-[#1C1921] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleProvideClarification()}
                disabled={loading}
                className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Submit &amp; Resume
              </button>
            </div>
          </div>
        )}

        {/* Side-by-Side Conflict Resolution Card (Proposal A vs Proposal B) */}
        <AnimatePresence>
          {workflow?.status === "awaiting_conflict_resolution" && collabOutput?.conflict && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-[24px] bg-purple-50 border border-purple-300 p-5 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-purple-950">
                  Agent Conflict Escalation — Human Verdict Required
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-200 text-purple-900 font-mono text-[10px] font-bold">
                  TYPED PROPOSAL PROTOCOL
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white p-4 border border-emerald-200 space-y-2">
                  <div className="text-xs font-bold text-emerald-900">
                    {collabOutput.conflict.proposal_a?.title}
                  </div>
                  <p className="text-xs text-[#585066]">
                    {collabOutput.conflict.proposal_a?.rationale}
                  </p>
                  <button
                    onClick={() => handleResolveConflict("proposal_a")}
                    className="bg-emerald-600 text-white px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                  >
                    Accept Coding Proposal (A)
                  </button>
                </div>
                <div className="rounded-2xl bg-white p-4 border border-amber-200 space-y-2">
                  <div className="text-xs font-bold text-amber-900">
                    {collabOutput.conflict.proposal_b?.title}
                  </div>
                  <p className="text-xs text-[#585066]">
                    {collabOutput.conflict.proposal_b?.rationale}
                  </p>
                  <button
                    onClick={() => handleResolveConflict("proposal_b")}
                    className="bg-amber-600 text-white px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                  >
                    Accept Security Proposal (B)
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Human-in-the-Loop Risk Gate Banner (active when step pauses at risky action) */}
        <AnimatePresence>
          {workflow?.status === "awaiting_approval" && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-[24px] bg-amber-50 border border-amber-300 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-amber-950">
                    Risk Gate Triggered — Human Authorization Required
                  </h3>
                  <p className="text-xs text-amber-800 mt-1">
                    {stepResult?.pending_approval?.description ||
                      "A high-impact write or external action is paused awaiting your sign-off."}
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-amber-900 bg-white/70 rounded-xl p-2.5 border border-amber-200">
                    <div><strong>What changes:</strong> {stepResult?.pending_approval?.risk_level || "write"} operation in workspace</div>
                    <div><strong>Reversible:</strong> Yes (Shadow Copy-on-Write checkpoint)</div>
                    <div><strong>Blast scope:</strong> Target sandbox + audit ledger</div>
                    <div><strong>If it fails:</strong> Rolls back to pre-step checkpoint</div>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleApprovalDecision("approved")}
                  disabled={loading}
                  className="bg-emerald-600 text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-700 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Approve Step
                </button>
                <button
                  onClick={() => handleApprovalDecision("rejected")}
                  disabled={loading}
                  className="bg-rose-600 text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-700 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Reject
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3. Workspace Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: "execution", label: "Result & steps" },
            { id: "shadow", label: "File changes" },
            { id: "docs", label: "Reference documents" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setWorkspaceTab(tab.id as any)}
              className={`px-5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                workspaceTab === tab.id
                  ? "bg-[#1C1921] text-white"
                  : "glass-pill text-[#585066] hover:bg-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 4. Tab Content */}
        {workspaceTab === "execution" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Execution Plan DAG */}
            {showSteps && <div className="lg:col-span-5 lg:order-last glass-card rounded-[28px] p-5 min-w-0">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-mono font-bold text-[#585066] uppercase tracking-wider flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-purple-600" />
                  Task plan · {editableDag.length} {editableDag.length===1?"step":"steps"}
                </h2>
                {workflow?.workflow_id && (
                  <div className="flex items-center gap-2">
                    {workflow.status === "planned" && editableDag.length > 0 && (
                      <button
                        onClick={handleSaveEditedPlan}
                        className="px-2.5 py-1 rounded-full bg-[#EBE4F7] hover:bg-purple-200 text-[10px] font-mono font-bold text-purple-900 cursor-pointer"
                      >
                        Save Edited Plan
                      </button>
                    )}
                  </div>
                )}
              </div>

              {["planned","executing","paused","frozen"].includes(workflow.status) && !!editableDag.length && !loading && <div className="mb-4 text-sm">
                <p className="mb-2">Edit the steps below and save any changes before continuing.</p>
                <button className="rounded-full bg-[#492777] text-white px-4 py-2 disabled:opacity-50 cursor-pointer" disabled={JSON.stringify(editableDag)!==JSON.stringify(workflow.plan_dag) || goal.trim()!==workflow.goal}
                  onClick={handleStepDAG}>Run step {(workflow.current_step || 0)+1}</button>
                {goal.trim()!==workflow.goal && <p>The task changed. Preview a new plan first.</p>}
              </div>}
              {!editableDag.length ? (
                <div className="text-sm text-[#585066] py-12 text-center border border-dashed border-[#C7B5E2] rounded-2xl">
                  No steps were returned for this task.
                </div>
              ) : (
                <div className="space-y-3">
                  {editableDag.map((step: any, i: number) => {
                    const currentStepNum = workflow.current_step ?? 0;
                    const isCompleted =
                      i + 1 <= currentStepNum;
                    const isCurrentStep =
                      !isCompleted &&
                      workflow.status === "awaiting_approval" &&
                      i + 1 === currentStepNum + 1;

                    return (
                      <div
                        key={step.step_number || step.step || i}
                        data-spatial-draggable="true"
                        data-spatial-id={String(step.step_number || step.step || i)}
                        data-spatial-type="dag_step"
                        data-spatial-label={`Step ${step.step_number || step.step || i + 1}: ${step.assigned_agent}`}
                        className={`p-4 rounded-2xl border transition-all ${
                          isCompleted
                            ? "bg-emerald-50/70 border-emerald-200"
                            : isCurrentStep
                            ? "bg-amber-50/80 border-amber-300"
                            : "bg-white/80 border-[#C7B5E2]/40"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-[11px] font-bold text-[#1C1921] flex items-center gap-1.5">
                            {isCompleted ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            ) : isCurrentStep ? (
                              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                            ) : null}
                            STEP {step.step_number || step.step || i + 1} · {step.assigned_agent}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                              step.operation === "write" || step.risk_level === "write" || step.risk_level === "destructive"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-purple-100 text-purple-700"
                            }`}
                          >
                            {step.operation || step.risk_level || "read"}
                          </span>
                        </div>
                        {workflow?.status === "planned" ? (
                          <input
                            value={step.description || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              setEditableDag((prev) =>
                                prev.map((s, idx) => (idx === i ? { ...s, description: val } : s))
                              );
                            }}
                            className="w-full mt-1 px-2.5 py-1 rounded-lg bg-white border border-[#C7B5E2]/60 text-xs text-[#1C1921] focus:outline-none"
                          />
                        ) : (
                          <p className="text-xs text-[#585066]">{step.description}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>}
            {(preview || workflow || loading || hasResult) && <section aria-label="Task result" className={`min-w-0 glass-card rounded-[28px] p-5 sm:p-6 space-y-4 ${showSteps?"lg:col-span-7":"lg:col-span-12"}`}>
              <div className="flex flex-wrap gap-3 justify-between items-center">
                <h2 className="text-lg font-bold tracking-tight flex items-center gap-2"><FileText size={19} className="text-purple-600"/>{preview ? "Suggested plan" : collabOutput ? "Practice result" : "Your result"}</h2>
                {latestFormattedText && <button className="cursor-pointer text-xs rounded-full bg-purple-100 text-purple-950 px-4 py-2 font-semibold" onClick={async()=>{
                  try {await navigator.clipboard.writeText(latestFormattedText);toast.success("Copied")}
                  catch {toast.error("Select the answer and copy it manually.")}
                }}>Copy answer</button>}
              </div>
              {preview && <p className="text-sm text-purple-900">No actions taken. Run task uses your original request. Add any changes there first.</p>}
              {workflow?.goal && <p className="text-sm text-[#67567a] whitespace-pre-wrap break-words max-h-28 overflow-auto">{workflow.goal}</p>}
              {loading ? <div role="status" className="flex items-center gap-3 text-purple-900 bg-purple-50 rounded-2xl p-4"><Loader2 size={18} className="animate-spin shrink-0"/>{activeEdge?.message || "Working on your task…"}</div>
              : latestFormattedText ? <div className="rounded-2xl bg-white p-5 border border-purple-100 [overflow-wrap:anywhere] overflow-x-auto"><FormattedMarkdownBlock text={latestFormattedText}/></div>
              : !problem && <p className="rounded-2xl bg-[#f1ebff] p-4 text-sm text-purple-950">
                {isGated ? "Waiting for your decision above." : workflow?.status==="planned" ? "Plan ready. Review the steps and run the first one when you’re ready." : workflow?.status==="awaiting_input" ? "Answer the question above to continue." : "No answer was saved for this task."}</p>}
              {files>0 && <button className="text-sm text-purple-800 font-semibold cursor-pointer" onClick={()=>setWorkspaceTab("shadow")}>Review file changes ({files}) →</button>}
              {hasResult && <details className="text-xs text-[#67567a]">
                <summary className="font-semibold cursor-pointer">Technical details</summary>
                <pre className="mt-3 p-4 rounded-xl bg-[#211833] text-white max-h-80 overflow-auto whitespace-pre-wrap">{JSON.stringify(reactOutput || collabOutput || stepResult,null,2)}</pre>
              </details>}
            </section>}
          </div>
        ) : (
          <ShadowAndDocsPanel
            activeTab={workspaceTab === "shadow" ? "shadow" : "docs"}
            latestOutput={latestFormattedText}
            workflowId={workflow?.workflow_id}
            projectId={activeProject?.id}
          />
        )}
        </div>
      </div>
    </div>
  );
}
