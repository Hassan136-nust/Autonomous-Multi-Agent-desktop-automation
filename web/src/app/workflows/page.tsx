"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { ShadowAndDocsPanel } from "@/components/workspace/ShadowAndDocsPanel";
import { apiFetch } from "@/lib/api";
import { useOrrerySocket } from "@/lib/socket";
import toast from "react-hot-toast";
import {
  Activity,
  CheckCircle2,
  Loader2,
  Play,
  ShieldAlert,
  StepForward,
  StopCircle,
  Terminal,
} from "lucide-react";

const MODES = [
  { id: "chief_of_staff", label: "Chief of Staff" },
  { id: "deep_research", label: "Deep Research (Tavily)" },
  { id: "business_ops", label: "Business Ops" },
  { id: "it_admin", label: "IT Admin" },
  { id: "devops", label: "DevOps" },
];

const PIPELINE_AGENTS = [
  { id: "supervisor", label: "Supervisor", avatar: "/robot.png", color: "#A855F7" },
  { id: "planner", label: "Planner", avatar: "/agents/agent-supervisor.jpg", color: "#6366F1" },
  { id: "researcher", label: "Researcher", avatar: "/agents/agent-researcher.jpg", color: "#0EA5E9" },
  { id: "worker", label: "Worker", avatar: "/agents/agent-worker.jpg", color: "#10B981" },
  { id: "validator", label: "Validator", avatar: "/agents/agent-validator.jpg", color: "#EC4899" },
  { id: "security", label: "Risk & Shield", avatar: "/agents/agent-security.jpg", color: "#F59E0B" },
];

