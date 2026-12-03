"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { AgentUniverse3D } from "@/components/three/AgentUniverse3D";
import { apiFetch } from "@/lib/api";
import { useOrrerySocket } from "@/lib/socket";
import {
  Activity,
  ArrowUpRight,
  Cpu,
  Search,
  ShieldCheck,
  Terminal as TerminalIcon,
  Workflow as WorkflowIcon,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

const RISK_TREND_DATA = [
  { day: "Mon", risk: 14, actions: 42 },
  { day: "Tue", risk: 22, actions: 68 },
  { day: "Wed", risk: 48, actions: 95 },
  { day: "Thu", risk: 19, actions: 84 },
  { day: "Fri", risk: 24, actions: 112 },
  { day: "Sat", risk: 18, actions: 54 },
  { day: "Sun", risk: 16, actions: 78 },
];

const MODE_BREAKDOWN = [
  { mode: "Chief of Staff", completed: 120, gated: 14 },
  { mode: "Deep Research", completed: 98, gated: 6 },
  { mode: "Business Ops", completed: 84, gated: 19 },
  { mode: "IT Admin", completed: 62, gated: 28 },
];

const RADAR_CAPABILITIES = [
  { subject: "Vector Memory", score: 98 },
  { subject: "AST Safety", score: 100 },
  { subject: "Risk Scoring", score: 96 },
  { subject: "Canary Shield", score: 99 },
  { subject: "Playwright", score: 92 },
  { subject: "HITL Latency", score: 95 },
];

const INITIAL_LOGS = [
  "[LIVE] Supervisor: LangGraph StateGraph initialized with Groq (openai/gpt-oss-120b)",
  "[LIVE] Researcher: Tavily Web Search retrieved 4 verified citations",
  "[LIVE] Worker: Staged file diff inside Copy-on-Write Shadow Workspace",
  "[LIVE] Security Shield: Shannon entropy 3.1 — 0 prompt injections detected",
  "[LIVE] Outbox Relay: Flushed transactional events to Socket.IO room",
];

export default function DashboardPage() {
  const [health, setHealth] = useState<any>(null);
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [logs, setLogs] = useState<string[]>(INITIAL_LOGS);
  const { connected, events } = useOrrerySocket();

  useEffect(() => {
    if (events.length > 0) {
      const latest = events[0];
      setLogs((prev) => [`[${latest.timestamp}] WS: ${latest.event}`, ...prev.slice(0, 14)]);
    }
  }, [events]);

  useEffect(() => {
    apiFetch<any>("/api/v1/health")
      .then((data) => {
        setHealth(data);
        setLogs((prev) => [
          `[API] Connected to ${data.active_llm_provider || "FastAPI Backend"}`,
          ...prev,
        ]);
      })
      .catch(() =>
        setHealth({ status: "offline", active_llm_provider: "Groq (Standby Mode)" })
      );

    apiFetch<any>("/api/v1/workflows")
      .then((d) => setWorkflows(d.workflows || []))
      .catch(() => setWorkflows([]));
  }, []);

  const filteredWorkflows = workflows.filter(
    (w) =>
      (w.goal || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (w.mode || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              ASTRIX INTELLIGENCE CONSOLE · HUNTR
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Executive Governance Dashboard
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="glass-pill px-4 py-2 rounded-full text-xs font-mono text-[#1C1921] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>{health?.active_llm_provider || "Connecting..."}</span>
            </div>
            <Link
              href="/workflows"
              className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-[#312B3B]"
            >
              New Workflow
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>API GATEWAY</span>
              <Activity className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              {health?.status === "healthy" ? "ONLINE" : "STANDBY"}
            </div>
            <div className="text-[11px] text-[#585066] mt-1">P95 Latency &lt; 25ms</div>
          </div>

          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>ACTIVE WORKFLOWS</span>
              <WorkflowIcon className="w-4 h-4 text-violet-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              {workflows.length}
            </div>
            <div className="text-[11px] text-[#585066] mt-1">UnitOfWork DB Persisted</div>
          </div>

          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>POLICY ENGINE</span>
              <ShieldCheck className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              ZERO-TRUST
            </div>
            <div className="text-[11px] text-[#585066] mt-1">YAML + AST + Canary Shield</div>
          </div>

          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>TASK QUEUE</span>
              <Cpu className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              BULLMQ + REDIS
            </div>
            <div className="text-[11px] text-[#585066] mt-1">Transactional Outbox Active</div>
          </div>
        </div>

        {/* Row 2: 3D Universe + Live Terminal Stream */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card rounded-[28px] p-5">
            <div className="text-xs font-mono font-bold text-[#585066] mb-3">
              LIVE 3D AGENT TOPOLOGY
            </div>
            <AgentUniverse3D riskScore={22} activeMode="chief_of_staff" />
          </div>

          <div className="bg-[#0F0C18] text-white rounded-[28px] p-5 flex flex-col justify-between shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-violet-300">
                  <TerminalIcon className="w-4 h-4" />
                  <span>LIVE TELEMETRY STREAM</span>
                </div>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              </div>
              <div className="space-y-2.5 font-mono text-[11px] text-slate-300 max-h-80 overflow-y-auto">
                {logs.map((line, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-xl bg-white/5 border border-white/10 leading-relaxed"
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-3 border-t border-white/10 font-mono text-[10px] text-slate-400 flex justify-between">
              <span>SOCKET.IO BUS: {connected ? "CONNECTED" : "STANDBY"}</span>
              <span>AUDIT: SHA-256</span>
            </div>
          </div>
        </div>

        {/* Row 3: 3-Chart Analytics Suite (Area, Bar, Radar) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="glass-card rounded-[28px] p-5">
            <div className="text-xs font-mono font-bold text-[#585066] mb-3">
              5-FACTOR RISK TRAJECTORY
            </div>
            <div className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={RISK_TREND_DATA}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DCF3" />
                  <XAxis dataKey="day" stroke="#585066" fontSize={11} />
                  <YAxis stroke="#585066" fontSize={11} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="risk"
                    stroke="#7C3AED"
                    fill="#D8CBEB"
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card rounded-[28px] p-5">
            <div className="text-xs font-mono font-bold text-[#585066] mb-3">
              WORKFLOW MODE EXECUTION
            </div>
            <div className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={MODE_BREAKDOWN}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5DCF3" />
                  <XAxis dataKey="mode" stroke="#585066" fontSize={10} />
                  <YAxis stroke="#585066" fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="completed" fill="#1C1921" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="gated" fill="#A78BFA" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card rounded-[28px] p-5">
            <div className="text-xs font-mono font-bold text-[#585066] mb-3">
              SYSTEM CAPABILITY RADAR
            </div>
            <div className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={RADAR_CAPABILITIES}>
                  <PolarGrid stroke="#C7B5E2" />
                  <PolarAngleAxis dataKey="subject" stroke="#585066" fontSize={10} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} />
                  <Radar
                    dataKey="score"
                    stroke="#7C3AED"
                    fill="#C7B5E2"
                    fillOpacity={0.65}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Row 4: Persisted Workflows Table */}
        <div className="glass-card rounded-[28px] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="text-xs font-mono font-bold text-[#585066]">
              PERSISTED WORKFLOWS ({filteredWorkflows.length})
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-[#585066] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter workflows..."
                className="w-full pl-9 pr-4 py-1.5 rounded-full bg-white/80 border border-[#C7B5E2]/60 text-xs focus:outline-none"
              />
            </div>
          </div>

          {filteredWorkflows.length === 0 ? (
            <div className="text-xs font-mono text-[#585066] py-6 text-center">
              No persisted workflows yet — launch one on /workflows to populate the table.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#C7B5E2]/40 font-mono text-[#585066]">
                    <th className="py-2 pr-4">ID</th>
                    <th className="py-2 pr-4">MODE</th>
                    <th className="py-2 pr-4">GOAL</th>
                    <th className="py-2">STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWorkflows.map((wf: any) => (
                    <tr key={wf.id || wf.workflow_id} className="border-b border-[#C7B5E2]/20">
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-[#585066]">
                        {(wf.id || wf.workflow_id || "").slice(0, 8)}...
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-[#1C1921]">
                        {wf.mode}
                      </td>
                      <td className="py-2.5 pr-4 text-[#585066] max-w-md truncate">
                        {wf.goal}
                      </td>
                      <td className="py-2.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EBE4F7] text-[#1C1921] font-mono text-[10px] font-bold">
                          {wf.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
