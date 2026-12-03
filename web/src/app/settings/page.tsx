"use client";

import React, { useEffect, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { Globe, KeyRound, Laptop, Plus, RefreshCw, ShieldCheck } from "lucide-react";

export default function SettingsPage() {
  const [deviceName, setDeviceName] = useState("Hassan-Workstation");
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [policies, setPolicies] = useState<any[]>([]);
  const [domains, setDomains] = useState<string[]>([]);
  const [newDomain, setNewDomain] = useState("");

  const loadGovernance = async () => {
    try {
      const [pol, eg] = await Promise.all([
        apiFetch<any>("/api/v1/governance/policies"),
        apiFetch<any>("/api/v1/governance/egress"),
      ]);
      setPolicies(pol.rules || []);
      setDomains(eg.allowed_domains || []);
    } catch {
      // Backend offline fallback
    }
  };

  useEffect(() => {
    loadGovernance();
  }, []);

  const handleRequestPair = async () => {
    try {
      const res = await apiFetch<any>("/api/v1/auth/pair/request", {
        method: "POST",
        body: JSON.stringify({ user_id: "operator-default", device_name: deviceName }),
      });
      setPairingCode(res.pairing_code);
      toast.success("6-digit Companion pairing code generated!");
    } catch {
      toast.error("Failed to generate pairing code");
    }
  };

  const handleReloadPolicies = async () => {
    try {
      await apiFetch("/api/v1/governance/policies/reload", { method: "POST" });
      await loadGovernance();
      toast.success("YAML Policy rules reloaded!");
    } catch {
      toast.error("Failed to reload policies");
    }
  };

  const handleApproveDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomain.trim()) return;
    try {
      const res = await apiFetch<any>("/api/v1/governance/egress/approve", {
        method: "POST",
        body: JSON.stringify({ domain: newDomain.trim() }),
      });
      setDomains(res.allowed_domains || []);
      setNewDomain("");
      toast.success(`Approved outbound domain: ${res.domain}`);
    } catch (err: any) {
      toast.error(err?.message || "Invalid domain");
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-6xl mx-auto space-y-6">
        <header>
          <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
            ZERO-TRUST GOVERNANCE &amp; COMPANION
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
            Policy, Egress &amp; Device Pairing
          </h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 6-Digit Desktop Companion Pairing */}
          <div className="glass-card rounded-[28px] p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#585066]">
              <Laptop className="w-4 h-4 text-purple-700" />
              <span>DESKTOP COMPANION PAIRING (OUTBOUND TLS)</span>
            </div>
            <p className="text-xs text-[#585066]">
              Generate a single-use 6-digit pairing code to link your local desktop worker without opening inbound ports.
            </p>
            <div className="flex gap-2">
              <input
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                className="flex-1 px-4 py-2 rounded-full bg-white/80 border border-[#C7B5E2]/60 text-xs font-mono"
                placeholder="Workstation name"
              />
              <button
                onClick={handleRequestPair}
                className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#312B3B]"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Generate Code
              </button>
            </div>

            {pairingCode && (
              <div className="bg-[#0F0C18] text-white rounded-2xl p-5 text-center font-mono">
                <div className="text-[10px] text-purple-300 mb-1">SINGLE-USE PAIRING CODE</div>
                <div className="text-4xl font-extrabold tracking-[0.25em]">{pairingCode}</div>
                <div className="text-[10px] text-slate-400 mt-2">Expires in 10 minutes</div>
              </div>
            )}
          </div>

          {/* Outbound Egress Allow-List */}
          <div className="glass-card rounded-[28px] p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#585066]">
              <Globe className="w-4 h-4 text-emerald-700" />
              <span>OUTBOUND EGRESS DOMAIN ALLOW-LIST</span>
            </div>

            <form onSubmit={handleApproveDomain} className="flex gap-2">
              <input
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                placeholder="api.stripe.com"
                className="flex-1 px-4 py-2 rounded-full bg-white/80 border border-[#C7B5E2]/60 text-xs font-mono"
              />
              <button
                type="submit"
                className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1 cursor-pointer hover:bg-[#312B3B]"
              >
                <Plus className="w-3.5 h-3.5" /> Approve
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {domains.map((d) => (
                <span
                  key={d}
                  className="px-3 py-1 rounded-full bg-white/85 border border-[#C7B5E2]/50 font-mono text-[11px] font-semibold text-[#1C1921]"
                >
                  {d}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* YAML Policy-as-Code Rules */}
        <div className="glass-card rounded-[28px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#585066]">
              <ShieldCheck className="w-4 h-4 text-amber-700" />
              <span>POLICY-AS-CODE RULES (YAML)</span>
            </div>
            <button
              onClick={handleReloadPolicies}
              className="glass-pill px-4 py-1.5 rounded-full font-mono text-xs font-bold text-[#1C1921] flex items-center gap-1.5 hover:bg-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reload YAML
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {policies.map((r) => (
              <div
                key={r.id}
                className="bg-white/85 border border-[#C7B5E2]/50 rounded-2xl p-4 font-mono text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#1C1921] truncate">{r.id}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      r.decision === "BLOCKED"
                        ? "bg-rose-100 text-rose-700"
                        : r.decision === "REQUIRE_APPROVAL"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {r.decision}
                  </span>
                </div>
                <p className="text-[11px] text-[#585066] font-sans">{r.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
