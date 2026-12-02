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
} from "lucide-react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface StateNodeSpec {
  id: string;
  label: string;
  sub: string;
  avatar: string;
  x: number; // percentage on 900x520 SVG/canvas space
  y: number;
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
    sub: "SUPERVISOR STATE",
    avatar: "/robot.png",
    x: 450,
    y: 260,
    accent: "#7C3AED",
  },
  planner: {
    id: "planner",
    label: "Planner Agent",
    sub: "DAG DECOMPOSER",
    avatar: "/agents/agent-supervisor.jpg",
    x: 150,
    y: 110,
    accent: "#6366F1",
  },
  researcher: {
    id: "researcher",
    label: "Research Agent",
    sub: "TAVILY + RAG",
    avatar: "/agents/agent-researcher.jpg",
    x: 750,
    y: 110,
    accent: "#0EA5E9",
  },
  worker: {
    id: "worker",
    label: "Worker Agent",
    sub: "COW SHADOW",
    avatar: "/agents/agent-worker.jpg",
    x: 750,
    y: 410,
    accent: "#10B981",
  },
  validator: {
    id: "validator",
    label: "Validator Agent",
    sub: "SELF-REFLECTION",
    avatar: "/agents/agent-validator.jpg",
    x: 450,
    y: 440,
    accent: "#EC4899",
  },
  security: {
    id: "security",
    label: "Security & Risk",
    sub: "PRE + HITL GATE",
    avatar: "/agents/agent-security.jpg",
    x: 150,
    y: 410,
    accent: "#F59E0B",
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
    returnPayload: "RETURN: 5-node DAG committed to PostgreSQL Outbox",
    statusTag: "STATE: PLANNED",
    color: "#6366F1",
  },
  {
    id: "t2",
    step: "02",
    from: "supervisor",
    to: "researcher",
    title: "Supervisor ⇄ Researcher Live Grounding",
    forwardPayload: "QUERY: Tavily Web Search + pgvector HNSW",
    returnPayload: "RETURN: 4 verified citations (cosine 0.96)",
    statusTag: "STATE: GROUNDED",
    color: "#0EA5E9",
  },
  {
    id: "t3",
    step: "03",
    from: "supervisor",
    to: "worker",
    title: "Supervisor ⇄ Worker Shadow Execution",
    forwardPayload: "STAGE: apply code diff + Playwright verify",
    returnPayload: "RETURN: Diff isolated in CoW Shadow Overlay",
    statusTag: "STATE: STAGED",
    color: "#10B981",
  },
  {
    id: "t4",
    step: "04",
    from: "worker",
    to: "validator",
    title: "Worker ⇄ Validator Reflection Loop",
    forwardPayload: "CHECK: pytest suite + eval scorecard",
    returnPayload: "RETURN LOOP: 100% pass (Eval 9.8/10) back to Core",
    statusTag: "STATE: VALIDATED",
    color: "#EC4899",
  },
  {
    id: "t5",
    step: "05",
    from: "supervisor",
    to: "security",
    title: "Supervisor ⇄ Risk & Canary Shield Gate",
    forwardPayload: "AUDIT: 5-Factor Risk Score + AST Parse",
    returnPayload: "RETURN: Safe / HITL Signed -> SHA-256 Ledger",
    statusTag: "STATE: GOVERNED ✓",
    color: "#F59E0B",
  },
];

// Quadratic curve point helper for smooth forward & return bidirectional arcs
function getQuadPoint(
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  t: number
) {
  const mt = 1 - t;
  return {
    x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
    y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2,
  };
}

