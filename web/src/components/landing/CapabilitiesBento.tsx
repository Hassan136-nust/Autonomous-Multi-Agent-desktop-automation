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
  MousePointer2,
  Play,
  Search,
  ShieldAlert,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";
import MoltenMetal from "@/components/ui/MoltenMetal";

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
    fixPreview: "✓ Applied UnitOfWork atomic context guard in Shadow CoW",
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

const AUTO_SCAN_PRESETS = [
  {
    cmd: "rm -rf C:\\Windows\\System32",
    score: 98,
    verdict: "BLOCKED BY AST PARSER",
    detail: "Destructive OS root binary forbidden by zero-trust policy",
  },
  {
    cmd: "pytest tests/test_risk_engine.py",
    score: 12,
    verdict: "LOW RISK · AUTO-ALLOW",
    detail: "Verified test command · Logged to SHA-256 ledger",
  },
  {
    cmd: "deploy_config(prod_gateway)",
    score: 68,
    verdict: "HIGH RISK · HITL PAUSE",
    detail: "Production mutation staged in Copy-on-Write Shadow Overlay",
  },
];

const DESKTOP_SLOTS = [
  { id: "s1", label: "VS Code · Diff", state: "PROMOTED" },
  { id: "s2", label: "Chrome · ERP", state: "APPROVE" },
  { id: "s3", label: "Term · pytest", state: "RUNNING" },
  { id: "s4", label: "OS · Sys32 Del", state: "BLOCKED" },
];

const IMPACT_ORDER = ["safety", "speed", "audit"] as const;

