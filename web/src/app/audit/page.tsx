"use client";

import React, { useCallback, useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";

export default function AuditPage() {
  const [entries, setEntries] = useState<any[]>([]);
  const [integrity, setIntegrity] = useState<"VERIFIED" | "TAMPERED">("VERIFIED");
  const [headHash, setHeadHash] = useState<string>("");
  const [workflowFilter, setWorkflowFilter] = useState<string>("");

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
  }, [loadAudit]);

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
              CRYPTOGRAPHIC TAMPER-EVIDENCE · SHA-256 CHAIN
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              SHA-256 Hash-Chained Audit Ledger
            </h1>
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
      </div>
    </div>
  );
}
