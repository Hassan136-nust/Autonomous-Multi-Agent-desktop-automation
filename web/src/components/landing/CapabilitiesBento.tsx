"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Cpu,
  Monitor,
  Play,
  Search,
  ShieldAlert,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface GuardEvent {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  risk: string;
  status: string;
  category: "fixed" | "blocked";
  fixPreview: string;
}

const GUARD_EVENTS: GuardEvent[] = [
  {
    id: "e1",
    tag: "IDE",
    title: "workflow_service.py",
    subtitle: "Unhandled async DB rollback on line 42 -> Auto-patched via UoW",
    risk: "18/100 Risk",
    status: "Auto-Fixed",
    category: "fixed",
    fixPreview: "✓ Applied UnitOfWork context guard in Shadow CoW",
  },
  {
    id: "e2",
    tag: "SH",
    title: "rm -rf C:\\Windows\\System32",
    subtitle: "Destructive OS root mutation intercepted by AST Parser",
    risk: "98/100 Risk",
    category: "blocked",
    status: "Blocked by AST",
    fixPreview: "⛔ Denied before desktop shell execution",
  },
  {
    id: "e3",
    tag: "UI",
    title: "Desktop · Playwright ERP Form",
    subtitle: "Outbound invoice mutation requires Human Sign-Off",
    risk: "64/100 Risk",
    category: "blocked",
    status: "Awaiting Gesture",
    fixPreview: "🖐 Hold Thumbs-Up (1.5s) to approve action",
  },
];

const DESKTOP_SLOTS = [
  { id: "s1", label: "VS Code · Diff Patch", state: "PROMOTED", active: false },
  { id: "s2", label: "Chrome · ERP Portal", state: "APPROVE", active: true },
  { id: "s3", label: "Term · pytest suite", state: "RUNNING", active: true },
  { id: "s4", label: "OS · System32 Del", state: "BLOCKED", active: false },
];

