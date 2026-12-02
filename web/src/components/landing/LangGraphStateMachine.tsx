"use client";

import React, { useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  GitBranch,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface StateNodeSpec {
  id: string;
  label: string;
  avatar: string;
  x: number;
  y: number;
  side: "center" | "left" | "right";
  enterThreshold: number;
  accent: string;
}

interface TransitionSpec {
  id: string;
  step: string;
  from: string;
  to: string;
  title: string;
  forwardPayload: string;
  returnPayload: string;
  statusTag: string;
  color: string;
}

const NODES: Record<string, StateNodeSpec> = {
  supervisor: {
    id: "supervisor",
    label: "Chief of Staff",
    avatar: "/robot.png",
    x: 450,
    y: 270,
    side: "center",
    enterThreshold: 0,
    accent: "#A855F7",
  },
  planner: {
    id: "planner",
    label: "Planner",
    avatar: "/agents/agent-supervisor.jpg",
    x: 135,
    y: 120,
    side: "left",
    enterThreshold: 0.02,
    accent: "#818CF8",
  },
  security: {
    id: "security",
    label: "Risk & Shield",
    avatar: "/agents/agent-security.jpg",
    x: 135,
    y: 415,
    side: "left",
    enterThreshold: 0.62,
    accent: "#F59E0B",
  },
  researcher: {
    id: "researcher",
    label: "Researcher",
    avatar: "/agents/agent-researcher.jpg",
    x: 765,
    y: 110,
    side: "right",
    enterThreshold: 0.18,
    accent: "#38BDF8",
  },
  worker: {
    id: "worker",
    label: "Worker CoW",
    avatar: "/agents/agent-worker.jpg",
    x: 785,
    y: 285,
    side: "right",
    enterThreshold: 0.36,
    accent: "#10B981",
  },
  validator: {
    id: "validator",
    label: "Validator",
    avatar: "/agents/agent-validator.jpg",
    x: 685,
    y: 445,
    side: "right",
    enterThreshold: 0.52,
    accent: "#EC4899",
  },
};

const TRANSITIONS: TransitionSpec[] = [
  {
    id: "t1",
    step: "01",
    from: "supervisor",
    to: "planner",
    title: "Supervisor ⇄ Planner DAG Synthesis",
    forwardPayload: "DISPATCH: decompose_goal(mode='chief_of_staff')",
    returnPayload: "RETURN: 5-node DAG committed -> Postgres Outbox",
    statusTag: "DAG PLANNED",
    color: "#818CF8",
  },
  {
    id: "t2",
    step: "02",
    from: "supervisor",
    to: "researcher",
    title: "Supervisor ⇄ Researcher Grounding",
    forwardPayload: "QUERY: Tavily Live Search + pgvector HNSW",
    returnPayload: "RETURN: 4 verified citations (cosine 0.96)",
    statusTag: "GROUNDED",
    color: "#38BDF8",
  },
  {
    id: "t3",
    step: "03",
    from: "supervisor",
    to: "worker",
    title: "Supervisor ⇄ Worker Shadow Execution",
    forwardPayload: "STAGE: patch tools.py + Playwright browser check",
    returnPayload: "RETURN: Diff isolated in Shadow CoW Overlay",
    statusTag: "CO-W STAGED",
    color: "#10B981",
  },
  {
    id: "t4",
    step: "04",
    from: "worker",
    to: "validator",
    title: "Worker ⇄ Validator Reflection Loop",
    forwardPayload: "EVAL: pytest 22/22 + hallucination scorecard",
    returnPayload: "RETURN LOOP: 9.8/10 PASS sent back to Worker",
    statusTag: "VALIDATED ✓",
    color: "#EC4899",
  },
  {
    id: "t5",
    step: "05",
    from: "supervisor",
    to: "security",
    title: "Supervisor ⇄ Risk & Canary Shield",
    forwardPayload: "SCAN: 5-Factor Risk Score + AST + Canary Check",
    returnPayload: "RETURN: Signed HITL Token -> SHA-256 Audit Ledger",
    statusTag: "GOVERNED ✓",
    color: "#F59E0B",
  },
];

function getQuadPoint(
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  t: number
) {
  const clamped = Math.max(0, Math.min(1, t));
  const mt = 1 - clamped;
  return {
    x: mt * mt * x1 + 2 * mt * clamped * cx + clamped * clamped * x2,
    y: mt * mt * y1 + 2 * mt * clamped * cy + clamped * clamped * y2,
  };
}

function getArcControlPoints(a: StateNodeSpec, b: StateNodeSpec, offset = 62) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return {
    fwd: { cx: mx + nx * offset, cy: my + ny * offset },
    ret: { cx: mx - nx * offset, cy: my - ny * offset },
  };
}

