"use client";

import React, { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import {
  ArrowUpRight,
  Cpu,
  GitBranch,
  Globe,
  Terminal,
  CheckCircle2,
  ShieldAlert,
  Gauge,
  Sparkles,
} from "lucide-react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface AgentStepSpec {
  step: string;
  id: string;
  name: string;
  badge: string;
  title: string;
  description: string;
  avatar: string;
  isHeroTarget?: boolean;
  accentGradient: string;
  labelColor: string;
  dotColor: string;
  mode: "dark" | "light";
  terminalTitle: string;
  metrics: { label: string; value: string; accent?: string }[];
  progress: number;
  barGradient: string;
}

const ALL_AGENTS: AgentStepSpec[] = [
  {
    step: "01",
    id: "supervisor",
    name: "Chief of Staff",
    badge: "Agent Supervisor",
    title: "Goal Intake & Swarm Routing",
    description: "Decomposes executive intents into verifiable state transitions and orchestrates the 7-agent swarm.",
    avatar: "/robot.png",
    isHeroTarget: true,
    accentGradient: "from-purple-400 to-violet-500",
    labelColor: "text-purple-700",
    dotColor: "bg-purple-500",
    mode: "dark",
    terminalTitle: ">_ chief_of_staff_init",
    metrics: [
      { label: "active_state_graph", value: "LangGraph" },
      { label: "groq_inference", value: "380 tok/s", accent: "text-purple-300" },
    ],
    progress: 94,
    barGradient: "from-purple-500 to-indigo-500",
  },
  {
    step: "02",
    id: "planner",
    name: "Planner Agent",
    badge: "Agent Planner",
    title: "Dependency DAG Synthesis",
    description: "Constructs an acyclic task graph across 5 operational modes with deterministic checkpointing.",
    avatar: "/agents/agent-supervisor.jpg",
    accentGradient: "from-blue-400 to-indigo-500",
    labelColor: "text-blue-700",
    dotColor: "bg-blue-500",
    mode: "light",
    terminalTitle: "DAG PLAN MATRIX",
    metrics: [
      { label: "Operational Mode", value: "Multi-Modal" },
      { label: "Execution Steps", value: "5 Atomic Nodes" },
      { label: "Outbox Sync", value: "Committed", accent: "text-blue-600 font-bold" },
    ],
    progress: 98,
    barGradient: "from-blue-500 to-indigo-500",
  },
  {
    step: "03",
    id: "researcher",
    name: "Research Agent",
    badge: "Agent Researcher",
    title: "Live Tavily & pgvector RAG",
    description: "Retrieves grounded citations from live web search and HNSW cosine similarity memory.",
    avatar: "/agents/agent-researcher.jpg",
    accentGradient: "from-cyan-400 to-sky-500",
    labelColor: "text-sky-700",
    dotColor: "bg-sky-500",
    mode: "dark",
    terminalTitle: ">_ tavily_live_search",
    metrics: [
      { label: "verified_citations", value: "4 sources ↑" },
      { label: "hnsw_similarity", value: "0.96 cosine", accent: "text-cyan-300" },
    ],
    progress: 96,
    barGradient: "from-cyan-400 to-sky-500",
  },
  {
    step: "04",
    id: "worker",
    name: "Worker Agent",
    badge: "Agent Worker",
    title: "Shadow Workspace & Browser",
    description: "Stages code/file edits in a Copy-on-Write overlay and runs headless Playwright browser automation.",
    avatar: "/agents/agent-worker.jpg",
    accentGradient: "from-emerald-400 to-teal-500",
    labelColor: "text-emerald-700",
    dotColor: "bg-emerald-500",
    mode: "light",
    terminalTitle: "COW SHADOW SANDBOX",
    metrics: [
      { label: "Overlay Diff", value: "Staged Atomic" },
      { label: "Playwright", value: "Isolated Profile" },
      { label: "Idempotency Key", value: "SHA-256 Verified", accent: "text-emerald-600 font-bold" },
    ],
    progress: 90,
    barGradient: "from-emerald-500 to-teal-400",
  },
  {
    step: "05",
    id: "validator",
    name: "Validator Agent",
    badge: "Agent Validator",
    title: "Self-Reflection & Evals",
    description: "Grades reasoning accuracy, tool grounding, and hallucination resistance before human review.",
    avatar: "/agents/agent-validator.jpg",
    accentGradient: "from-pink-400 to-rose-500",
    labelColor: "text-pink-700",
    dotColor: "bg-pink-500",
    mode: "dark",
    terminalTitle: ">_ eval_scorecard",
    metrics: [
      { label: "reasoning_score", value: "9.8 / 10" },
      { label: "eval_verdict", value: "PASS · A+", accent: "text-pink-300" },
    ],
    progress: 99,
    barGradient: "from-pink-500 to-rose-400",
  },
  {
    step: "06",
    id: "security",
    name: "Security Shield",
    badge: "Agent Shield",
    title: "Canary & Entropy Defense",
    description: "Scans scraped content for indirect prompt injections, credential leaks, and high-entropy payloads.",
    avatar: "/agents/agent-security.jpg",
    accentGradient: "from-amber-400 to-orange-500",
    labelColor: "text-amber-700",
    dotColor: "bg-amber-500",
    mode: "light",
    terminalTitle: "UNTRUSTED SHIELD",
    metrics: [
      { label: "Canary Token", value: "0 Leaks" },
      { label: "Shannon Entropy", value: "3.14 Normal" },
      { label: "Egress Proxy", value: "Allow-Listed", accent: "text-amber-600 font-bold" },
    ],
    progress: 100,
    barGradient: "from-amber-500 to-orange-500",
  },
  {
    step: "07",
    id: "risk",
    name: "Predictive Risk",
    badge: "Risk & AST Engine",
    title: "5-Factor Gate & Gestures",
    description: "Scores risk across 5 weighted dimensions and gates critical actions behind MediaPipe gesture approval.",
    avatar: "/agents/agent-risk.jpg",
    accentGradient: "from-violet-500 to-purple-600",
    labelColor: "text-violet-700",
    dotColor: "bg-violet-500",
    mode: "dark",
    terminalTitle: ">_ pre_risk_gateway",
    metrics: [
      { label: "ast_parser_status", value: "ALLOWED" },
      { label: "hitl_gesture_gate", value: "THUMBS_UP 1.5s", accent: "text-violet-300" },
    ],
    progress: 100,
    barGradient: "from-violet-500 to-purple-500",
  },
];

