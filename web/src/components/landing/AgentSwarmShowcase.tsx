"use client";

import React, { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUpRight, Cpu, Globe, ShieldCheck, Terminal } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

interface AgentCardSpec {
  step: string;
  name: string;
  role: string;
  avatar: string;
  glow: string;
  badgeColor: string;
  icon: React.ElementType;
  mode: "dark" | "light";
  terminalTitle: string;
  metrics: { label: string; value: string; accent?: string }[];
  progress: number;
  progressColor: string;
  footerLabel: string;
}

const AGENT_CARDS: AgentCardSpec[] = [
  {
    step: "01",
    name: "Agent Supervisor",
    role: "CHIEF OF STAFF",
    avatar: "/agents/agent-supervisor.jpg",
    glow: "radial-gradient(circle, rgba(167,139,250,0.55) 0%, rgba(216,203,235,0) 70%)",
    badgeColor: "text-violet-700 bg-violet-100/80 border-violet-200",
    icon: Cpu,
    mode: "dark",
    terminalTitle: ">_ langgraph_supervisor",
    metrics: [
      { label: "dag_decomposition...", value: "5 nodes" },
      { label: "groq_lpu_throughput", value: "380 tok/s", accent: "text-violet-300" },
    ],
    progress: 92,
    progressColor: "bg-violet-400",
    footerLabel: "AUTONOMOUS AGENT · STEP 01",
  },
  {
    step: "02",
    name: "Agent Researcher",
    role: "TAVILY + RAG",
    avatar: "/agents/agent-researcher.jpg",
    glow: "radial-gradient(circle, rgba(96,165,250,0.5) 0%, rgba(216,203,235,0) 70%)",
    badgeColor: "text-sky-700 bg-sky-100/80 border-sky-200",
    icon: Globe,
    mode: "light",
    terminalTitle: "KNOWLEDGE MATRIX",
    metrics: [
      { label: "Vector Store", value: "pgvector HNSW" },
      { label: "Live Citations", value: "Tavily API" },
      { label: "Grounding Score", value: "98%", accent: "text-sky-600 font-bold" },
    ],
    progress: 98,
    progressColor: "bg-sky-500",
    footerLabel: "AUTONOMOUS AGENT · STEP 02",
  },
  {
    step: "03",
    name: "Agent Worker",
    role: "COW SHADOW",
    avatar: "/agents/agent-worker.svg",
    glow: "radial-gradient(circle, rgba(52,211,153,0.48) 0%, rgba(216,203,235,0) 70%)",
    badgeColor: "text-emerald-700 bg-emerald-100/80 border-emerald-200",
    icon: Terminal,
    mode: "dark",
    terminalTitle: ">_ shadow_workspace",
    metrics: [
      { label: "playwright_browser", value: "isolated", accent: "text-emerald-300" },
      { label: "cow_diff_staged", value: "atomic", accent: "text-emerald-400" },
    ],
    progress: 86,
    progressColor: "bg-emerald-400",
    footerLabel: "AUTONOMOUS AGENT · STEP 03",
  },
  {
    step: "04",
    name: "Agent Shield",
    role: "RISK + AST",
    avatar: "/agents/agent-security.svg",
    glow: "radial-gradient(circle, rgba(251,146,60,0.5) 0%, rgba(216,203,235,0) 70%)",
    badgeColor: "text-amber-700 bg-amber-100/80 border-amber-200",
    icon: ShieldCheck,
    mode: "light",
    terminalTitle: "CANARY & RISK GATE",
    metrics: [
      { label: "5-Factor Risk", value: "18.4 / 100 (LOW)" },
      { label: "Prompt Shield", value: "0 Injections", accent: "text-amber-600 font-bold" },
    ],
    progress: 100,
    progressColor: "bg-amber-500",
    footerLabel: "AUTONOMOUS AGENT · STEP 04",
  },
];

