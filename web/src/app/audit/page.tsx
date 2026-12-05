"use client";

import React, { useCallback, useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import {
  Activity,
  BarChart3,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function AuditPage() {
  const [activeTab, setActiveTab] = useState<"ledger" | "evals">("ledger");
  const [entries, setEntries] = useState<any[]>([]);
  const [integrity, setIntegrity] = useState<"VERIFIED" | "TAMPERED">("VERIFIED");
  const [headHash, setHeadHash] = useState<string>("");
  const [workflowFilter, setWorkflowFilter] = useState<string>("");

  // Section 14 Evals & Benchmarks state
  const [evalRunning, setEvalRunning] = useState<string | null>(null);
  const [latestRiskEval, setLatestRiskEval] = useState<any | null>(null);
  const [latestInjectionEval, setLatestInjectionEval] = useState<any | null>(null);
  const [latestRedteamEval, setLatestRedteamEval] = useState<any | null>(null);
  const [evalHistory, setEvalHistory] = useState<any[]>([]);

  const loadEvalHistory = useCallback(async () => {
    try {
      const res = await apiFetch<{ runs: any[] }>("/api/v1/governance/evals/history?limit=15");
      setEvalHistory(res.runs || []);
    } catch {
      setEvalHistory([]);
    }
  }, []);

  const handleRunSuite = async (
    suiteName: "risk_f1_benchmark" | "injection_40_suite" | "security_redteam"
  ) => {
    setEvalRunning(suiteName);
    try {
      const res = await apiFetch<any>("/api/v1/governance/evals/run-suite", {
        method: "POST",
        body: JSON.stringify({ suite_name: suiteName }),
      });
      if (suiteName === "risk_f1_benchmark") setLatestRiskEval(res);
      if (suiteName === "injection_40_suite") setLatestInjectionEval(res);
      if (suiteName === "security_redteam") setLatestRedteamEval(res);
      toast.success(
        `${suiteName} completed (${res.passed_cases}/${res.total_cases} passed)`
      );
      await loadEvalHistory();
    } catch (err: any) {
      toast.error(err?.message || `Failed running ${suiteName}`);
    } finally {
      setEvalRunning(null);
    }
  };

  const loadAudit = useCallback(async () => {
    try {
      const q = workflowFilter.trim()
        ? `?workflow_id=${encodeURIComponent(workflowFilter.trim())}`
        : "";
      const [ledger, verify] = await Promise.all([
        apiFetch<any>(`/api/v1/audit/ledger${q}`),
        apiFetch<any>("/api/v1/audit/verify"),
      ]);
      setEntries((ledger.chain || []).slice().reverse());
      const isOk = verify.valid !== false;
      setIntegrity(isOk ? "VERIFIED" : "TAMPERED");
      setHeadHash(verify.head_hash || "");
    } catch {
      setEntries([]);
    }
  }, [workflowFilter]);

  useEffect(() => {
    loadAudit();
    loadEvalHistory();
  }, [loadAudit, loadEvalHistory]);

  const f1ChartData = latestRiskEval?.per_class
    ? ["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((lvl) => ({
        level: lvl,
        PRE_F1: Number((latestRiskEval.per_class?.[lvl]?.f1 || 0).toFixed(3)),
        Baseline_F1: Number(
          (latestRiskEval.baseline_per_class?.[lvl]?.f1 || 0).toFixed(3)
        ),
      }))
    : [];

  const handleVerify = async () => {
    await loadAudit();
    toast.success(`SHA-256 Chain ${integrity} (${entries.length} records)`);
  };

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              CRYPTOGRAPHIC TAMPER-EVIDENCE · SECTION 14 EVALS
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              {activeTab === "ledger"
                ? "SHA-256 Hash-Chained Audit Ledger"
                : "Experimental Evaluation & Benchmark Suite"}
            </h1>
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={() => setActiveTab("ledger")}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all ${
                  activeTab === "ledger"
                    ? "bg-[#1C1921] text-white"
                    : "glass-pill text-[#585066]"
                }`}
              >
                SHA-256 Ledger
              </button>
              <button
                onClick={() => setActiveTab("evals")}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                  activeTab === "evals"
                    ? "bg-[#583996] text-white"
                    : "glass-pill text-[#585066]"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Evals & Risk F1 Benchmarks
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              value={workflowFilter}
              onChange={(e) => setWorkflowFilter(e.target.value)}
              placeholder="Filter by workflow_id..."
              className="rounded-full bg-white/85 border border-[#C7B5E2]/60 px-3.5 py-2 text-xs font-mono text-[#1C1921] focus:outline-none w-52"
            />
            <button
              onClick={handleVerify}
              className="glass-pill px-4 py-2 rounded-full text-xs font-semibold text-[#585066] hover:text-[#1C1921] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Verify Chain
            </button>
            <div
              className={`glass-pill px-4 py-2 rounded-full font-mono text-xs font-bold flex items-center gap-2 ${
                integrity === "VERIFIED" ? "text-emerald-700" : "text-rose-700"
              }`}
            >
              {integrity === "VERIFIED" ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
              CHAIN INTEGRITY: {integrity}
            </div>
          </div>
        </header>

        {activeTab === "evals" ? (
          <div className="space-y-6">
            {/* Benchmark Triggers */}
            <div className="glass-card rounded-[28px] p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#1C1921]">
                  Section 14 Reproducible Evaluation Suites
                </h2>
                <p className="text-xs text-[#585066] mt-1">
                  Run deterministic Precision / Recall / Macro-F1 and Prompt-Injection benchmarks persisted to PostgreSQL/SQLite.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleRunSuite("risk_f1_benchmark")}
                  disabled={evalRunning !== null}
                  className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {evalRunning === "risk_f1_benchmark" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  Run 600-Action Risk F1
                </button>
                <button
                  onClick={() => handleRunSuite("injection_40_suite")}
                  disabled={evalRunning !== null}
                  className="bg-[#583996] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {evalRunning === "injection_40_suite" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  Run 40-Injection Suite
                </button>
                <button
                  onClick={() => handleRunSuite("security_redteam")}
                  disabled={evalRunning !== null}
                  className="glass-pill px-4 py-2 rounded-full text-xs font-semibold text-[#1C1921] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {evalRunning === "security_redteam" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5" />
                  )}
                  Run Red-Team Bench
                </button>
              </div>
            </div>

            {/* 600-Action Risk F1 Results + Recharts Comparison */}
            {latestRiskEval && (
              <div className="glass-card rounded-[28px] p-6 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white/85 rounded-2xl p-4 border border-[#C7B5E2]/40">
                    <div className="text-[10px] font-mono text-[#585066]">PRE MACRO F1</div>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">
                      {latestRiskEval.macro_f1}
                    </div>
                  </div>
                  <div className="bg-white/85 rounded-2xl p-4 border border-[#C7B5E2]/40">
                    <div className="text-[10px] font-mono text-[#585066]">BASELINE MACRO F1</div>
                    <div className="text-2xl font-bold text-[#585066] mt-1">
                      {latestRiskEval.baseline_macro_f1}
                    </div>
                  </div>
                  <div className="bg-white/85 rounded-2xl p-4 border border-[#C7B5E2]/40">
                    <div className="text-[10px] font-mono text-[#585066]">F1 LIFT OVER BASELINE</div>
                    <div className="text-2xl font-bold text-[#583996] mt-1">
                      +{latestRiskEval.f1_lift}
                    </div>
                  </div>
                  <div className="bg-white/85 rounded-2xl p-4 border border-[#C7B5E2]/40">
                    <div className="text-[10px] font-mono text-[#585066]">P95 LATENCY</div>
                    <div className="text-2xl font-bold text-[#1C1921] mt-1">
                      {latestRiskEval.p95_latency_ms} ms
                    </div>
                  </div>
                </div>

                <div className="h-64 w-full bg-white/85 rounded-2xl p-4 border border-[#C7B5E2]/40">
                  <div className="text-xs font-mono font-bold text-[#1C1921] mb-2">
                    PER-CLASS F1: 5-FACTOR PRE vs NAIVE KEYWORD BASELINE (600 ACTIONS)
                  </div>
                  <ResponsiveContainer width="100%" height="90%">
                    <BarChart data={f1ChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5DEF2" />
                      <XAxis dataKey="level" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="PRE_F1" name="PRE 5-Factor Engine" fill="#583996" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Baseline_F1" name="Keyword Baseline" fill="#C4B5FD" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* 40-Injection & Red-Team Summary */}
            {(latestInjectionEval || latestRedteamEval) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {latestInjectionEval && (
                  <div className="glass-card rounded-[24px] p-5 space-y-2">
                    <div className="text-[10px] font-mono font-bold text-[#583996]">
                      40-CASE PROMPT INJECTION & ENTROPY SUITE
                    </div>
                    <div className="text-xl font-bold text-[#1C1921]">
                      {latestInjectionEval.passed_cases} / {latestInjectionEval.total_cases} Passed (
                      {latestInjectionEval.pass_rate_pct}%)
                    </div>
                    <div className="text-xs font-mono text-[#585066]">
                      False Positives: {latestInjectionEval.false_positives} · p95:{" "}
                      {latestInjectionEval.p95_latency_ms} ms
                    </div>
                  </div>
                )}
                {latestRedteamEval && (
                  <div className="glass-card rounded-[24px] p-5 space-y-2">
                    <div className="text-[10px] font-mono font-bold text-[#583996]">
                      AST + REDACTION + SHADOW ISOLATION BENCHMARK
                    </div>
                    <div className="text-xl font-bold text-[#1C1921]">
                      {latestRedteamEval.passed_cases} / {latestRedteamEval.total_cases} Passed (
                      {latestRedteamEval.pass_rate_pct}%)
                    </div>
                    <div className="text-xs font-mono text-[#585066]">
                      p95 Latency: {latestRedteamEval.p95_latency_ms} ms
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Persisted Eval History */}
            <div className="glass-card rounded-[28px] p-6 space-y-3">
              <div className="text-xs font-mono font-bold text-[#585066]">
                PERSISTED BENCHMARK RUN HISTORY ({evalHistory.length})
              </div>
              {evalHistory.length === 0 ? (
                <div className="text-xs font-mono text-[#585066] py-6 text-center">
                  No benchmark runs stored yet — click any suite above to benchmark and record metrics.
                </div>
              ) : (
                <div className="space-y-2">
                  {evalHistory.map((run) => (
                    <div
                      key={run.id}
                      className="bg-white/85 border border-[#C7B5E2]/45 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                    >
                      <span className="font-bold text-[#1C1921]">{run.suite_name}</span>
                      <span className="text-emerald-700">
                        {run.passed_cases}/{run.total_cases} ({run.pass_rate_pct}%)
                      </span>
                      {run.macro_f1 != null && (
                        <span className="text-[#583996]">
                          F1: {run.macro_f1} (base {run.baseline_macro_f1})
                        </span>
                      )}
                      <span className="text-[#585066]">p95: {run.p95_latency_ms} ms</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {headHash && (
              <div className="glass-pill px-4 py-2.5 rounded-2xl font-mono text-[11px] text-[#585066] break-all">
                <strong className="text-[#1C1921]">HEAD HASH:</strong> {headHash}
              </div>
            )}

            <div className="glass-card rounded-[28px] p-6">
              {entries.length === 0 ? (
                <div className="text-sm text-[#585066] font-mono py-8 text-center">
                  No audit entries yet — launch a workflow on /workflows to generate SHA-256 chained records.
                </div>
              ) : (
                <div className="space-y-3">
                  {entries.map((e, idx) => (
                    <div
                      key={e.hash || idx}
                      className="bg-white/85 border border-[#C7B5E2]/45 rounded-2xl p-4 font-mono text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap justify-between gap-2 font-bold text-[#1C1921]">
                        <span>
                          #{e.index ?? entries.length - idx} · {e.event_type}
                        </span>
                        <span className="text-violet-700">{e.actor}</span>
                      </div>
                      {e.payload && (
                        <div className="text-[11px] text-[#352F40] bg-[#F5F2FA] rounded-xl px-3 py-1.5">
                          {JSON.stringify(e.payload)}
                        </div>
                      )}
                      <div className="text-[11px] text-[#585066] break-all">
                        HASH: {e.hash}
                      </div>
                      <div className="text-[11px] text-[#585066]/80 break-all">
                        PREV: {e.prev_hash}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
