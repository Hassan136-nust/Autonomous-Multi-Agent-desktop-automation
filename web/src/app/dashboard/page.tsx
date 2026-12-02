"use client";

import React, { useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { AgentUniverse3D } from "@/components/three/AgentUniverse3D";
import { apiFetch } from "@/lib/api";
import { Activity, Cpu, ShieldCheck, Workflow as WorkflowIcon } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

const RISK_TREND_DATA = [
  { step: "T-5", risk: 14 },
  { step: "T-4", risk: 22 },
  { step: "T-3", risk: 48 },
  { step: "T-2", risk: 19 },
  { step: "T-1", risk: 24 },
  { step: "LIVE", risk: 18 },
];

export default function DashboardPage() {
  const [health, setHealth] = useState<any>(null);
  const [workflows, setWorkflows] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<any>("/api/v1/health")
      .then(setHealth)
      .catch(() => setHealth({ status: "offline", active_llm_provider: "Groq (Offline Preview)" }));
    apiFetch<any>("/api/v1/workflows")
      .then((d) => setWorkflows(d.workflows || []))
      .catch(() => setWorkflows([]));
  }, []);

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              ASTRIX INTELLIGENCE CONSOLE
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Executive Governance Dashboard
            </h1>
          </div>
          <div className="glass-pill px-4 py-2 rounded-full text-xs font-mono text-[#1C1921] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{health?.active_llm_provider || "Connecting to FastAPI..."}</span>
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

        {/* 3D Universe + Risk Telemetry Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 glass-card rounded-[28px] p-5">
            <div className="text-xs font-mono font-bold text-[#585066] mb-3">
              LIVE 3D AGENT TOPOLOGY
            </div>
            <AgentUniverse3D riskScore={22} activeMode="chief_of_staff" />
          </div>

          <div className="glass-card rounded-[28px] p-5 flex flex-col justify-between">
            <div>
              <div className="text-xs font-mono font-bold text-[#585066] mb-1">
                5-FACTOR RISK TELEMETRY
              </div>
              <p className="text-xs text-[#585066] mb-4">
                Real-time pre-execution risk trajectory across recent actions.
              </p>
            </div>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={RISK_TREND_DATA}>
                  <XAxis dataKey="step" stroke="#585066" fontSize={11} />
                  <YAxis stroke="#585066" fontSize={11} domain={[0, 100]} />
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
            <div className="text-[11px] font-mono text-[#585066] pt-2 border-t border-[#C7B5E2]/40">
              Threshold: &ge;50 pauses for HITL Sign-Off
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