export const LangGraphStateMachine: React.FC = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0.08);

  useGSAP(
    () => {
      if (!sectionRef.current) return;
      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: "top top",
        end: "+=2200",
        pin: true,
        scrub: 0.9,
        onUpdate: (self) => {
          setScrollProgress(self.progress);
        },
      });
    },
    { scope: sectionRef }
  );

  const scaled = Math.min(TRANSITIONS.length - 0.001, scrollProgress * TRANSITIONS.length);
  const activeIdx = Math.floor(scaled);
  const localT = scaled - activeIdx;
  const isReturning = localT >= 0.5;
  const legProgress = isReturning ? (localT - 0.5) * 2 : localT * 2;

  const activeTrans = TRANSITIONS[activeIdx];
  const fromNode = NODES[activeTrans.from];
  const toNode = NODES[activeTrans.to];
  const arcs = getArcControlPoints(fromNode, toNode, 62);

  // Compute 5-dot comet trail positions along active forward OR return arc
  const cometPoints = [0, 0.045, 0.09, 0.135, 0.18].map((lag) => {
    const t = Math.max(0, legProgress - lag);
    return isReturning
      ? getQuadPoint(toNode.x, toNode.y, arcs.ret.cx, arcs.ret.cy, fromNode.x, fromNode.y, t)
      : getQuadPoint(fromNode.x, fromNode.y, arcs.fwd.cx, arcs.fwd.cy, toNode.x, toNode.y, t);
  });

  return (
    <section
      id="state-machine"
      ref={sectionRef}
      className="relative w-full min-h-screen bg-[#F5F2FA] py-8 px-4 sm:px-6 flex flex-col justify-center overflow-hidden"
    >
      <div className="w-full max-w-7xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
          <div>
            <span className="tag-pill inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-mono font-semibold text-[#585066] mb-2">
              <GitBranch className="w-3.5 h-3.5 text-purple-700" />
              HIGH-VELOCITY SWARM STATE MACHINE
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold text-[#1C1921] tracking-tight">
              Scroll-Driven Robot Mesh &amp; Plasma Data Flow
            </h2>
          </div>

          <div className="glass-pill px-4 py-2 rounded-full font-mono text-xs font-semibold text-[#1C1921] flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-purple-700 animate-pulse" />
            <span>SCROLL CHOREOGRAPHY: {Math.round(scrollProgress * 100)}%</span>
          </div>
        </div>

        {/* 12-Col Sci-Fi Stage */}
        <div className="grid grid-cols-12 gap-6 items-stretch">
          {/* Left 8 Cols: Deep Obsidian Sci-Fi Arena with Large Portrait Orbs Only */}
          <div
            className="col-span-12 lg:col-span-8 relative rounded-[32px] border border-purple-400/25 shadow-2xl overflow-hidden min-h-[550px]"
            style={{
              background:
                "radial-gradient(ellipse at 50% 50%, #241942 0%, #120D22 58%, #090612 100%)",
            }}
          >
            {/* Subtle Futuristic Radar Grid & Concentric Telemetry Circles */}
            <svg viewBox="0 0 900 540" className="w-full h-full min-h-[540px]" preserveAspectRatio="xMidYMid meet">
              <defs>
                <filter id="neon-bloom" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <pattern id="sci-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                  <path d="M 36 0 L 0 0 0 36" fill="none" stroke="rgba(167,139,250,0.08)" strokeWidth="1" />
                </pattern>
              </defs>

              <rect width="900" height="540" fill="url(#sci-grid)" />

              {/* Concentric Radar Rings around Supervisor Core */}
              <circle cx="450" cy="270" r="145" fill="none" stroke="rgba(167,139,250,0.14)" strokeDasharray="6 8" />
              <circle cx="450" cy="270" r="255" fill="none" stroke="rgba(167,139,250,0.10)" strokeDasharray="3 10" />
              <circle cx="450" cy="270" r="355" fill="none" stroke="rgba(167,139,250,0.07)" />

              {/* Dual-Layer Glowing Bidirectional Plasma Arcs */}
              {TRANSITIONS.map((tr, i) => {
                const a = NODES[tr.from];
                const b = NODES[tr.to];
                const { fwd, ret } = getArcControlPoints(a, b, 62);
                const isActive = i === activeIdx;
                const fwdPath = `M ${a.x} ${a.y} Q ${fwd.cx} ${fwd.cy} ${b.x} ${b.y}`;
                const retPath = `M ${b.x} ${b.y} Q ${ret.cx} ${ret.cy} ${a.x} ${a.y}`;

                return (
                  <g key={tr.id}>
                    {/* Ambient Base Tracks */}
                    <path d={fwdPath} fill="none" stroke="rgba(167,139,250,0.18)" strokeWidth="2" />
                    <path
                      d={retPath}
                      fill="none"
                      stroke="rgba(167,139,250,0.14)"
                      strokeWidth="1.5"
                      strokeDasharray="6 6"
                    />

                    {/* Active Forward Laser Beam */}
                    {isActive && !isReturning && (
                      <g filter="url(#neon-bloom)">
                        <path d={fwdPath} fill="none" stroke={tr.color} strokeWidth="7" strokeOpacity="0.45" />
                        <path d={fwdPath} fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeOpacity="0.95" />
                      </g>
                    )}

                    {/* Active Return Feedback Laser Beam */}
                    {isActive && isReturning && (
                      <g filter="url(#neon-bloom)">
                        <path d={retPath} fill="none" stroke="#10B981" strokeWidth="7" strokeOpacity="0.45" />
                        <path
                          d={retPath}
                          fill="none"
                          stroke="#A7F3D0"
                          strokeWidth="2.5"
                          strokeDasharray="8 4"
                        />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* 5-Orb Glowing Comet Packet + Tail */}
              <g filter="url(#neon-bloom)">
                {cometPoints.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={9 - idx * 1.5}
                    fill={idx === 0 ? "#FFFFFF" : isReturning ? "#10B981" : activeTrans.color}
                    opacity={1 - idx * 0.18}
                  />
                ))}
              </g>
            </svg>

            {/* LARGE BORDERLESS ROBOT PORTRAITS (No Bulky Boxes! Fly In Left/Right with Scroll) */}
            {Object.values(NODES).map((node) => {
              const isVisible = scrollProgress >= node.enterThreshold;
              const isSender =
                (!isReturning && node.id === activeTrans.from) ||
                (isReturning && node.id === activeTrans.to);
              const isReceiver =
                (!isReturning && node.id === activeTrans.to) ||
                (isReturning && node.id === activeTrans.from);
              const isCenter = node.id === "supervisor";
              const isHighlighted = isSender || isReceiver;

              const slideOffset =
                node.side === "left" ? -160 : node.side === "right" ? 160 : 0;

              const sizeClass = isCenter ? "w-32 h-32" : "w-28 h-28";

              return (
                <motion.div
                  key={node.id}
                  style={{
                    left: `${(node.x / 900) * 100}%`,
                    top: `${(node.y / 540) * 100}%`,
                  }}
                  initial={false}
                  animate={{
                    x: isVisible ? 0 : slideOffset,
                    opacity: isVisible ? 1 : 0,
                    scale: isHighlighted ? 1.12 : isVisible ? 0.96 : 0.75,
                  }}
                  transition={{ type: "spring", stiffness: 160, damping: 20 }}
                  className="-translate-x-1/2 -translate-y-1/2 absolute flex flex-col items-center z-20 pointer-events-none"
                >
                  {/* Impact Shockwave + Spinning Sci-Fi Reticle Ring */}
                  <div className="relative flex items-center justify-center">
                    {isHighlighted && (
                      <>
                        <span
                          className="absolute -inset-3 rounded-full border-2 border-dashed animate-spin"
                          style={{
                            borderColor: isReturning ? "#10B981" : node.accent,
                            animationDuration: "8s",
                          }}
                        />
                        <span
                          className="absolute -inset-2 rounded-full blur-xl opacity-55"
                          style={{
                            backgroundColor: isReturning ? "#10B981" : node.accent,
                          }}
                        />
                      </>
                    )}

                    {/* Pure Large Circular Robot Portrait */}
                    <div
                      className={`${sizeClass} rounded-full overflow-hidden border-[3px] shadow-2xl bg-white relative z-10`}
                      style={{
                        borderColor: isHighlighted
                          ? isReturning
                            ? "#34D399"
                            : node.accent
                          : "rgba(255,255,255,0.45)",
                      }}
                    >
                      <img
                        src={node.avatar}
                        alt={node.label}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  </div>

                  {/* Minimal Glowing Label Badge Underneath */}
                  <div
                    className={`mt-2 px-3 py-0.5 rounded-full font-mono text-[10px] font-bold tracking-wide backdrop-blur-md border whitespace-nowrap ${
                      isHighlighted
                        ? "bg-white text-[#161224] border-white shadow-lg"
                        : "bg-black/60 text-white/85 border-white/20"
                    }`}
                  >
                    {node.label}
                    {isHighlighted && (
                      <span
                        className="ml-1.5"
                        style={{ color: isReturning ? "#059669" : node.accent }}
                      >
                        {isSender ? "● TX" : "● RX"}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Right 4 Cols: Synced Large Robot Duel Telemetry Console */}
          <div className="col-span-12 lg:col-span-4 rounded-[32px] bg-[#161224] text-white p-6 flex flex-col justify-between shadow-2xl border border-white/15">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-white/10 font-mono text-[10px] font-bold text-purple-300">
                  STATE PHASE {activeTrans.step} / 05
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold flex items-center gap-1 ${
                    isReturning
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-purple-500/20 text-purple-300"
                  }`}
                >
                  {isReturning ? (
                    <>
                      <RotateCcw className="w-3 h-3" /> RETURN FEEDBACK
                    </>
                  ) : (
                    <>
                      <ArrowLeftRight className="w-3 h-3" /> FORWARD DISPATCH
                    </>
                  )}
                </span>
              </div>

              <h3 className="text-xl font-bold tracking-tight leading-snug">
                {activeTrans.title}
              </h3>

              {/* Large Circular Portraits Facing Off */}
              <div className="flex items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-2xl p-4">
                <div className="flex flex-col items-center text-center w-24">
                  <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-purple-400 bg-white shadow-lg">
                    <img
                      src={fromNode.avatar}
                      alt={fromNode.label}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <span className="mt-2 text-[11px] font-bold truncate w-full">
                    {fromNode.label}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1 text-purple-300">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                  <span className="font-mono text-[10px] font-bold">
                    {isReturning ? "← RETURN" : "SEND →"}
                  </span>
                </div>

                <div className="flex flex-col items-center text-center w-24">
                  <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-emerald-400 bg-white shadow-lg">
                    <img
                      src={toNode.avatar}
                      alt={toNode.label}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <span className="mt-2 text-[11px] font-bold truncate w-full">
                    {toNode.label}
                  </span>
                </div>
              </div>

              {/* Forward & Return Payload Blocks */}
              <div className="space-y-2.5 font-mono text-xs">
                <div
                  className={`p-3 rounded-xl border transition-all ${
                    !isReturning
                      ? "bg-purple-500/20 border-purple-400 text-white"
                      : "bg-white/5 border-white/10 text-white/45"
                  }`}
                >
                  <div className="text-[9px] text-purple-300 font-bold mb-1">1. FORWARD LINK</div>
                  <div className="text-[11px] leading-relaxed">{activeTrans.forwardPayload}</div>
                </div>

                <div
                  className={`p-3 rounded-xl border transition-all ${
                    isReturning
                      ? "bg-emerald-500/20 border-emerald-400 text-white"
                      : "bg-white/5 border-white/10 text-white/45"
                  }`}
                >
                  <div className="text-[9px] text-emerald-300 font-bold mb-1">2. RETURN FEEDBACK LOOP</div>
                  <div className="text-[11px] leading-relaxed">{activeTrans.returnPayload}</div>
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {activeTrans.statusTag}
                </span>
                <span className="text-white/50">Scroll-Driven</span>
              </div>
              <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-400 to-emerald-400 transition-all duration-100"
                  style={{ width: `${Math.max(4, scrollProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