export default function WorkflowsPage() {
  const [mode, setMode] = useState("chief_of_staff");
  const [goal, setGoal] = useState("");
  const [workflow, setWorkflow] = useState<any>(null);
  const [reactOutput, setReactOutput] = useState<any>(null);
  const [stepResult, setStepResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeAgentIdx, setActiveAgentIdx] = useState<number>(-1);
  const [workspaceTab, setWorkspaceTab] = useState<"execution" | "shadow" | "docs">("execution");

  const { connected, events } = useOrrerySocket(workflow?.workflow_id);

  // Animate active agent traversal while backend executes live
  useEffect(() => {
    if (!loading) return;
    setActiveAgentIdx(0);
    const interval = setInterval(() => {
      setActiveAgentIdx((prev) => (prev < PIPELINE_AGENTS.length - 1 ? prev + 1 : 2));
    }, 850);
    return () => clearInterval(interval);
  }, [loading]);

  const handleLaunchFull = async () => {
    if (!goal.trim()) {
      toast.error("Please enter a goal for the agent team");
      return;
    }
    setLoading(true);
    setReactOutput(null);
    setStepResult(null);
    setWorkspaceTab("execution");
    try {
      const created = await apiFetch<any>("/api/v1/workflows", {
        method: "POST",
        body: JSON.stringify({ mode, goal: goal.trim() }),
      });
      setWorkflow(created);
      setActiveAgentIdx(1);

      const result = await apiFetch<any>(
        `/api/v1/workflows/${created.workflow_id}/run-react`,
        { method: "POST" }
      );
      setReactOutput(result);
      setActiveAgentIdx(PIPELINE_AGENTS.length - 1);
      toast.success("Execution completed");
    } catch (err: any) {
      setActiveAgentIdx(-1);
      toast.error(err?.message || "Backend unreachable on :8000");
    } finally {
      setLoading(false);
    }
  };

  const handleStepDAG = async () => {
    try {
      let targetWf = workflow;
      if (!targetWf) {
        if (!goal.trim()) {
          toast.error("Enter a goal first");
          return;
        }
        targetWf = await apiFetch<any>("/api/v1/workflows", {
          method: "POST",
          body: JSON.stringify({ mode, goal: goal.trim() }),
        });
        setWorkflow(targetWf);
      }
      setLoading(true);
      const res = await apiFetch<any>(`/api/v1/workflows/${targetWf.workflow_id}/step`, {
        method: "POST",
      });
      setStepResult(res);
      setActiveAgentIdx((prev) => Math.min(PIPELINE_AGENTS.length - 1, Math.max(0, prev + 1)));
      if (res.status === "awaiting_approval") {
        toast.error("Paused at Risk Gate — Human Approval Required");
      } else {
        toast.success(`Step ${res.current_step ?? ""} executed`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Step execution failed");
    } finally {
      setLoading(false);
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
      toast.error("Emergency stop triggered");
    } catch {
      toast.error("Stop signal failed");
    }
  };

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

          <div className="flex items-center gap-2.5">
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

        {/* 1. Live Animated 6-Robot Execution Pipeline */}
        <div className="rounded-[30px] bg-[#161224] text-white p-6 shadow-2xl border border-white/15 overflow-hidden">
          <div className="flex items-center justify-between mb-5 font-mono text-[11px]">
            <span className="text-purple-300 font-bold flex items-center gap-2">
              <Activity className={`w-4 h-4 ${loading ? "animate-pulse text-emerald-400" : ""}`} />
              LIVE AGENT EXECUTION PIPELINE
            </span>
            <span className="text-white/60">
              {loading
                ? `EXECUTING: ${PIPELINE_AGENTS[Math.max(0, activeAgentIdx)]?.label.toUpperCase()}`
                : reactOutput
                ? "EXECUTION COMPLETE"
                : stepResult?.status === "awaiting_approval"
                ? "PAUSED AT RISK GATE"
                : "IDLE · READY FOR GOAL"}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 items-center">
            {PIPELINE_AGENTS.map((ag, idx) => {
              const isCurrent = loading && activeAgentIdx === idx;
              const isDone =
                (!loading && reactOutput && idx <= activeAgentIdx) ||
                (loading && idx < activeAgentIdx);
              return (
                <motion.div
                  key={ag.id}
                  animate={{
                    scale: isCurrent ? 1.07 : 1,
                    opacity: activeAgentIdx === -1 || isCurrent || isDone ? 1 : 0.45,
                  }}
                  className={`relative rounded-2xl p-3 border flex flex-col items-center text-center transition-all ${
                    isCurrent
                      ? "bg-white/15 border-purple-400 shadow-[0_0_24px_rgba(168,85,247,0.35)]"
                      : isDone
                      ? "bg-white/10 border-emerald-400/50"
                      : "bg-white/5 border-white/10"
                  }`}
                >
                  {isCurrent && (
                    <span
                      className="absolute -inset-1 rounded-[18px] border-2 border-dashed animate-spin pointer-events-none"
                      style={{ borderColor: ag.color, animationDuration: "6s" }}
                    />
                  )}
                  <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-white/70 bg-white mb-2">
                    <img
                      src={ag.avatar}
                      alt={ag.label}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="text-xs font-bold text-white">{ag.label}</div>
                  <div className="font-mono text-[9px] mt-0.5">
                    {isCurrent ? (
                      <span className="text-purple-300 font-bold">ACTIVE</span>
                    ) : isDone ? (
                      <span className="text-emerald-400 font-bold">DONE</span>
                    ) : (
                      <span className="text-white/40">STANDBY</span>
                    )}
                  </div>
                </motion.div>
              );
            })}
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
              onClick={handleStepDAG}
              disabled={loading}
              className="glass-pill px-5 py-2.5 rounded-full text-xs font-semibold text-[#1C1921] flex items-center gap-2 hover:bg-white cursor-pointer"
            >
              <StepForward className="w-4 h-4" />
              Step-by-Step Risk Gate
            </button>

            {workflow && (
              <button
                onClick={handleStop}
                className="bg-rose-600 text-white px-5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-rose-700 cursor-pointer"
              >
                <StopCircle className="w-4 h-4" />
                Emergency Stop
              </button>
            )}
          </div>
        </div>

        {/* 3. Workspace Tabs: Execution & DAG | Shadow Diffs | Knowledge RAG */}
        <div className="flex gap-2">
          {[
            { id: "execution", label: "Live Output & DAG" },
            { id: "shadow", label: "Shadow Workspace Diffs" },
            { id: "docs", label: "Knowledge Base (RAG)" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setWorkspaceTab(t.id as any)}
              className={`px-4 py-2 rounded-full font-mono text-xs font-bold transition-all cursor-pointer ${
                workspaceTab === t.id
                  ? "bg-[#1C1921] text-white"
                  : "glass-pill text-[#585066] hover:text-[#1C1921]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {workspaceTab === "execution" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Real Planned DAG & Risk Verdict */}
            <div className="glass-card rounded-[28px] p-6 space-y-4">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-[#585066]">
                <span>EXECUTION DAG ({workflow?.total_steps || 0} STEPS)</span>
                {stepResult?.risk_verdict && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3" />
                    RISK: {stepResult.risk_verdict.risk_score}/100
                  </span>
                )}
              </div>

              {!workflow ? (
                <div className="text-xs font-mono text-[#585066] py-12 text-center bg-white/50 rounded-2xl border border-dashed border-[#C7B5E2]">
                  Enter a goal above and click Launch to generate a live execution DAG.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(workflow.plan_dag || []).map((step: any, i: number) => (
                    <div
                      key={i}
                      className="bg-white/85 border border-[#C7B5E2]/40 rounded-2xl p-3.5 text-xs"
                    >
                      <div className="flex justify-between font-mono font-semibold text-[#1C1921]">
                        <span>STEP {i + 1} · {step.agent?.toUpperCase()}</span>
                        <span className="text-purple-700">{step.operation}</span>
                      </div>
                      <p className="text-[#585066] mt-1">{step.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Real-Time Terminal & AI Result */}
            <div className="bg-[#0F0C18] text-white rounded-[28px] p-6 font-mono text-xs space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-purple-300 font-bold">
                  <Terminal className="w-4 h-4" />
                  <span>LIVE AGENT OUTPUT</span>
                </div>
                {reactOutput && (
                  <span className="text-emerald-400 flex items-center gap-1 text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {reactOutput.iterations} iters · {reactOutput.tool_calls_executed} tool calls
                  </span>
                )}
              </div>

              {events.length > 0 && (
                <div className="space-y-1 max-h-24 overflow-y-auto border-b border-white/10 pb-2">
                  {events.map((ev, i) => (
                    <div key={i} className="text-[10px] text-purple-300">
                      [{ev.timestamp}] {ev.event}
                    </div>
                  ))}
                </div>
              )}

              {reactOutput ? (
                <div className="whitespace-pre-wrap text-slate-200 leading-relaxed max-h-80 overflow-y-auto">
                  {reactOutput.output}
                </div>
              ) : stepResult ? (
                <pre className="whitespace-pre-wrap text-slate-200 text-[11px] max-h-80 overflow-y-auto">
                  {JSON.stringify(stepResult, null, 2)}
                </pre>
              ) : (
                <div className="text-slate-400 py-10 text-center">
                  Real-time Groq + Tavily output will stream here upon launch.
                </div>
              )}
            </div>
          </div>
        )}

        {workspaceTab === "shadow" && (
          <ShadowAndDocsPanel activeTab="shadow" latestOutput={reactOutput?.output} />
        )}

        {workspaceTab === "docs" && <ShadowAndDocsPanel activeTab="docs" />}
      </div>
    </div>
  );
}
