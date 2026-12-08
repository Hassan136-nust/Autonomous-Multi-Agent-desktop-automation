"use client";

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

interface SwarmNode {
  id: string;
  label: string;
  role: string;
  avatar: string;
  color: string;
  /** Percentage coordinates (0-100) inside the SVG/HTML topology canvas */
  x: number;
  y: number;
}

const SWARM_NODES: SwarmNode[] = [
  {
    id: "supervisor",
    label: "Supervisor",
    role: "Orchestrates goal decomposition, retries & conflict verdicts",
    avatar: "/robot.png",
    color: "#A855F7",
    x: 11,
    y: 50,
  },
  {
    id: "planner",
    label: "Planner",
    role: "Builds editable multi-step DAG & assigns risk levels",
    avatar: "/agents/agent-supervisor.jpg",
    color: "#6366F1",
    x: 28,
    y: 23,
  },
  {
    id: "research",
    label: "Research",
    role: "Queries repo files, Tavily search & pgvector RAG",
    avatar: "/agents/agent-researcher.jpg",
    color: "#0EA5E9",
    x: 28,
    y: 77,
  },
  {
    id: "coding",
    label: "Coding",
    role: "Writes patches exclusively inside CoW Shadow Workspace",
    avatar: "/agents/agent-worker.jpg",
    color: "#10B981",
    x: 49,
    y: 23,
  },
  {
    id: "testing",
    label: "Testing",
    role: "Runs allow-listed checks & triggers Coding retry on ERROR_REPORT",
    avatar: "/agents/agent-validator.jpg",
    color: "#EC4899",
    x: 49,
    y: 77,
  },
  {
    id: "security",
    label: "Security",
    role: "Audits Shadow diffs, AST commands & raises PROPOSAL conflicts",
    avatar: "/agents/agent-security.jpg",
    color: "#F59E0B",
    x: 69,
    y: 23,
  },
  {
    id: "execution",
    label: "Execution",
    role: "Promotes approved Shadow diffs & runs gated actions",
    avatar: "/agents/agent-risk.jpg",
    color: "#14B8A6",
    x: 69,
    y: 77,
  },
  {
    id: "verification",
    label: "Verification",
    role: "Compares outcomes vs goal & compiles final VERDICT report",
    avatar: "/robot.png",
    color: "#8B5CF6",
    x: 89,
    y: 50,
  },
];

