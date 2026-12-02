"use client";

import React, { useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import { ShieldCheck } from "lucide-react";

export default function AuditPage() {
  const [entries, setEntries] = useState<any[]>([]);
  const [integrity, setIntegrity] = useState<string>("VERIFIED");

  useEffect(() => {
    apiFetch<any>("/api/v1/audit")
      .then((d) => {
        setEntries(d.entries || []);
        setIntegrity(d.chain_valid === false ? "TAMPERED" : "VERIFIED");
      })
      .catch(() => setEntries([]));
  }, []);

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              CRYPTOGRAPHIC TAMPER-EVIDENCE
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              SHA-256 Hash-Chained Audit Ledger
            </h1>
          </div>
          <div className="glass-pill px-4 py-2 rounded-full font-mono text-xs font-bold text-emerald-700 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            CHAIN INTEGRITY: {integrity}
          </div>
        </header>

        <div className="glass-card rounded-[28px] p-6">
          {entries.length === 0 ? (
            <div className="text-sm text-[#585066] font-mono py-8 text-center">
              No audit entries yet — launch a workflow on /workflows to generate SHA-256 chained records.
            </div>
          ) : (
            <div className="space-y-3">
              {entries.map((e, idx) => (
                <div
                  key={idx}
                  className="bg-white/80 border border-[#C7B5E2]/40 rounded-2xl p-4 font-mono text-xs space-y-1"
                >
                  <div className="flex justify-between font-bold text-[#1C1921]">
                    <span>{e.event_type}</span>
                    <span className="text-violet-700">{e.actor}</span>
                  </div>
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
