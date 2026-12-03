"use client";

import React, { useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { ShadowAndDocsPanel } from "@/components/workspace/ShadowAndDocsPanel";
import { apiFetch } from "@/lib/api";
import { useOrrerySocket } from "@/lib/socket";
import toast from "react-hot-toast";
import { Play, Loader2, StopCircle, Terminal } from "lucide-react";

const MODES = [
  { id: "chief_of_staff", label: "Chief of Staff" },
  { id: "deep_research", label: "Deep Research (Tavily)" },
  { id: "business_ops", label: "Business Ops" },
  { id: "it_admin", label: "IT Admin" },
  { id: "devops", label: "DevOps" },
];

export default function WorkflowsPage() {
  const [mode, setMode] = useState("chief_of_staff");
  const [goal, setGoal] = useState(
    "Research latest multi-agent safety benchmarks and summarize key risks."
  );
  const [workflow, setWorkflow] = useState<any>(null);
  const [reactOutput, setReactOutput] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const { connected, events } = useOrrerySocket(workflow?.workflow_id);

  const handleLaunch = async () => {
    setLoading(true);
    setReactOutput(null);
    try {
      const created = await apiFetch<any>("/api/v1/workflows", {
        method: "POST",
        body: JSON.stringify({ mode, goal }),
      });
      setWorkflow(created);
      toast.success("Workflow created & persisted!");

      const result = await apiFetch<any>(
        `/api/v1/workflows/${created.workflow_id}/run-react`,
        { method: "POST" }
      );
      setReactOutput(result);
      toast.success("LangGraph ReAct execution completed!");
    } catch (err: any) {
      toast.error(err?.message || "Backend unreachable — start FastAPI on :8000");
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    if (!workflow?.workflow_id) return;
    try {
      await apiFetch(`/api/v1/workflows/${workflow.workflow_id}/stop`, {
        method: "POST",
        body: JSON.stringify({ reason: "Human operator triggered stop" }),
      });
      toast.error("Emergency stop sent!");
    } catch {
      toast.error("Stop signal failed");
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-6xl mx-auto space-y-6">
        <header>
          <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
            LANGGRAPH REACT + GROQ LPU
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
            Autonomous Workflow Orchestrator
          </h1>
        </header>

        <div className="glass-card rounded-[28px] p-6 space-y-4">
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

          <textarea
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            rows={3}
            className="w-full rounded-2xl bg-white/80 border border-[#C7B5E2]/60 p-4 text-sm text-[#1C1921] focus:outline-none focus:ring-2 focus:ring-violet-400"
            placeholder="Enter executive goal for the multi-agent swarm..."
          />

          <div className="flex items-center gap-3">
            <button
              onClick={handleLaunch}
              disabled={loading}
              className="bg-[#1C1921] text-white px-6 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-[#312B3B] disabled:opacity-50 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {loading ? "Executing LangGraph ReAct..." : "Launch & Execute Swarm"}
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

        {workflow && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card rounded-[28px] p-6">
              <div className="text-xs font-mono font-bold text-[#585066] mb-3">
                PLANNED EXECUTION DAG ({workflow.total_steps} STEPS)
              </div>
              <div className="space-y-2.5">
                {(workflow.plan_dag || []).map((step: any, i: number) => (
                  <div
                    key={i}
                    className="bg-white/80 border border-[#C7B5E2]/40 rounded-2xl p-3 text-xs"
                  >
                    <div className="flex justify-between font-mono font-semibold text-[#1C1921]">
                      <span>STEP {i + 1} · {step.agent?.toUpperCase()}</span>
                      <span className="text-violet-700">{step.operation}</span>
                    </div>
                    <p className="text-[#585066] mt-1">{step.description}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#0F0C18] text-white rounded-[28px] p-6 font-mono text-xs space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-violet-300 font-bold">
                  <Terminal className="w-4 h-4" />
                  <span>LANGGRAPH REACT + SOCKET.IO STREAM</span>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full ${connected ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-slate-400"}`}>
                  {connected ? "WS LIVE" : "WS STANDBY"}
                </span>
              </div>
              {events.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto border-b border-white/10 pb-2">
                  {events.map((ev, i) => (
                    <div key={i} className="text-[10px] text-purple-300">
                      [{ev.timestamp}] {ev.event}
                    </div>
                  ))}
                </div>
              )}
              {reactOutput ? (
                <div className="space-y-2">
                  <div className="text-emerald-400">
                    Iterations: {reactOutput.iterations} · Tool Calls: {reactOutput.tool_calls_executed}
                  </div>
                  <div className="whitespace-pre-wrap text-slate-200 leading-relaxed max-h-80 overflow-y-auto">
                    {reactOutput.output}
                  </div>
                </div>
              ) : (
                <div className="text-slate-400">Awaiting execution output...</div>
              )}
            </div>
          </div>
        )}

        <ShadowAndDocsPanel />
      </div>
    </div>
  );
}