const SWARM_EDGES: Array<[number, number]> = [
  [0, 1], // Supervisor -> Planner
  [0, 2], // Supervisor -> Research
  [1, 3], // Planner -> Coding
  [2, 3], // Research -> Coding
  [3, 4], // Coding <-> Testing (retry loop)
  [4, 5], // Testing -> Security
  [3, 5], // Coding <-> Security (conflict check)
  [5, 6], // Security -> Execution
  [6, 7], // Execution -> Verification
  [7, 0], // Verification -> Supervisor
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

export default function WorkflowsPage() {
  const [mode, setMode] = useState("chief_of_staff");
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
  const [selectedNodeIdx, setSelectedNodeIdx] = useState<number>(0);
  const [outputView, setOutputView] = useState<"formatted" | "raw">("formatted");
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
    const syncActive = async () => {
      try {
        const res = await apiFetch<{ active_workflow?: any }>("/api/v1/workflows/active");
        const aw = res.active_workflow;
        if (!aw) return;
        if (!workflow || workflow.workflow_id === aw.workflow_id || aw.status === "awaiting_input" || aw.status === "awaiting_approval") {
          setWorkflow(aw);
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
        // Offline fallback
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

  const handleLaunchFull = async () => {
    if (!goal.trim()) {
      toast.error("Please enter a goal for the agent team");
      return;
    }
    setLoading(true);
    setReactOutput(null);
    setStepResult(null);
    setVisitedNodes([0, 1]);
    setHandoffTrace([{ from: 0, to: 1, message: "Decomposing objective & planning" }]);
    setActiveEdge({ from: 0, to: 1, message: "Decomposing objective & planning" });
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
      setWorkflow((prev: any) =>
        prev ? { ...prev, status: "completed", current_step: prev.total_steps } : prev
      );
      setActiveEdge(null);
      setActiveAgentIdx(0);
      setVisitedNodes((prev) => Array.from(new Set([...prev, 0, 1, 4, 5])));
      toast.success("Swarm execution completed");
    } catch (err: any) {
      setActiveEdge(null);
      setActiveAgentIdx(-1);
      toast.error(err?.message || "Backend unreachable on :8000");
    } finally {
      setLoading(false);
    }
  };

  const handleDraftPlan = async () => {
    if (!goal.trim()) {
      toast.error("Please enter a goal for the Planner agent");
      return;
    }
    setLoading(true);
    setReactOutput(null);
    setStepResult(null);
    setWorkspaceTab("execution");
    setActiveEdge({ from: 0, to: 1, message: "Planner generating draft DAG & risk tags" });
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
      toast.success(`Draft Plan Ready (${created.total_steps} steps) — review DAG before running`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to generate draft plan");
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
    setLoading(true);
    setReactOutput(null);
    setCollabOutput(null);
    setStepResult(null);
    setWorkspaceTab("execution");
    try {
      let targetWf = workflow;
      if (!targetWf || (goal.trim() && targetWf.goal !== goal.trim())) {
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
      toast.error(err?.message || "8-Agent collaboration failed");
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
      toast.error(err?.message || "Step execution failed");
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
      setStepResult((prev: any) => ({ ...(prev || {}), ...res, status: res.status || decision }));
      setWorkflow((prev: any) => (prev ? { ...prev, status: res.status || decision } : prev));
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
      toast.error(err?.message || "Workspace fix failed");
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
      toast.error(err?.message || "Clarification failed");
    } finally {
      setLoading(false);
    }
  };

  const latestFormattedText = useMemo(() => {
    if (reactOutput?.output) return String(reactOutput.output);
    const findings = stepResult?.latest_result?.payload?.findings;
    if (Array.isArray(findings) && findings.length > 0) {
      return findings.join("\n\n");
    }
    return "";
  }, [reactOutput, stepResult]);

  const selectedNode = SWARM_NODES[selectedNodeIdx] ?? SWARM_NODES[0];

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              LIVE MULTI-AGENT ORCHESTRATOR
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Command &amp; Execution Console
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ProjectSelector onProjectChange={setActiveProject} />
            {workflow && (
              <button
                onClick={handleReset}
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
              {connected ? "REAL-TIME BUS CONNECTED" : "CONNECTING BUS..."}
            </span>
          </div>
        </header>

        {/* 1. Connected Circular Swarm Topology */}
        <div className="rounded-[30px] bg-[#161224] text-white p-6 shadow-2xl border border-white/15 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 font-mono text-[11px]">
            <span className="text-purple-300 font-bold flex items-center gap-2">
              <Activity className={`w-4 h-4 ${loading ? "animate-pulse text-emerald-400" : ""}`} />
              INTER-AGENT SWARM TOPOLOGY
            </span>
            <span className="px-3 py-1 rounded-full bg-white/10 text-white/80">
              {loading
                ? `TRANSMITTING: ${SWARM_NODES[Math.max(0, activeAgentIdx)]?.label.toUpperCase()}`
                : workflow?.status === "awaiting_approval"
                ? "PAUSED · RISK GATE APPROVAL"
                : reactOutput || workflow?.status === "completed"
                ? "SWARM EXECUTION COMPLETE"
                : stepResult
                ? `STEP ${stepResult.current_step ?? 1}/${stepResult.total_steps ?? 3} · ${String(stepResult.status || "ACTIVE").toUpperCase()}`
                : "IDLE · READY FOR GOAL"}
            </span>
          </div>

          {/* Interactive Connected Circle Graph */}
          <div
            className="relative w-full h-[300px] sm:h-[320px] rounded-2xl border border-white/10 overflow-hidden"
            style={{
              backgroundImage:
                "radial-gradient(rgba(199, 181, 226, 0.14) 1px, transparent 1px)",
              backgroundSize: "22px 22px",
            }}
          >
            {/* SVG Connections & Traveling Signal Packets */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <defs>
                <filter id="swarmGlow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="0.9" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {SWARM_EDGES.map(([fromIdx, toIdx]) => {
                const a = SWARM_NODES[fromIdx];
                const b = SWARM_NODES[toIdx];
                const isPathLit =
                  visitedNodes.includes(fromIdx) && visitedNodes.includes(toIdx);

                return (
                  <line
                    key={`${a.id}-${b.id}`}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={isPathLit ? "rgba(16, 185, 129, 0.4)" : "rgba(255,255,255,0.14)"}
                    strokeWidth="0.35"
                    strokeDasharray="1.2 1.2"
                  />
                );
              })}

              {/* Real Active Directional Handoff Edge + Traveling Signal Packet */}
              {activeEdge && (() => {
                const fromNode = SWARM_NODES[activeEdge.from];
                const toNode = SWARM_NODES[activeEdge.to];
                if (!fromNode || !toNode || activeEdge.from === activeEdge.to) return null;
                return (
                  <g key={`active-${activeEdge.from}-${activeEdge.to}-${handoffTrace.length}`}>
                    <line
                      x1={fromNode.x}
                      y1={fromNode.y}
                      x2={toNode.x}
                      y2={toNode.y}
                      stroke={toNode.color}
                      strokeWidth="0.8"
                    />
                    <motion.circle
                      r="1.3"
                      fill={toNode.color}
                      filter="url(#swarmGlow)"
                      initial={{ cx: fromNode.x, cy: fromNode.y, opacity: 0.95 }}
                      animate={{ cx: toNode.x, cy: toNode.y, opacity: [0.6, 1, 0.9] }}
                      transition={{ duration: 0.85, ease: "easeInOut", repeat: Infinity }}
                    />
                  </g>
                );
              })()}
            </svg>

            {/* Circular Agent Nodes */}
            {SWARM_NODES.map((node, idx) => {
              const isCurrent = (loading || Boolean(activeEdge)) && activeAgentIdx === idx;
              const isPausedGate = workflow?.status === "awaiting_approval" && idx === 5;
              const isDone =
                !isCurrent &&
                !isPausedGate &&
                visitedNodes.includes(idx);
              const isSelected = selectedNodeIdx === idx;

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeIdx(idx)}
                  style={{ left: `${node.x}%`, top: `${node.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer focus:outline-none"
                >
                  <motion.div
                    animate={{
                      scale: isCurrent || isPausedGate ? 1.14 : isSelected ? 1.06 : 1,
                    }}
                    transition={{ type: "spring", stiffness: 260, damping: 20 }}
                    className="relative"
                  >
                    {/* Pulse aura for active node */}
                    {(isCurrent || isPausedGate) && (
                      <motion.span
                        animate={{ scale: [1, 1.45], opacity: [0.65, 0] }}
                        transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
                        className="absolute inset-0 rounded-full pointer-events-none"
                        style={{
                          border: `2px solid ${isPausedGate ? "#F59E0B" : node.color}`,
                        }}
                      />
                    )}

                    {/* Rotating orbital ring */}
                    {isCurrent && (
                      <span
                        className="absolute -inset-1.5 rounded-full border-2 border-dashed animate-spin pointer-events-none"
                        style={{ borderColor: node.color, animationDuration: "5s" }}
                      />
                    )}

                    {/* Circular Avatar */}
                    <div
                      className="w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden bg-white transition-all"
                      style={{
                        borderWidth: "3px",
                        borderStyle: "solid",
                        borderColor: isPausedGate
                          ? "#F59E0B"
                          : isCurrent
                          ? node.color
                          : isDone
                          ? "#10B981"
                          : isSelected
                          ? "#C7B5E2"
                          : "rgba(255,255,255,0.4)",
                        boxShadow: isCurrent
                          ? `0 0 24px ${node.color}88`
                          : isDone
                          ? "0 0 14px rgba(16,185,129,0.4)"
                          : "0 4px 12px rgba(0,0,0,0.4)",
                      }}
                    >
                      <img
                        src={node.avatar}
                        alt={node.label}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  </motion.div>

                  {/* Node Label & Live State */}
                  <div className="mt-1.5 px-2.5 py-0.5 rounded-full bg-[#161224]/90 border border-white/15 backdrop-blur-sm flex items-center gap-1.5 shadow">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: isPausedGate
                          ? "#F59E0B"
                          : isCurrent
                          ? node.color
                          : isDone
                          ? "#10B981"
                          : "rgba(255,255,255,0.35)",
                      }}
                    />
                    <span className="text-[11px] font-semibold text-white whitespace-nowrap">
                      {node.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Communication & Selected Agent Strip */}
          <div className="mt-3 flex flex-col gap-2 px-4 py-2.5 rounded-2xl bg-white/5 border border-white/10 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeEdge ? SWARM_NODES[activeEdge.to]?.color : selectedNode.color }}
                />
                {activeEdge ? (
                  <span className="text-white/90">
                    <strong className="text-white">
                      {SWARM_NODES[activeEdge.from]?.label} → {SWARM_NODES[activeEdge.to]?.label}:
                    </strong>{" "}
                    {activeEdge.message}
                  </span>
                ) : (
                  <>
                    <span className="font-bold text-white">{selectedNode.label}:</span>
                    <span className="text-white/75">{selectedNode.role}</span>
                  </>
                )}
              </div>
              <span className="font-mono text-[10px] text-white/50">
                Click any node to inspect role
              </span>
            </div>

            {handoffTrace.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-white/10 font-mono text-[10px] text-white/70">
                <span className="text-purple-300 font-bold mr-1">TRACE:</span>
                {handoffTrace.map((h, i) => (
                  <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10">
                    {SWARM_NODES[h.from]?.label} → {SWARM_NODES[h.to]?.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 2. Command Input Bar */}
        <div className="glass-card rounded-[28px] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    mode === m.id
                      ? "bg-[#1C1921] text-white"
                      : "bg-[#EBE4F7] text-[#1C1921] hover:bg-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                "Research latest AI agent safety benchmarks",
                "Audit system configuration for security risks",
              ].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setGoal(preset)}
                  className="px-2.5 py-1 rounded-full bg-white/80 hover:bg-white text-[10px] font-mono text-[#585066] border border-[#C7B5E2]/40 cursor-pointer"
                >
                  + {preset.slice(0, 32)}...
                </button>
              ))}
            </div>
          </div>

          {mode === "it_admin" && <FileOrganizationDemo />}
          <textarea
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            rows={2}
            className="w-full rounded-2xl bg-white/85 border border-[#C7B5E2]/60 p-4 text-sm text-[#1C1921] focus:outline-none focus:ring-2 focus:ring-purple-400"
            placeholder="Describe the task you want the multi-agent team to plan, verify, and execute..."
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleLaunchFull}
              disabled={loading}
              className="bg-[#1C1921] text-white px-6 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-[#312B3B] disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {loading ? "Executing Live Swarm..." : "Launch & Execute Swarm"}
            </button>

            <button
              onClick={handleWorkspaceFix}
              disabled={loading}
              className="bg-[#583996] text-white px-5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-[#472D7A] disabled:opacity-50 cursor-pointer"
            >
              <GitBranch className="w-4 h-4" />
              Fix Opened Project (Shadow)
            </button>

            <button
              onClick={() => handleRunCollaborative(true, false)}
              disabled={loading}
              className="bg-purple-700 text-white px-5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-purple-800 disabled:opacity-50 cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              8-Agent Coding/Test Loop
            </button>

            <button
              onClick={handleDraftPlan}
              disabled={loading}
              className="glass-pill px-5 py-2.5 rounded-full text-xs font-semibold text-[#1C1921] flex items-center gap-2 hover:bg-white disabled:opacity-50 cursor-pointer"
            >
              <GitBranch className="w-4 h-4 text-purple-700" />
              Draft Plan Only
            </button>

            <button
              onClick={handleStepDAG}
              disabled={loading}
              className="glass-pill px-5 py-2.5 rounded-full text-xs font-semibold text-[#1C1921] flex items-center gap-2 hover:bg-white disabled:opacity-50 cursor-pointer"
            >
              <StepForward className="w-4 h-4" />
              Step-by-Step Risk Gate
            </button>

            {workflow && (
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
        </div>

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
            { id: "execution", label: "Live Output & DAG" },
            { id: "shadow", label: "Shadow Workspace Diffs" },
            { id: "docs", label: "Knowledge Base (RAG)" },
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Execution Plan DAG */}
            <div className="lg:col-span-5 glass-card rounded-[28px] p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-mono font-bold text-[#585066] uppercase tracking-wider flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-purple-600" />
                  Execution DAG ({workflow?.plan_dag?.length || 0} steps)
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
                    <span className="font-mono text-[10px] text-[#585066]">
                      ID: {workflow.workflow_id.slice(0, 8)}
                    </span>
                  </div>
                )}
              </div>

              {!editableDag.length ? (
                <div className="text-sm text-[#585066] py-12 text-center border border-dashed border-[#C7B5E2] rounded-2xl">
                  Launch a swarm or click Draft Plan Only to review and edit the execution DAG.
                </div>
              ) : (
                <div className="space-y-3">
                  {editableDag.map((step: any, i: number) => {
                    const currentStepNum = workflow.current_step ?? 0;
                    const isCompleted =
                      workflow.status === "completed" || i + 1 <= currentStepNum;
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
            </div>

            {/* Right: Formatted Executive Result Brief */}
            <div className="lg:col-span-7 glass-card rounded-[28px] p-6 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-purple-600" />
                  <h2 className="text-xs font-mono font-bold text-[#585066] uppercase tracking-wider">
                    Agent Intelligence &amp; Results
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {latestFormattedText && (
                    <button
                      onClick={() => setWorkspaceTab("shadow")}
                      className="px-3 py-1 rounded-full bg-[#EBE4F7] hover:bg-purple-200 text-[11px] font-semibold text-[#583996] cursor-pointer"
                    >
                      Stage to Shadow
                    </button>
                  )}
                  <div className="flex rounded-full bg-[#EBE4F7] p-0.5">
                    <button
                      onClick={() => setOutputView("formatted")}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        outputView === "formatted"
                          ? "bg-[#1C1921] text-white"
                          : "text-[#585066]"
                      }`}
                    >
                      Formatted
                    </button>
                    <button
                      onClick={() => setOutputView("raw")}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                        outputView === "raw"
                          ? "bg-[#1C1921] text-white"
                          : "text-[#585066]"
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      Telemetry
                    </button>
                  </div>
                </div>
              </div>

              {outputView === "raw" ? (
                <div className="rounded-2xl bg-[#161224] text-emerald-300 p-4 font-mono text-xs h-[340px] overflow-y-auto space-y-3">
                  {events.slice(0, 10).map((ev, i) => (
                    <div key={i} className="text-purple-300 border-b border-white/10 pb-1">
                      [{ev.timestamp || new Date().toLocaleTimeString()}] {ev.event}
                    </div>
                  ))}
                  {(reactOutput || stepResult) ? (
                    <pre className="whitespace-pre-wrap text-white/90 leading-relaxed">
                      {JSON.stringify(reactOutput || stepResult, null, 2)}
                    </pre>
                  ) : (
                    <p className="text-white/40">No telemetry recorded yet.</p>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-white/85 border border-[#C7B5E2]/45 p-5 min-h-[360px] max-h-[560px] overflow-y-auto overflow-x-hidden space-y-4">
                  {loading && !reactOutput && !stepResult && (
                    <div className="flex flex-col items-center justify-center py-14 text-center gap-3">
                      <Loader2 className="w-7 h-7 animate-spin text-purple-600" />
                      <p className="text-sm font-medium text-[#1C1921]">
                        Agents are collaborating &amp; verifying tools...
                      </p>
                      <p className="text-xs text-[#585066]">
                        Currently active: {SWARM_NODES[Math.max(0, activeAgentIdx)]?.label}
                      </p>
                    </div>
                  )}

                  {!loading && !reactOutput && !collabOutput && !stepResult && (
                    <div className="flex flex-col items-center justify-center py-14 text-center text-[#585066] text-sm">
                      Enter a goal above and click <strong>Launch &amp; Execute Swarm</strong>, <strong>8-Agent Coding/Test Loop</strong> (with automatic retry &amp; Shadow diff), or <strong>Draft Plan Only</strong>.
                    </div>
                  )}

                  {/* 8-Agent Collaboration & Testing Retry Output */}
                  {collabOutput && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#C7B5E2]/35">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                          Status: {collabOutput.status}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-mono font-bold">
                          Retry Cycles: {collabOutput.retry_count ?? 0}
                        </span>
                        <button
                          onClick={() => setWorkspaceTab("shadow")}
                          className="px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-mono font-bold cursor-pointer"
                        >
                          {collabOutput.staged_files?.length || 1} Staged in Shadow → Review
                        </button>
                      </div>

                      {Array.isArray(collabOutput.retry_history) && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-mono font-bold text-[#585066]">
                            CODING ↔ TESTING RETRY LOG
                          </div>
                          {collabOutput.retry_history.map((r: any) => (
                            <div
                              key={r.attempt}
                              className={`p-3 rounded-xl border text-xs font-mono ${
                                r.passed
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                                  : "bg-rose-50 border-rose-200 text-rose-900"
                              }`}
                            >
                              Attempt #{r.attempt}: {r.passed ? "PASSED" : `FAILED (${(r.errors || []).join("; ")})`}
                            </div>
                          ))}
                        </div>
                      )}

                      {Array.isArray(collabOutput.messages) && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-mono font-bold text-[#585066]">
                            TYPED MESSAGE ENVELOPES ({collabOutput.messages.length})
                          </div>
                          {collabOutput.messages.map((m: any, idx: number) => (
                            <div
                              key={m.message_id || idx}
                              className="p-2.5 rounded-xl bg-[#F5F2FA] border border-[#C7B5E2]/40 text-xs flex flex-wrap items-center justify-between gap-2"
                            >
                              <span className="font-mono font-bold text-[#1C1921]">
                                [{m.message_type}] {m.sender} → {m.recipient}
                              </span>
                              <span className="text-[#585066]">
                                {m.payload?.summary || "Delivered"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Full ReAct Formatted Output */}
                  {reactOutput && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#C7B5E2]/35">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified Output
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#EBE4F7] text-[#583996] text-[11px] font-mono font-semibold">
                          {reactOutput.iterations ?? 1} Reasoning Loops
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#EBE4F7] text-[#583996] text-[11px] font-mono font-semibold">
                          {reactOutput.tool_calls_executed ?? 0} Tool Calls
                        </span>
                        {reactOutput.cost_budget && (
                          <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-900 text-[11px] font-mono font-semibold">
                            Budget: {reactOutput.cost_budget.used_tokens}/{reactOutput.cost_budget.max_tokens} tok ({reactOutput.cost_budget.utilization_pct}%)
                          </span>
                        )}
                        {(reactOutput.staged_files_count ?? 0) > 0 && (
                          <button
                            onClick={() => setWorkspaceTab("shadow")}
                            className="px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-mono font-bold cursor-pointer"
                          >
                            {reactOutput.staged_files_count} Shadow Diff(s) Ready → Review
                          </button>
                        )}
                      </div>
                      <FormattedMarkdownBlock text={String(reactOutput.output || "")} />
                    </div>
                  )}

                  {/* Step-by-Step Handoff Formatted Card */}
                  {!reactOutput && stepResult && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C7B5E2]/35">
                        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#1C1921]">
                          <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-800">
                            {stepResult.latest_result?.sender || "orchestrator"}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#585066]" />
                          <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800">
                            {stepResult.latest_result?.recipient || "chief_of_staff"}
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-mono font-bold">
                          STEP {stepResult.current_step ?? 1} / {stepResult.total_steps ?? 3}
                        </span>
                      </div>

                      {Array.isArray(stepResult.latest_result?.payload?.findings) ? (
                        <div className="space-y-3">
                          <h3 className="text-xs font-mono font-bold uppercase text-[#585066]">
                            Synthesized Step Findings
                          </h3>
                          {stepResult.latest_result.payload.findings.map((finding: string, idx: number) => (
                            <div
                              key={idx}
                              className="p-4 rounded-xl bg-[#F5F2FA] border border-[#C7B5E2]/40 text-sm text-[#1C1921] leading-relaxed"
                            >
                              <FormattedMarkdownBlock text={finding} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <FormattedMarkdownBlock
                          text={
                            stepResult.latest_result?.payload?.summary ||
                            stepResult.message ||
                            "Step executed cleanly."
                          }
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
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
  );
}
