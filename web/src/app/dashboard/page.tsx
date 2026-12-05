"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { ProjectSelector } from "@/components/layout/ProjectSelector";
import {
  AgentUniverse3D,
  BlastRadiusData,
} from "@/components/universe/AgentUniverse3D";
import { apiFetch } from "@/lib/api";
import { useOrrerySocket } from "@/lib/socket";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Cpu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal as TerminalIcon,
  Workflow as WorkflowIcon,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

export default function DashboardPage() {
  const [health, setHealth] = useState<any>(null);
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [auditEntries, setAuditEntries] = useState<any[]>([]);
  const [blastRadius, setBlastRadius] = useState<BlastRadiusData | null>(null);
  const [benchmark, setBenchmark] = useState<any>(null);
  const [selectedAgentIdx, setSelectedAgentIdx] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [logs, setLogs] = useState<string[]>([]);
  const { connected, events } = useOrrerySocket();

  useEffect(() => {
    apiFetch<any>("/api/v1/health")
      .then((data) => {
        setHealth(data);
        setLogs((prev) => [
          `[API] Connected: ${data.active_llm_provider} · Uptime ${Math.round(data.uptime_seconds || 0)}s`,
          ...prev,
        ]);
      })
      .catch(() =>
        setHealth({ status: "offline", active_llm_provider: "Backend Offline" })
      );

    apiFetch<any>("/api/v1/workflows")
      .then((d) => setWorkflows(d.workflows || []))
      .catch(() => setWorkflows([]));

    apiFetch<any>("/api/v1/audit/ledger")
      .then((d) => {
        const entries = (d.chain || []).slice().reverse();
        setAuditEntries(entries);
        if (entries.length > 0) {
          const filtered = entries.filter(
            (e: any, idx: number, arr: any[]) =>
              idx === 0 ||
              `${e.event_type}:${e.actor}` !== `${arr[idx - 1].event_type}:${arr[idx - 1].actor}`
          );
          setLogs((prev) => [
            ...filtered.slice(0, 8).map((e: any) => `[AUDIT] ${e.event_type} · ${e.actor}`),
            ...prev,
          ]);
        }
      })
      .catch(() => setAuditEntries([]));

    apiFetch<BlastRadiusData>("/api/v1/governance/blast-radius/active")
      .then((br) => setBlastRadius(br))
      .catch(() => setBlastRadius(null));

    apiFetch<any>("/api/v1/governance/evals/benchmark")
      .then((ev) => setBenchmark(ev))
      .catch(() => setBenchmark(null));
  }, []);

  useEffect(() => {
    if (events.length > 0) {
      const latest = events[0];
      setLogs((prev) => [`[${latest.timestamp}] WS: ${latest.event}`, ...prev.slice(0, 14)]);
    }
  }, [events]);

  // Real mode counts derived from persisted Supabase/DB workflows
  const modeBreakdown = useMemo(() => {
    const counts: Record<string, { mode: string; count: number }> = {};
    workflows.forEach((w) => {
      const m = w.mode || "chief_of_staff";
      if (!counts[m]) counts[m] = { mode: m, count: 0 };
      counts[m].count += 1;
    });
    return Object.values(counts);
  }, [workflows]);

  const filteredWorkflows = workflows.filter(
    (w) =>
      (w.goal || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (w.mode || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              REAL-TIME CONTROL CONSOLE
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Executive Governance Dashboard
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ProjectSelector />
            <div className="glass-pill px-4 py-2 rounded-full text-xs font-mono text-[#1C1921] flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  health?.status === "healthy" ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                }`}
              />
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

        {/* Live KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>API GATEWAY</span>
              <Activity className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              {health?.status === "healthy" ? "ONLINE" : "OFFLINE"}
            </div>
            <div className="text-[11px] text-[#585066] mt-1">
              {health?.slos?.api_latency_p95_ms || "P95 < 25ms"}
            </div>
          </div>

          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>PERSISTED WORKFLOWS</span>
              <WorkflowIcon className="w-4 h-4 text-violet-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              {workflows.length}
            </div>
            <div className="text-[11px] text-[#585066] mt-1">PostgreSQL (Supabase)</div>
          </div>

          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>AUDIT LEDGER EVENTS</span>
              <ShieldCheck className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              {auditEntries.length}
            </div>
            <div className="text-[11px] text-[#585066] mt-1">SHA-256 Hash-Chained</div>
          </div>

          <div className="glass-card rounded-[24px] p-5">
            <div className="flex items-center justify-between text-xs font-mono text-[#585066]">
              <span>SOCKET.IO BUS</span>
              <Cpu className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-[#1C1921] mt-2">
              {connected ? "CONNECTED" : "STANDBY"}
            </div>
            <div className="text-[11px] text-[#585066] mt-1">Transactional Outbox Active</div>
          </div>
        </div>

        {/* Primary User Flow Strip (Matches Architecture Blueprint) */}
        <div className="glass-card rounded-[24px] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { step: "01", title: "Draft & Execute", desc: "Enter goal & review DAG in Studio", href: "/workflows" },
            { step: "02", title: "3D Universe & Blast Radius", desc: "Inspect spatial agent handoffs", href: "/universe" },
            { step: "03", title: "Risk Gate & Gestures", desc: "Approve, reject, or promote diffs", href: "/approvals" },
            { step: "04", title: "Red-Team & Audit", desc: benchmark ? `${benchmark.passed_cases}/${benchmark.total_cases} security checks (${benchmark.pass_rate_pct}%)` : "Verify SHA-256 audit chain", href: "/audit" },
          ].map((item) => (
            <Link
              key={item.step}
              href={item.href}
              className="rounded-2xl bg-white/80 hover:bg-white border border-[#C7B5E2]/45 p-3.5 flex items-center justify-between gap-2 transition-all"
            >
              <div>
                <div className="text-[10px] font-mono font-bold text-purple-700">
                  STEP {item.step}
                </div>
                <div className="text-xs font-bold text-[#1C1921]">{item.title}</div>
                <div className="text-[11px] text-[#585066]">{item.desc}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#585066] shrink-0" />
            </Link>
          ))}
        </div>

        {/* Row 2: 3D Topology + Real Live Event Stream */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card rounded-[28px] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-mono font-bold text-[#585066]">
                LIVE 3D AGENT UNIVERSE &amp; BLAST RADIUS
              </div>
              <Link
                href="/universe"
                className="text-[11px] font-mono font-bold text-purple-700 hover:underline flex items-center gap-1"
              >
                Full Replay Theater <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <AgentUniverse3D
              activeAgentIdx={0}
              activeHandoff={null}
              blastRadius={blastRadius}
              showBlastRadius={Boolean(blastRadius)}
              selectedAgentIdx={selectedAgentIdx}
              onSelectAgent={setSelectedAgentIdx}
            />
          </div>

          <div className="bg-[#0F0C18] text-white rounded-[28px] p-5 flex flex-col justify-between shadow-xl">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-violet-300">
                  <TerminalIcon className="w-4 h-4" />
                  <span>LIVE TELEMETRY STREAM</span>
                </div>
                <span className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-400 animate-ping" : "bg-slate-500"}`} />
              </div>
              {logs.length === 0 ? (
                <div className="text-[11px] font-mono text-slate-400 py-12 text-center">
                  No live events yet — launch a workflow to stream real-time telemetry.
                </div>
              ) : (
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
              )}
            </div>
            <div className="pt-3 border-t border-white/10 font-mono text-[10px] text-slate-400 flex justify-between">
              <span>SOCKET.IO BUS: {connected ? "CONNECTED" : "STANDBY"}</span>
              <span>AUDIT: SHA-256</span>
            </div>
          </div>
        </div>

        {/* Row 3: Real Workflow Mode Distribution + Persisted Table */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="glass-card rounded-[28px] p-5">
            <div className="text-xs font-mono font-bold text-[#585066] mb-3">
              WORKFLOWS BY MODE (LIVE DB)
            </div>
            {modeBreakdown.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-xs font-mono text-[#585066] text-center">
                Launch workflows on /workflows to populate live mode analytics.
              </div>
            ) : (
              <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={modeBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DCF3" />
                    <XAxis dataKey="mode" stroke="#585066" fontSize={10} />
                    <YAxis stroke="#585066" fontSize={11} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1C1921" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="lg:col-span-2 glass-card rounded-[28px] p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="text-xs font-mono font-bold text-[#585066]">
                PERSISTED WORKFLOWS ({filteredWorkflows.length})
              </div>
              <div className="relative w-full sm:w-64">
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
              <div className="text-xs font-mono text-[#585066] py-10 text-center">
                No persisted workflows yet — launch one on /workflows.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-56 overflow-y-auto">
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
    </div>
  );
}