const ICONS: Record<string, React.ElementType> = {
  supervisor: Cpu,
  planner: GitBranch,
  researcher: Globe,
  worker: Terminal,
  validator: CheckCircle2,
  security: ShieldAlert,
  risk: Gauge,
};

export const AgentSwarmShowcase: React.FC = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!sectionRef.current || !trackRef.current) return;

      const track = trackRef.current;
      const getScrollAmount = () => Math.max(0, track.scrollWidth - window.innerWidth + 120);

      gsap.to(track, {
        x: () => -getScrollAmount(),
        ease: "none",
        scrollTrigger: {
          trigger: sectionRef.current,
          pin: true,
          scrub: 1,
          start: "top top",
          end: () => `+=${Math.max(600, getScrollAmount())}`,
          invalidateOnRefresh: true,
        },
      });
    },
    { scope: sectionRef }
  );

  return (
    <section
      id="agent-swarm"
      ref={sectionRef}
      className="relative w-full min-h-screen bg-[#F5F2FA] py-14 flex flex-col justify-between overflow-hidden"
    >
      {/* Section Header */}
      <div className="w-full max-w-7xl mx-auto px-6 mb-4 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-200/80 text-purple-900 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>HOW IT WORKS · 7 AUTONOMOUS AGENTS</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-light text-[#1C1921] tracking-tight">
            Human-Governed <span className="font-semibold">AI Swarm Pipeline</span>
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-[#585066] max-w-sm">
          Scroll down to glide horizontally through all 7 specialized agents—from
          goal intake and research to Shadow Workspace execution and Risk Governance.
        </p>
      </div>

      {/* Horizontal Scroll Track */}
      <div className="w-full overflow-x-hidden overflow-y-visible flex-1 flex items-end">
        <div
          ref={trackRef}
          className="flex items-end gap-7 px-6 sm:px-16 w-max pb-10 pt-28"
        >
          {ALL_AGENTS.map((agent) => {
            const Icon = ICONS[agent.id] || Cpu;
            const isFirst = agent.isHeroTarget;

            return (
              <div
                key={agent.step}
                className="w-[330px] shrink-0 rounded-[28px] border border-white/80 bg-white/80 backdrop-blur-xl shadow-xl flex flex-col overflow-visible relative group hover:border-purple-300 hover:shadow-purple-200/40 hover:shadow-2xl transition-all duration-500"
                style={{ paddingTop: "88px" }}
              >
                {/* Card 1 Hero Landing Slot */}
                {isFirst ? (
                  <div
                    id="card1-image-slot"
                    className="absolute left-0 right-0 flex justify-center"
                    style={{ top: "-76px", zIndex: 20, height: "176px" }}
                  >
                    <div className="absolute flex items-center justify-center w-40 h-40">
                      <div className="absolute w-32 h-32 rounded-full border-2 border-dashed border-purple-400/50 animate-spin" style={{ animationDuration: "18s" }} />
                      <div className="absolute w-24 h-24 rounded-full bg-purple-300/30 blur-xl animate-pulse" />
                    </div>
                    <div className="relative">
                      <div className={`absolute inset-0 rounded-full blur-2xl opacity-45 bg-gradient-to-b ${agent.accentGradient} scale-75 translate-y-4`} />
                      <img
                        id="card1-robot-img"
                        src={agent.avatar}
                        alt={agent.name}
                        style={{ opacity: 0 }}
                        className="h-44 w-auto object-contain drop-shadow-[0_12px_32px_rgba(80,40,120,0.30)] group-hover:-translate-y-2 group-hover:scale-105 transition-all duration-500 relative z-10"
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    className="absolute left-0 right-0 flex justify-center"
                    style={{ top: "-72px", zIndex: 20 }}
                  >
                    <div className="relative">
                      <div className={`absolute inset-0 rounded-full blur-2xl opacity-45 bg-gradient-to-b ${agent.accentGradient} scale-90 translate-y-3`} />
                      <div className="w-36 h-36 rounded-3xl overflow-hidden border-2 border-white shadow-[0_14px_34px_rgba(80,40,120,0.22)] bg-white relative z-10 group-hover:-translate-y-2 group-hover:scale-105 transition-all duration-500">
                        <img
                          src={agent.avatar}
                          alt={agent.name}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Card Body */}
                <div className="flex flex-col gap-4 p-5 pb-6">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-[#1C1921] text-white text-[10px] font-bold font-mono flex items-center justify-center shrink-0">
                        {agent.step}
                      </span>
                      <div
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-100 text-[10px] font-semibold ${agent.labelColor}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{agent.badge}</span>
                      </div>
                    </div>
                    <div className="w-7 h-7 rounded-full border border-slate-200 flex items-center justify-center hover:bg-[#1C1921] hover:text-white transition-all cursor-pointer">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {/* Inner Telemetry Block */}
                  {agent.mode === "dark" ? (
                    <div className="bg-[#0F0C18] rounded-xl p-3.5 border border-white/10 font-mono text-[10px] flex flex-col gap-1.5">
                      <div className="text-purple-300 font-bold">{agent.terminalTitle}</div>
                      {agent.metrics.map((m) => (
                        <div key={m.label} className="flex items-center justify-between">
                          <span className="text-white/50">{m.label}</span>
                          <span className={m.accent || "text-white font-bold"}>{m.value}</span>
                        </div>
                      ))}
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${agent.barGradient}`}
                          style={{ width: `${agent.progress}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white rounded-xl p-3.5 border border-[#C7B5E2]/40 shadow-xs font-mono text-[10px] flex flex-col gap-1.5">
                      <div className="text-[#585066] font-bold uppercase tracking-wider text-[8px]">
                        {agent.terminalTitle}
                      </div>
                      {agent.metrics.map((m) => (
                        <div key={m.label} className="flex justify-between">
                          <span className="text-[#585066]">{m.label}</span>
                          <span className={m.accent || "text-[#1C1921] font-bold"}>
                            {m.value}
                          </span>
                        </div>
                      ))}
                      <div className="h-1.5 w-full rounded-full bg-[#EBE4F7] overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${agent.barGradient}`}
                          style={{ width: `${agent.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Step Title & Description */}
                  <div className="flex flex-col gap-1">
                    <span
                      className={`text-[9px] font-black uppercase tracking-[0.18em] font-mono ${agent.labelColor} opacity-80`}
                    >
                      Autonomous Agent · Step {agent.step}
                    </span>
                    <h3 className="text-lg font-bold text-[#1C1921] tracking-tight leading-snug">
                      {agent.title}
                    </h3>
                    <p className="text-[11px] text-[#585066] leading-relaxed">
                      {agent.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100">
                    <span className={`w-1.5 h-1.5 rounded-full ${agent.dotColor} animate-pulse`} />
                    <span className="text-[9px] font-semibold text-[#585066] uppercase tracking-wider font-mono">
                      Agent Active
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