export const CapabilitiesBento: React.FC = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // Card 1 state
  const [filterTab, setFilterTab] = useState<"all" | "fixed" | "blocked">("all");
  const [activeRowIdx, setActiveRowIdx] = useState(0);

  // Card 2 state (Terminal | IDE Diff | Desktop OS)
  const [devMode, setDevMode] = useState<"terminal" | "diff" | "desktop">("terminal");
  const [patchStep, setPatchStep] = useState(0);

  // Card 3 state (Live Command / Risk Inspector)
  const [scanInput, setScanInput] = useState("deploy_config(prod_gateway)");
  const [scanResult, setScanResult] = useState<{ score: number; verdict: string; detail: string }>({
    score: 68,
    verdict: "HIGH RISK · HITL PAUSE",
    detail: "Irreversible config write detected · Staged in Shadow Overlay",
  });
  const [isScanning, setIsScanning] = useState(false);

  // Card 4 state (Desktop Manipulation Slots)
  const [slots, setSlots] = useState(DESKTOP_SLOTS);
  const [cursorSlot, setCursorSlot] = useState(1);

  // Card 5 state (ROI / Impact Metric Tabs)
  const [impactTab, setImpactTab] = useState<"safety" | "speed" | "audit">("safety");

  useGSAP(
    () => {
      if (!gridRef.current) return;
      gsap.fromTo(
        gridRef.current.children,
        { opacity: 0, y: 40, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.75,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: gridRef.current,
            start: "top 82%",
            toggleActions: "play none none reverse",
          },
        }
      );
    },
    { scope: sectionRef }
  );

  // Live continuous animation loops for code-fixing, terminal checking, and desktop focus
  useEffect(() => {
    const interval = setInterval(() => {
      setPatchStep((prev) => (prev + 1) % 3);
      setActiveRowIdx((prev) => (prev + 1) % GUARD_EVENTS.length);
      setCursorSlot((prev) => (prev + 1) % DESKTOP_SLOTS.length);
    }, 2400);
    return () => clearInterval(interval);
  }, []);

  const filteredEvents = GUARD_EVENTS.filter((e) =>
    filterTab === "all" ? true : e.category === filterTab
  );

  const handleRunScan = (preset?: string) => {
    const query = (preset ?? scanInput).toLowerCase();
    if (preset) setScanInput(preset);
    setIsScanning(true);
    setTimeout(() => {
      if (query.includes("rm -rf") || query.includes("system32") || query.includes("format")) {
        setScanResult({
          score: 98,
          verdict: "BLOCKED BY AST PARSER",
          detail: "Destructive filesystem binary forbidden by zero-trust policy",
        });
      } else if (query.includes("pytest") || query.includes("git status") || query.includes("read")) {
        setScanResult({
          score: 12,
          verdict: "LOW RISK · AUTO-ALLOW",
          detail: "Read-only / verified test command · Logged to SHA-256 ledger",
        });
      } else {
        setScanResult({
          score: 68,
          verdict: "HIGH RISK · HITL PAUSE",
          detail: "External/production mutation staged in Shadow Workspace CoW",
        });
      }
      setIsScanning(false);
    }, 450);
  };

  const toggleSlotApproval = (id: string) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, state: s.state === "APPROVE" ? "APPROVED ✓" : s.state }
          : s
      )
    );
  };

  const impactMetrics = {
    safety: {
      val: "99.8%",
      delta: "+100% AST & Canary Protection",
      sub: "Zero Unapproved OS Mutations",
      bars: [42, 65, 58, 82, 74, 92, 100],
    },
    speed: {
      val: "18ms",
      delta: "380 tok/s Groq LPU + <25ms API",
      sub: "P95 Policy Gate Evaluation",
      bars: [60, 72, 85, 78, 94, 88, 96],
    },
    audit: {
      val: "SHA-256",
      delta: "100% Cryptographic Chain",
      sub: "Transactional Outbox Verified",
      bars: [50, 68, 75, 84, 90, 95, 100],
    },
  }[impactTab];

  return (
    <section
      id="capabilities"
      ref={sectionRef}
      className="relative w-full bg-[#F5F2FA] py-20 border-t border-slate-200/60 overflow-hidden"
    >
      <div className="relative w-full max-w-7xl mx-auto px-6">
        <div className="flex flex-col items-center text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-100 text-purple-900 border border-purple-200 text-xs font-bold tracking-wider uppercase mb-4 shadow-sm">
            <Cpu className="w-3.5 h-3.5 text-purple-600" />
            <span>AUTONOMOUS LIVE WORKBENCH</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-light text-[#1C1921] tracking-tight">
            Live Code Checking, <span className="font-semibold">Terminal &amp; Desktop Control</span>
          </h2>
          <p className="text-sm sm:text-base text-[#585066] mt-4 max-w-2xl">
            Watch agents catch IDE errors, verify shell commands with AST parsing, and
            manipulate desktop workflows safely in real time.
          </p>
        </div>

        {/* 5-Card Interactive HUNTR Bento Grid */}
        <div ref={gridRef} className="grid grid-cols-12 gap-6 items-stretch">
          {/* =================================================================
              CARD 1 (7 Cols, Dark #161224): Live Code & Shell Guard Stream
             ================================================================= */}
          <div className="col-span-12 lg:col-span-7 rounded-[30px] bg-[#161224] text-white p-7 flex flex-col justify-between shadow-2xl border border-white/10">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] font-bold tracking-wider text-purple-300">
                  <Activity className="w-3.5 h-3.5 text-purple-400 animate-pulse" />
                  <span>AUTONOMOUS CODE &amp; SHELL GUARD</span>
                </div>

                <div className="flex items-center gap-1 bg-white/5 p-1 rounded-full border border-white/10 text-[11px] font-medium">
                  {(["all", "fixed", "blocked"] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setFilterTab(tab)}
                      className={`px-3 py-1 rounded-full capitalize transition-all cursor-pointer ${
                        filterTab === tab
                          ? "bg-white text-[#161224] font-semibold"
                          : "text-white/60 hover:text-white"
                      }`}
                    >
                      {tab === "all" ? "All" : tab === "fixed" ? "Auto-Fixed" : "Blocked"}
                    </button>
                  ))}
                </div>
              </div>

              <h3 className="text-2xl font-bold tracking-tight mb-5">
                Real-Time Verification Stream
              </h3>

              <div className="space-y-3">
                {filteredEvents.map((ev, idx) => {
                  const isHighlighted = idx === activeRowIdx % filteredEvents.length;
                  return (
                    <motion.div
                      key={ev.id}
                      layout
                      whileHover={{ scale: 1.01 }}
                      onClick={() => setActiveRowIdx(idx)}
                      className={`rounded-2xl p-4 border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                        isHighlighted
                          ? "bg-white/12 border-purple-400/50 shadow-lg"
                          : "bg-white/5 border-white/10 hover:bg-white/8"
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#D8CBEB] text-[#161224] font-mono font-bold text-xs flex items-center justify-center shrink-0">
                          {ev.tag}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-white truncate">
                            {ev.title}
                          </div>
                          <div className="text-xs text-white/60 truncate">{ev.subtitle}</div>
                          {isHighlighted && (
                            <motion.div
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="text-[11px] font-mono text-emerald-300 mt-1"
                            >
                              {ev.fixPreview}
                            </motion.div>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-bold text-purple-300">
                          {ev.risk}
                        </div>
                        <div className="text-[11px] font-mono text-emerald-400 flex items-center justify-end gap-1 mt-0.5">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{ev.status}</span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-white/10 flex items-center justify-between font-mono text-xs text-white/60">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>380+ AST &amp; IDE checks/min</span>
              </div>
              <span className="text-purple-300 flex items-center gap-1">
                Live Pipeline <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          {/* =================================================================
              CARD 2 (5 Cols, Lavender #DDD2EE): Live IDE / Terminal Auto-Fixer
             ================================================================= */}
          <div className="col-span-12 lg:col-span-5 rounded-[30px] bg-[#DDD2EE] text-[#1C1921] p-7 flex flex-col justify-between shadow-xl border border-white/70">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 font-mono text-[10px] font-bold tracking-wider text-purple-900 mb-4">
                <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                <span>SELF-HEALING WORKER AGENT</span>
              </div>
              <h3 className="text-2xl font-bold tracking-tight">
                Live IDE &amp; Terminal Execution
              </h3>
              <p className="text-xs text-[#585066] mt-1 mb-5">
                Detects compile/runtime errors and stages verified diffs automatically.
              </p>

              {/* 3-Tab Switcher */}
              <div className="bg-white/75 p-1.5 rounded-2xl grid grid-cols-3 gap-1 mb-4">
                {[
                  { id: "terminal", label: "Terminal", icon: Terminal },
                  { id: "diff", label: "IDE Diff", icon: Code2 },
                  { id: "desktop", label: "Desktop", icon: Monitor },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = devMode === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setDevMode(t.id as any)}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? "bg-[#161224] text-white shadow-sm"
                          : "text-[#585066] hover:text-[#1C1921]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Animated White Code Card */}
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-purple-200/60 font-mono text-xs space-y-3 min-h-[145px] flex flex-col justify-between">
                <AnimatePresence mode="wait">
                  {devMode === "terminal" && (
                    <motion.div
                      key={`term-${patchStep}`}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 8 }}
                      className="space-y-1.5"
                    >
                      <div className="flex justify-between text-[11px]">
                        <span className="font-bold text-purple-800">&gt;_ pytest tests/</span>
                        <span className="text-emerald-700 font-bold">
                          {patchStep === 0
                            ? "Error on L42"
                            : patchStep === 1
                            ? "Patching AST..."
                            : "22/22 PASSED"}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#585066] bg-[#F5F2FA] p-2.5 rounded-xl">
                        {patchStep === 0 && "❌ ImportError: CommandASTParser not found"}
                        {patchStep === 1 && "⚡ Worker Agent: Rewriting import -> CommandSafetyParser"}
                        {patchStep === 2 && "✅ Re-ran suite: 22 passed in 6.49s (Shadow CoW clean)"}
                      </div>
                    </motion.div>
                  )}

                  {devMode === "diff" && (
                    <motion.div
                      key="diff"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-1 text-[11px]"
                    >
                      <div className="text-purple-800 font-bold">app/agents/tools.py</div>
                      <div className="bg-rose-50 text-rose-700 px-2 py-1 rounded">
                        - from app.risk_engine import unsafe_exec
                      </div>
                      <div className="bg-emerald-50 text-emerald-700 px-2 py-1 rounded">
                        + from app.risk_engine import CommandSafetyParser
                      </div>
                    </motion.div>
                  )}

                  {devMode === "desktop" && (
                    <motion.div
                      key="desktop"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="space-y-1.5 text-[11px]"
                    >
                      <div className="text-purple-800 font-bold">DESKTOP COMPANION STREAM</div>
                      <div className="text-[#585066]">
                        1. Focused window: <span className="text-[#1C1921] font-bold">VS Code</span>
                      </div>
                      <div className="text-[#585066]">
                        2. Triggered: <span className="text-emerald-700 font-bold">Playwright Verify</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex justify-between text-[10px] text-[#585066] pt-2 border-t border-slate-100">
                  <span>Shadow CoW: Verified</span>
                  <span>Latency: 18ms</span>
                </div>
              </div>
            </div>

            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={() => setPatchStep((p) => (p + 1) % 3)}
              className="mt-5 w-full bg-[#161224] text-white py-3 rounded-2xl font-mono text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#231D38] transition-all cursor-pointer shadow-md"
            >
              <Play className="w-3.5 h-3.5" />
              Simulate Error -&gt; Live Auto-Fix
            </motion.button>
          </div>

          {/* =================================================================
              CARD 3 (4 Cols, Crisp White): Real-Time AST & Target Inspector
             ================================================================= */}
          <div className="col-span-12 lg:col-span-4 rounded-[30px] bg-white text-[#1C1921] p-7 flex flex-col justify-between shadow-xl border border-[#C7B5E2]/40">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 font-mono text-[10px] font-bold text-purple-900 mb-4">
                <ShieldAlert className="w-3.5 h-3.5 text-purple-700" />
                <span>PRE-EXECUTION AST SCANNER</span>
              </span>
              <h3 className="text-xl font-bold tracking-tight">Real-Time Risk Check</h3>
              <p className="text-xs text-[#585066] mt-1 mb-4">
                Deterministic 5-factor formula validates any OS command before execution.
              </p>

              {/* Search/Inspect Input Box */}
              <div className="flex items-center gap-2 p-1.5 pl-3.5 rounded-2xl border border-slate-200 bg-slate-50 mb-4">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  className="bg-transparent text-xs font-mono w-full focus:outline-none text-[#1C1921]"
                />
                <button
                  onClick={() => handleRunScan()}
                  className="bg-[#161224] text-white px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer hover:bg-[#28213D]"
                >
                  {isScanning ? "..." : "Scan"}
                </button>
              </div>

              <motion.div
                key={scanResult.verdict}
                initial={{ opacity: 0.6, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-2xl border border-dashed border-[#C7B5E2] bg-[#F5F2FA]/70 p-4 text-center space-y-1.5"
              >
                <div className="font-mono text-2xl font-bold text-purple-800">
                  {scanResult.score} <span className="text-xs font-normal text-[#585066]">/ 100</span>
                </div>
                <div className="font-mono text-[11px] font-bold text-[#1C1921]">
                  {scanResult.verdict}
                </div>
                <div className="text-[11px] text-[#585066]">{scanResult.detail}</div>
              </motion.div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-4 mt-4 border-t border-slate-100">
              {["rm -rf C:\\Windows", "pytest tests/", "deploy(prod)"].map((cmd) => (
                <button
                  key={cmd}
                  onClick={() => handleRunScan(cmd)}
                  className="px-2.5 py-1 rounded-lg bg-[#F5F2FA] hover:bg-[#EBE4F7] font-mono text-[10px] text-[#585066] cursor-pointer transition-colors"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>

          {/* =================================================================
              CARD 4 (4 Cols, Dark #161224): Real-Time Desktop Manipulation
             ================================================================= */}
          <div className="col-span-12 lg:col-span-4 rounded-[30px] bg-[#161224] text-white p-7 flex flex-col justify-between shadow-xl border border-white/10">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] font-bold text-purple-300 mb-4">
                <Monitor className="w-3.5 h-3.5 text-purple-300" />
                <span>DESKTOP &amp; BROWSER OS</span>
              </span>
              <h3 className="text-xl font-bold tracking-tight">Live Desktop Control</h3>
              <p className="text-xs text-white/60 mt-1 mb-5">
                AI stages window, terminal, and browser tasks under instant gesture control.
              </p>

              <div className="flex items-center justify-between font-mono text-[10px] text-white/50 mb-2.5">
                <span>LIVE OS TARGET SLOTS</span>
                <span className="text-emerald-400 font-bold">SYNCHRONIZED</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {slots.map((slot, idx) => {
                  const focused = idx === cursorSlot;
                  return (
                    <motion.button
                      key={slot.id}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => toggleSlotApproval(slot.id)}
                      className={`p-3 rounded-xl border text-left font-mono text-[10px] transition-all cursor-pointer ${
                        focused
                          ? "bg-white/15 border-purple-400 shadow-md"
                          : "bg-white/5 border-white/10 hover:bg-white/10"
                      }`}
                    >
                      <div className="text-white font-semibold truncate">{slot.label}</div>
                      <div
                        className={`mt-1 font-bold ${
                          slot.state === "BLOCKED"
                            ? "text-rose-400"
                            : slot.state.includes("APPROV")
                            ? "text-purple-300"
                            : "text-emerald-400"
                        }`}
                      >
                        {slot.state}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between font-mono text-[11px] text-white/60">
              <span>Shadow Mode: Active</span>
              <span className="text-purple-300">Click slot to approve &rarr;</span>
            </div>
          </div>

          {/* =================================================================
              CARD 5 (4 Cols, Lavender #DDD2EE): Autonomous Impact & Metrics
             ================================================================= */}
          <div className="col-span-12 lg:col-span-4 rounded-[30px] bg-[#DDD2EE] text-[#1C1921] p-7 flex flex-col justify-between shadow-xl border border-white/70">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 font-mono text-[10px] font-bold text-purple-900 mb-4">
                <TrendingUp className="w-3.5 h-3.5 text-purple-700" />
                <span>SYSTEM SLO TELEMETRY</span>
              </span>
              <h3 className="text-xl font-bold tracking-tight mb-4">Autonomous Impact</h3>

              <div className="bg-white/75 p-1 rounded-xl grid grid-cols-3 gap-1 mb-5 font-mono text-[10px]">
                {(["safety", "speed", "audit"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setImpactTab(tab)}
                    className={`py-1.5 rounded-lg uppercase font-bold transition-all cursor-pointer ${
                      impactTab === tab
                        ? "bg-[#161224] text-white"
                        : "text-[#585066] hover:text-[#1C1921]"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <motion.div
                key={impactTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-1"
              >
                <div className="text-4xl font-extrabold font-mono tracking-tight text-[#161224]">
                  {impactMetrics.val}
                </div>
                <div className="font-mono text-xs font-bold text-purple-800">
                  &#9889; {impactMetrics.delta}
                </div>
                <div className="text-xs text-[#585066]">{impactMetrics.sub}</div>
              </motion.div>
            </div>

            {/* Animated Rising Bar Visual */}
            <div className="flex items-end gap-2 h-20 pt-4">
              {impactMetrics.bars.map((h, i) => (
                <motion.div
                  key={`${impactTab}-${i}`}
                  initial={{ height: "15%" }}
                  animate={{ height: `${h}%` }}
                  transition={{ duration: 0.5, delay: i * 0.05, ease: "easeOut" }}
                  className={`flex-1 rounded-t-lg ${
                    i === impactMetrics.bars.length - 1 ? "bg-[#161224]" : "bg-white/80"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