export const CapabilitiesBento: React.FC = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // Card 1 state
  const [filterTab, setFilterTab] = useState<"all" | "fixed" | "blocked">("all");
  const [activeRowIdx, setActiveRowIdx] = useState(0);

  // Card 2 state (Terminal | IDE Diff | Desktop OS)
  const [devMode, setDevMode] = useState<"terminal" | "diff" | "desktop">("diff");
  const [patchStep, setPatchStep] = useState(0);

  // Card 3 state (Auto-cycling AST Scanner)
  const [scanPresetIdx, setScanPresetIdx] = useState(0);
  const [scanInput, setScanInput] = useState(AUTO_SCAN_PRESETS[0].cmd);
  const [scanResult, setScanResult] = useState(AUTO_SCAN_PRESETS[0]);
  const [userEditedScan, setUserEditedScan] = useState(false);

  // Card 4 state (Auto-moving Desktop Pointer + State Cycle)
  const [cursorSlot, setCursorSlot] = useState(0);
  const [desktopStates, setDesktopStates] = useState(DESKTOP_SLOTS);

  // Card 5 state (Auto-cycling SLO Impact Tabs)
  const [impactIdx, setImpactIdx] = useState(0);
  const impactTab = IMPACT_ORDER[impactIdx];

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

  // Continuous live multi-card animation scheduler
  useEffect(() => {
    const fastTimer = setInterval(() => {
      setPatchStep((prev) => (prev + 1) % 3);
      setActiveRowIdx((prev) => (prev + 1) % GUARD_EVENTS.length);
      setCursorSlot((prev) => (prev + 1) % DESKTOP_SLOTS.length);
    }, 2200);

    const slowTimer = setInterval(() => {
      setImpactIdx((prev) => (prev + 1) % IMPACT_ORDER.length);
      if (!userEditedScan) {
        setScanPresetIdx((prev) => {
          const next = (prev + 1) % AUTO_SCAN_PRESETS.length;
          setScanInput(AUTO_SCAN_PRESETS[next].cmd);
          setScanResult(AUTO_SCAN_PRESETS[next]);
          return next;
        });
      }
    }, 3400);

    return () => {
      clearInterval(fastTimer);
      clearInterval(slowTimer);
    };
  }, [userEditedScan]);

  const filteredEvents = GUARD_EVENTS.filter((e) =>
    filterTab === "all" ? true : e.category === filterTab
  );

  const handleManualScan = (presetCmd?: string) => {
    setUserEditedScan(true);
    const query = (presetCmd ?? scanInput).toLowerCase();
    if (presetCmd) setScanInput(presetCmd);
    if (query.includes("rm -rf") || query.includes("system32") || query.includes("format")) {
      setScanResult(AUTO_SCAN_PRESETS[0]);
    } else if (query.includes("pytest") || query.includes("git") || query.includes("read")) {
      setScanResult(AUTO_SCAN_PRESETS[1]);
    } else {
      setScanResult(AUTO_SCAN_PRESETS[2]);
    }
  };

  const toggleSlotApproval = (id: string) => {
    setDesktopStates((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, state: s.state === "APPROVE" ? "APPROVED ✓" : "APPROVE" } : s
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
            Watch agents catch IDE errors in real time, verify shell commands with AST parsing,
            and manipulate desktop windows safely under human governance.
          </p>
        </div>

        {/* 5-Card Interactive HUNTR Bento Grid */}
        <div ref={gridRef} className="grid grid-cols-12 gap-6 items-stretch">
          {/* =================================================================
              CARD 1 (7 Cols): REVERTED MoltenMetal WebGL Shader Backdrop + Live Stream Text
             ================================================================= */}
          <div className="col-span-12 lg:col-span-7 relative rounded-[30px] bg-[#161224] text-white p-7 flex flex-col justify-between shadow-2xl border border-white/15 overflow-hidden">
            {/* Restored Liquid WebGL MoltenMetal Background */}
            <div className="absolute inset-0 opacity-60 pointer-events-none">
              <MoltenMetal speed={0.45} />
            </div>

            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/20 font-mono text-[10px] font-bold tracking-wider text-purple-200">
                  <Activity className="w-3.5 h-3.5 text-purple-300 animate-pulse" />
                  <span>OGL WEBGL SHADER · AUTONOMOUS GUARD STREAM</span>
                </div>

                <div className="flex items-center gap-1 bg-black/40 backdrop-blur-md p-1 rounded-full border border-white/15 text-[11px] font-medium">
                  {(["all", "fixed", "blocked"] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setFilterTab(tab)}
                      className={`px-3 py-1 rounded-full capitalize transition-all cursor-pointer ${
                        filterTab === tab
                          ? "bg-white text-[#161224] font-semibold"
                          : "text-white/70 hover:text-white"
                      }`}
                    >
                      {tab === "all" ? "All" : tab === "fixed" ? "Auto-Fixed" : "Blocked"}
                    </button>
                  ))}
                </div>
              </div>

              <h3 className="text-2xl sm:text-3xl font-bold tracking-tight mb-5 drop-shadow-sm">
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
                      className={`rounded-2xl p-4 border backdrop-blur-md transition-all cursor-pointer flex items-center justify-between gap-4 ${
                        isHighlighted
                          ? "bg-black/55 border-purple-300/70 shadow-lg"
                          : "bg-black/35 border-white/15 hover:bg-black/45"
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
                          <div className="text-xs text-white/75 truncate">{ev.subtitle}</div>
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
                        <div className="text-xs font-mono font-bold text-purple-200">
                          {ev.risk}
                        </div>
                        <div className="text-[11px] font-mono text-emerald-300 flex items-center justify-end gap-1 mt-0.5">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{ev.status}</span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            <div className="relative z-10 pt-5 mt-5 border-t border-white/20 flex items-center justify-between font-mono text-xs text-white/80">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>380+ AST &amp; IDE checks/min · Transactional Outbox</span>
              </div>
              <span className="text-purple-200 flex items-center gap-1 font-semibold">
                Live Pipeline <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          {/* =================================================================
              CARD 2 (5 Cols, Lavender #DDD2EE): Larger Live IDE / Terminal / Desktop Simulator
             ================================================================= */}
          <div className="col-span-12 lg:col-span-5 rounded-[30px] bg-[#DDD2EE] text-[#1C1921] p-7 flex flex-col justify-between shadow-xl border border-white/70">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 font-mono text-[10px] font-bold tracking-wider text-purple-900 mb-3">
                <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                <span>SELF-HEALING WORKER AGENT</span>
              </div>
              <h3 className="text-2xl font-bold tracking-tight">
                Live Code, Terminal &amp; Desktop
              </h3>
              <p className="text-xs text-[#585066] mt-1 mb-4">
                Detects compile errors, rewrites code safely, and drives desktop windows.
              </p>

              {/* 3-Tab Mode Selector */}
              <div className="bg-white/75 p-1.5 rounded-2xl grid grid-cols-3 gap-1 mb-4">
                {[
                  { id: "diff", label: "IDE Code", icon: Code2 },
                  { id: "terminal", label: "Terminal", icon: Terminal },
                  { id: "desktop", label: "Desktop", icon: Monitor },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = devMode === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setDevMode(t.id as any)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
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

              {/* Taller macOS-style IDE / Terminal / Desktop Viewport */}
              <div className="rounded-2xl bg-[#0F0C18] text-white border border-white/15 shadow-xl overflow-hidden min-h-[250px] flex flex-col justify-between">
                {/* Window Chrome Topbar */}
                <div className="px-4 py-2.5 bg-white/5 border-b border-white/10 flex items-center justify-between font-mono text-[10px]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span className="ml-2 text-white/60">
                      {devMode === "diff"
                        ? "tools.py — VS Code Shadow"
                        : devMode === "terminal"
                        ? "bash — orrery-runner"
                        : "desktop-companion — X:412 Y:288"}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold">
                    {patchStep === 0 ? "SCANNING" : patchStep === 1 ? "PATCHING" : "VERIFIED ✓"}
                  </span>
                </div>

                {/* Live Animated Body */}
                <div className="p-4 font-mono text-[11px] flex-1 flex flex-col justify-center">
                  <AnimatePresence mode="wait">
                    {devMode === "diff" && (
                      <motion.div
                        key={`ide-${patchStep}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="space-y-1.5"
                      >
                        <div className="text-slate-400">
                          <span className="text-slate-600 mr-3">12</span>@tool
                        </div>
                        <div className="text-slate-300">
                          <span className="text-slate-600 mr-3">13</span>async def run_cmd(cmd: str):
                        </div>
                        {patchStep === 0 ? (
                          <div className="bg-rose-500/20 border-l-2 border-rose-400 px-2 py-1 text-rose-300">
                            <span className="text-rose-400 mr-2">14</span>
                            return subprocess.run(cmd) # ❌ Error: Unsafe Shell!
                          </div>
                        ) : patchStep === 1 ? (
                          <div className="bg-amber-500/20 border-l-2 border-amber-400 px-2 py-1 text-amber-200 animate-pulse">
                            <span className="text-amber-400 mr-2">14</span>
                            ⚡ Worker Agent patching with AST Guard...
                          </div>
                        ) : (
                          <div className="bg-emerald-500/20 border-l-2 border-emerald-400 px-2 py-1 text-emerald-300">
                            <span className="text-emerald-400 mr-2">14</span>
                            + return CommandSafetyParser.analyze(cmd) # ✓ SAFE
                          </div>
                        )}
                        <div className="text-slate-400">
                          <span className="text-slate-600 mr-3">15</span># Shadow CoW: Clean
                        </div>
                      </motion.div>
                    )}

                    {devMode === "terminal" && (
                      <motion.div
                        key={`term-${patchStep}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="space-y-2"
                      >
                        <div className="text-purple-300">$ .\venv\Scripts\pytest.exe tests -v</div>
                        {patchStep === 0 && (
                          <div className="text-rose-400 space-y-1">
                            <div>FAILED tests/test_tools.py::test_ast_check</div>
                            <div className="text-[10px] text-rose-300/80">
                              ImportError: cannot import name &apos;CommandASTParser&apos;
                            </div>
                          </div>
                        )}
                        {patchStep === 1 && (
                          <div className="text-amber-300 space-y-1">
                            <div>⚡ Agent Worker: Detected broken symbol</div>
                            <div className="text-[10px] text-amber-200/80">
                              Patching tools.py -&gt; CommandSafetyParser.analyze()
                            </div>
                          </div>
                        )}
                        {patchStep === 2 && (
                          <div className="text-emerald-400 space-y-1">
                            <div>✓ 22 passed in 6.49s</div>
                            <div className="text-[10px] text-emerald-300/80">
                              Audit Ledger updated · Zero regressions
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}

                    {devMode === "desktop" && (
                      <motion.div
                        key={`desk-${patchStep}`}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        className="relative rounded-xl border border-white/10 bg-white/5 p-3.5 h-36 flex flex-col justify-between overflow-hidden"
                      >
                        <div className="flex justify-between text-[10px] text-purple-300">
                          <span>OS UIAutomation Frame</span>
                          <span>60 FPS</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 my-1">
                          <div className={`p-2 rounded-lg border text-[10px] ${patchStep === 0 ? "border-purple-400 bg-purple-500/20" : "border-white/10 bg-white/5"}`}>
                            VS Code Editor
                          </div>
                          <div className={`p-2 rounded-lg border text-[10px] ${patchStep === 1 ? "border-emerald-400 bg-emerald-500/20" : "border-white/10 bg-white/5"}`}>
                            Playwright Browser
                          </div>
                        </div>
                        <motion.div
                          animate={{
                            x: patchStep === 0 ? 28 : patchStep === 1 ? 165 : 105,
                            y: patchStep === 2 ? -6 : -34,
                          }}
                          transition={{ type: "spring", stiffness: 180, damping: 18 }}
                          className="absolute bottom-3 left-4 flex items-center gap-1 text-amber-300 pointer-events-none"
                        >
                          <MousePointer2 className="w-4 h-4 fill-amber-300" />
                          <span className="text-[9px] bg-black/80 px-1.5 py-0.5 rounded">Agent Cursor</span>
                        </motion.div>
                        <div className="text-[10px] text-emerald-300">
                          {patchStep === 0 && "→ Focusing VS Code diff panel"}
                          {patchStep === 1 && "→ Running Playwright ERP verify"}
                          {patchStep === 2 && "→ Staging screenshot artifact"}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Progress Strip */}
                <div className="px-4 pb-3 flex items-center justify-between text-[10px] font-mono text-white/50">
                  <span>Shadow CoW: Active</span>
                  <div className="w-28 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <motion.div
                      animate={{ width: patchStep === 0 ? "35%" : patchStep === 1 ? "70%" : "100%" }}
                      className="h-full bg-gradient-to-r from-purple-400 to-emerald-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={() => setPatchStep((p) => (p + 1) % 3)}
              className="mt-4 w-full bg-[#161224] text-white py-3 rounded-2xl font-mono text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#231D38] transition-all cursor-pointer shadow-md"
            >
              <Play className="w-3.5 h-3.5" />
              Trigger Live Error -&gt; Auto-Patch
            </motion.button>
          </div>

          {/* =================================================================
              CARD 3 (4 Cols, White): Auto-Scanning Pre-Execution Risk Inspector
             ================================================================= */}
          <div className="col-span-12 lg:col-span-4 rounded-[30px] bg-white text-[#1C1921] p-7 flex flex-col justify-between shadow-xl border border-[#C7B5E2]/40">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 font-mono text-[10px] font-bold text-purple-900 mb-4">
                <ShieldAlert className="w-3.5 h-3.5 text-purple-700" />
                <span>PRE-EXECUTION AST SCANNER</span>
              </span>
              <h3 className="text-xl font-bold tracking-tight">Real-Time Risk Check</h3>
              <p className="text-xs text-[#585066] mt-1 mb-4">
                Continuously scores commands via 5-factor mathematical risk formulas.
              </p>

              <div className="flex items-center gap-2 p-1.5 pl-3.5 rounded-2xl border border-slate-200 bg-slate-50 mb-4">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  className="bg-transparent text-xs font-mono w-full focus:outline-none text-[#1C1921]"
                />
                <button
                  onClick={() => handleManualScan()}
                  className="bg-[#161224] text-white px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Scan
                </button>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-dashed border-[#C7B5E2] bg-[#F5F2FA]/80 p-4 text-center space-y-1.5">
                {/* Continuous Scanning Laser Sweep */}
                <motion.div
                  animate={{ y: [-10, 95, -10] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-purple-500 to-transparent opacity-60 pointer-events-none"
                />
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${scanResult.verdict}-${scanPresetIdx}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                  >
                    <div className="font-mono text-3xl font-extrabold text-purple-800">
                      {scanResult.score} <span className="text-xs font-normal text-[#585066]">/ 100</span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-[#1C1921] mt-1">
                      {scanResult.verdict}
                    </div>
                    <div className="text-[11px] text-[#585066] mt-0.5">{scanResult.detail}</div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-4 mt-4 border-t border-slate-100">
              {AUTO_SCAN_PRESETS.map((p) => (
                <button
                  key={p.cmd}
                  onClick={() => handleManualScan(p.cmd)}
                  className="px-2.5 py-1 rounded-lg bg-[#F5F2FA] hover:bg-[#EBE4F7] font-mono text-[10px] text-[#585066] cursor-pointer truncate max-w-[140px]"
                >
                  {p.cmd}
                </button>
              ))}
            </div>
          </div>

          {/* =================================================================
              CARD 4 (4 Cols, Dark #161224): Continuously Animated Desktop Slots
             ================================================================= */}
          <div className="col-span-12 lg:col-span-4 rounded-[30px] bg-[#161224] text-white p-7 flex flex-col justify-between shadow-xl border border-white/10">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] font-bold text-purple-300 mb-4">
                <Monitor className="w-3.5 h-3.5 text-purple-300 animate-pulse" />
                <span>DESKTOP &amp; BROWSER OS</span>
              </span>
              <h3 className="text-xl font-bold tracking-tight">Live Desktop Manipulation</h3>
              <p className="text-xs text-white/60 mt-1 mb-5">
                Autonomous cursor &amp; gesture control cycling across live desktop targets.
              </p>

              <div className="flex items-center justify-between font-mono text-[10px] text-white/50 mb-2.5">
                <span>LIVE OS TARGET SLOTS</span>
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  ACTIVE LOOP
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 relative">
                {desktopStates.map((slot, idx) => {
                  const focused = idx === cursorSlot;
                  return (
                    <motion.button
                      key={slot.id}
                      animate={{
                        scale: focused ? 1.03 : 1,
                        borderColor: focused ? "rgba(192,132,252,0.8)" : "rgba(255,255,255,0.1)",
                      }}
                      transition={{ duration: 0.25 }}
                      onClick={() => toggleSlotApproval(slot.id)}
                      className={`p-3 rounded-xl border text-left font-mono text-[10px] cursor-pointer relative overflow-hidden ${
                        focused ? "bg-white/15 shadow-lg" : "bg-white/5"
                      }`}
                    >
                      {focused && (
                        <motion.span
                          layoutId="slot-active-glow"
                          className="absolute inset-0 bg-purple-500/10 pointer-events-none"
                        />
                      )}
                      <div className="text-white font-semibold truncate relative z-10">{slot.label}</div>
                      <div
                        className={`mt-1 font-bold relative z-10 ${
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
              <span>Target #{cursorSlot + 1} Focused</span>
              <span className="text-purple-300">Click slot to toggle &rarr;</span>
            </div>
          </div>

          {/* =================================================================
              CARD 5 (4 Cols, Lavender #DDD2EE): Auto-Cycling Impact & Animated Bars
             ================================================================= */}
          <div className="col-span-12 lg:col-span-4 rounded-[30px] bg-[#DDD2EE] text-[#1C1921] p-7 flex flex-col justify-between shadow-xl border border-white/70">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 font-mono text-[10px] font-bold text-purple-900 mb-4">
                <TrendingUp className="w-3.5 h-3.5 text-purple-700" />
                <span>SYSTEM SLO TELEMETRY</span>
              </span>
              <h3 className="text-xl font-bold tracking-tight mb-4">Autonomous Impact</h3>

              <div className="bg-white/75 p-1 rounded-xl grid grid-cols-3 gap-1 mb-5 font-mono text-[10px]">
                {IMPACT_ORDER.map((tab, i) => (
                  <button
                    key={tab}
                    onClick={() => setImpactIdx(i)}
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

              <AnimatePresence mode="wait">
                <motion.div
                  key={impactTab}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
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
              </AnimatePresence>
            </div>

            {/* Continuously Breathing & Rising Bar Chart */}
            <div className="flex items-end gap-2 h-20 pt-4">
              {impactMetrics.bars.map((h, i) => (
                <motion.div
                  key={`${impactTab}-${i}`}
                  initial={{ height: "18%" }}
                  animate={{ height: [`${Math.max(15, h - 10)}%`, `${h}%`, `${Math.max(20, h - 6)}%`] }}
                  transition={{
                    duration: 2.4,
                    repeat: Infinity,
                    repeatType: "reverse",
                    delay: i * 0.12,
                    ease: "easeInOut",
                  }}
                  className={`flex-1 rounded-t-lg ${
                    i === impactMetrics.bars.length - 1 ? "bg-[#161224]" : "bg-white/85"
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