export const AgentSwarmShowcase: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from(".agent-showcase-card", {
        y: 50,
        opacity: 0,
        duration: 0.85,
        stagger: 0.14,
        ease: "power3.out",
        scrollTrigger: {
          trigger: containerRef.current,
          start: "top 80%",
        },
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <section
      id="agent-swarm"
      ref={containerRef}
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-20"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-14">
        <div>
          <span className="tag-pill inline-block px-3.5 py-1 rounded-full text-xs font-mono font-semibold text-[#585066] mb-3">
            MULTI-AGENT SWARM TOPOLOGY
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1C1921]">
            Specialized Agents. Zero Black-Box Risk.
          </h2>
        </div>
        <p className="text-sm text-[#585066] max-w-md">
          Every autonomous step is decomposed across specialized agents, staged in a
          Copy-on-Write Shadow Workspace, and gated by deterministic 5-factor risk scoring.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 pt-12">
        {AGENT_CARDS.map((agent, index) => {
          const Icon = agent.icon;
          return (
            <motion.div
              key={agent.step}
              whileHover={{ y: -8, scale: 1.015 }}
              transition={{ type: "spring", stiffness: 280, damping: 22 }}
              className="agent-showcase-card relative glass-card rounded-[26px] p-5 pt-24 flex flex-col justify-between"
            >
              {/* Aura Glow */}
              <div
                className="absolute -top-16 left-1/2 -translate-x-1/2 w-48 h-48 pointer-events-none"
                style={{ background: agent.glow }}
              />

              {/* Floating Robot Avatar */}
              <div
                id={index === 0 ? "card1-image-slot" : undefined}
                className="absolute -top-14 left-1/2 -translate-x-1/2 w-32 h-32 rounded-2xl overflow-hidden shadow-lg border border-white/80 bg-white"
              >
                <img
                  id={index === 0 ? "card1-robot-img" : undefined}
                  src={agent.avatar}
                  alt={agent.name}
                  className="w-full h-full object-cover object-top"
                />
              </div>

              <div>
                {/* Header Row */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#1C1921] text-white font-mono text-[11px] font-bold flex items-center justify-center">
                      {agent.step}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 ${agent.badgeColor}`}
                    >
                      <Icon className="w-3 h-3" />
                      {agent.name}
                    </span>
                  </div>
                  <div className="w-7 h-7 rounded-full border border-[#1C1921]/15 flex items-center justify-center text-[#585066]">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Inner Telemetry Box */}
                {agent.mode === "dark" ? (
                  <div className="bg-[#0F0C18] text-white rounded-2xl p-4 font-mono text-xs space-y-2.5 shadow-inner">
                    <div className="text-violet-300/90 font-semibold">
                      {agent.terminalTitle}
                    </div>
                    {agent.metrics.map((m) => (
                      <div
                        key={m.label}
                        className="flex items-center justify-between text-[11px]"
                      >
                        <span className="text-slate-400">{m.label}</span>
                        <span className={m.accent || "text-white font-semibold"}>
                          {m.value}
                        </span>
                      </div>
                    ))}
                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden pt-0">
                      <div
                        className={`h-full rounded-full ${agent.progressColor}`}
                        style={{ width: `${agent.progress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="bg-white/90 border border-[#C7B5E2]/40 rounded-2xl p-4 font-mono text-xs space-y-2">
                    <div className="text-[10px] tracking-wider uppercase text-[#585066] font-bold">
                      {agent.terminalTitle}
                    </div>
                    {agent.metrics.map((m) => (
                      <div
                        key={m.label}
                        className="flex items-center justify-between text-[11px]"
                      >
                        <span className="text-[#585066]">{m.label}</span>
                        <span className={m.accent || "text-[#1C1921] font-semibold"}>
                          {m.value}
                        </span>
                      </div>
                    ))}
                    <div className="w-full h-1.5 bg-[#EBE4F7] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${agent.progressColor}`}
                        style={{ width: `${agent.progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-2 flex items-center justify-between font-mono text-[10px] tracking-wider text-[#585066]">
                <span>{agent.footerLabel}</span>
                <span className="font-bold text-[#1C1921]">{agent.role}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
};