function getArcControlPoints(a: StateNodeSpec, b: StateNodeSpec, offset = 52) {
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
  const [scrollProgress, setScrollProgress] = useState(0); // 0 .. 1

  useGSAP(
    () => {
      if (!sectionRef.current) return;
      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: "top top",
        end: "+=2000",
        pin: true,
        scrub: 1,
        onUpdate: (self) => {
          setScrollProgress(self.progress);
        },
      });
    },
    { scope: sectionRef }
  );

  // Derive exact transition index + phase (0..0.5 = Forward Link, 0.5..1.0 = Return Link)
  const scaled = Math.min(TRANSITIONS.length - 0.001, scrollProgress * TRANSITIONS.length);
  const activeIdx = Math.floor(scaled);
  const localT = scaled - activeIdx;
  const isReturning = localT >= 0.5;
  const legProgress = isReturning ? (localT - 0.5) * 2 : localT * 2;

  const activeTrans = TRANSITIONS[activeIdx];
  const fromNode = NODES[activeTrans.from];
  const toNode = NODES[activeTrans.to];
  const arcs = getArcControlPoints(fromNode, toNode, 56);

  const packetPos = isReturning
    ? getQuadPoint(toNode.x, toNode.y, arcs.ret.cx, arcs.ret.cy, fromNode.x, fromNode.y, legProgress)
    : getQuadPoint(fromNode.x, fromNode.y, arcs.fwd.cx, arcs.fwd.cy, toNode.x, toNode.y, legProgress);

  return (
    <section
      id="state-machine"
      ref={sectionRef}
      className="relative w-full min-h-screen bg-[#F5F2FA] py-10 px-4 sm:px-6 flex flex-col justify-center overflow-hidden"
    >
      <div className="w-full max-w-7xl mx-auto">
        {/* Top Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <span className="tag-pill inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-mono font-semibold text-[#585066] mb-2">
              <GitBranch className="w-3.5 h-3.5 text-purple-700" />
              SCROLL-PINNED BIDIRECTIONAL STATE MACHINE
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold text-[#1C1921] tracking-tight">
              Forward Dispatch &amp; Return Feedback Loops
            </h2>
          </div>

          <div className="glass-pill px-4 py-2 rounded-full font-mono text-xs font-semibold text-[#1C1921] flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping" />
            <span>SCROLL TO DRIVE PACKETS ({Math.round(scrollProgress * 100)}%)</span>
          </div>
        </div>

        {/* Main 12-Col Interactive Stage */}
        <div className="grid grid-cols-12 gap-6 items-stretch">
          {/* Left 8 Cols: Large Bidirectional Constellation Canvas */}
          <div
            className="col-span-12 lg:col-span-8 relative rounded-[32px] bg-[#EFE9F8] border border-white/80 shadow-2xl overflow-hidden min-h-[540px]"
            style={{
              backgroundImage: "radial-gradient(circle, #C7B5E2 1.2px, transparent 1.2px)",
              backgroundSize: "24px 24px",
            }}
          >
            {/* Bidirectional SVG Arcs + Traveling Glowing Orb */}
            <svg viewBox="0 0 900 520" className="w-full h-full min-h-[520px]" preserveAspectRatio="xMidYMid meet">
              {TRANSITIONS.map((tr, i) => {
                const a = NODES[tr.from];
                const b = NODES[tr.to];
                const { fwd, ret } = getArcControlPoints(a, b, 56);
                const isActive = i === activeIdx;

                return (
                  <g key={tr.id}>
                    {/* Forward Curved Arc */}
                    <path
                      d={`M ${a.x} ${a.y} Q ${fwd.cx} ${fwd.cy} ${b.x} ${b.y}`}
                      fill="none"
                      stroke={isActive && !isReturning ? tr.color : "#C7B5E2"}
                      strokeWidth={isActive && !isReturning ? 3.5 : 1.8}
                      strokeOpacity={isActive && !isReturning ? 0.95 : 0.45}
                    />
                    {/* Return / Feedback Curved Arc */}
                    <path
                      d={`M ${b.x} ${b.y} Q ${ret.cx} ${ret.cy} ${a.x} ${a.y}`}
                      fill="none"
                      stroke={isActive && isReturning ? tr.color : "#B8A4DA"}
                      strokeWidth={isActive && isReturning ? 3.5 : 1.5}
                      strokeDasharray="7 5"
                      strokeOpacity={isActive && isReturning ? 0.95 : 0.45}
                    />
                  </g>
                );
              })}

              {/* Scroll-Driven Moving Data Orb */}
              <g>
                <circle
                  cx={packetPos.x}
                  cy={packetPos.y}
                  r="14"
                  fill={activeTrans.color}
                  opacity="0.22"
                />
                <circle
                  cx={packetPos.x}
                  cy={packetPos.y}
                  r="7"
                  fill={isReturning ? "#10B981" : activeTrans.color}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
              </g>
            </svg>

            {/* Large Robot State Nodes Positioned Over SVG Coordinates */}
            {Object.values(NODES).map((node) => {
              const isSender =
                (!isReturning && node.id === activeTrans.from) ||
                (isReturning && node.id === activeTrans.to);
              const isReceiver =
                (!isReturning && node.id === activeTrans.to) ||
                (isReturning && node.id === activeTrans.from);
              const isCenter = node.id === "supervisor";

              return (
                <motion.div
                  key={node.id}
                  style={{
                    left: `${(node.x / 900) * 100}%`,
                    top: `${(node.y / 520) * 100}%`,
                  }}
                  animate={{
                    scale: isSender || isReceiver ? 1.07 : 0.94,
                  }}
                  className={`-translate-x-1/2 -translate-y-1/2 absolute rounded-2xl p-2.5 flex items-center gap-3 border backdrop-blur-xl transition-shadow ${
                    isCenter ? "w-[220px] bg-white border-purple-400 shadow-2xl z-30" : "w-[205px] z-20"
                  } ${
                    isSender || isReceiver
                      ? "bg-white border-purple-500 shadow-[0_14px_34px_rgba(124,58,237,0.28)]"
                      : "bg-white/75 border-white/80 shadow-md opacity-85"
                  }`}
                >
                  <div
                    className={`rounded-xl overflow-hidden bg-[#F5F2FA] border shrink-0 ${
                      isCenter ? "w-14 h-14 border-purple-300" : "w-13 h-13 border-purple-200/70"
                    }`}
                  >
                    <img
                      src={node.avatar}
                      alt={node.label}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1C1921] truncate">{node.label}</div>
                    <div className="font-mono text-[9px] font-semibold text-[#585066] truncate">
                      {node.sub}
                    </div>
                    {(isSender || isReceiver) && (
                      <span
                        className={`inline-block mt-1 px-1.5 py-0.5 rounded font-mono text-[8px] font-bold text-white`}
                        style={{ backgroundColor: isReturning ? "#10B981" : node.accent }}
                      >
                        {isSender ? "SENDING ↗" : "RECEIVING ↙"}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Right 4 Cols: Synced Sender <-> Receiver Live Transfer Panel */}
          <div className="col-span-12 lg:col-span-4 rounded-[32px] bg-[#161224] text-white p-6 flex flex-col justify-between shadow-2xl border border-white/15">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-white/10 font-mono text-[10px] font-bold text-purple-300">
                  TRANSITION {activeTrans.step} / 05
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
                      <RotateCcw className="w-3 h-3" /> RETURN LINK
                    </>
                  ) : (
                    <>
                      <ArrowLeftRight className="w-3 h-3" /> FORWARD LINK
                    </>
                  )}
                </span>
              </div>

              <h3 className="text-xl font-bold tracking-tight leading-snug">
                {activeTrans.title}
              </h3>

              {/* Enlarged Sender <-> Receiver Robot Pair */}
              <div className="flex items-center justify-between gap-3 bg-white/5 border border-white/10 rounded-2xl p-4">
                <div className="flex flex-col items-center text-center w-24">
                  <img
                    src={fromNode.avatar}
                    alt={fromNode.label}
                    className="w-20 h-20 rounded-2xl object-cover object-top border-2 border-purple-400/70 bg-white"
                  />
                  <span className="mt-2 text-[11px] font-bold truncate w-full">{fromNode.label}</span>
                </div>

                <div className="flex flex-col items-center gap-1 text-purple-300">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                  <span className="font-mono text-[10px] font-bold">
                    {isReturning ? "← BACK" : "SEND →"}
                  </span>
                </div>

                <div className="flex flex-col items-center text-center w-24">
                  <img
                    src={toNode.avatar}
                    alt={toNode.label}
                    className="w-20 h-20 rounded-2xl object-cover object-top border-2 border-emerald-400/70 bg-white"
                  />
                  <span className="mt-2 text-[11px] font-bold truncate w-full">{toNode.label}</span>
                </div>
              </div>

              {/* Payload Inspection Cards */}
              <div className="space-y-2.5 font-mono text-xs">
                <div
                  className={`p-3 rounded-xl border transition-all ${
                    !isReturning
                      ? "bg-purple-500/15 border-purple-400 text-white"
                      : "bg-white/5 border-white/10 text-white/50"
                  }`}
                >
                  <div className="text-[9px] text-purple-300 font-bold mb-1">1. FORWARD LINK</div>
                  <div className="text-[11px] leading-relaxed">{activeTrans.forwardPayload}</div>
                </div>

                <div
                  className={`p-3 rounded-xl border transition-all ${
                    isReturning
                      ? "bg-emerald-500/15 border-emerald-400 text-white"
                      : "bg-white/5 border-white/10 text-white/50"
                  }`}
                >
                  <div className="text-[9px] text-emerald-300 font-bold mb-1">2. RETURN FEEDBACK LINK</div>
                  <div className="text-[11px] leading-relaxed">{activeTrans.returnPayload}</div>
                </div>
              </div>
            </div>

            {/* Bottom Progress & State Badge */}
            <div className="pt-4 mt-4 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-emerald-400 font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  {activeTrans.statusTag}
                </span>
                <span className="text-white/50">Scroll Scrubbing Active</span>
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
