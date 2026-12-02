"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  GitBranch,
  Hand,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface StateNode {
  stage: number;
  id: string;
  name: string;
  role: string;
  avatar: string;
  badgeColor: string;
  ringColor: string;
  safeMsg: string;
  riskyMsg: string;
  envelope: string;
}

const STATE_NODES: Record<string, StateNode> = {
  supervisor: {
    stage: 0,
    id: "supervisor",
    name: "01 · Supervisor",
    role: "Chief of Staff",
    avatar: "/robot.png",
    badgeColor: "text-purple-800 bg-purple-100",
    ringColor: "#7C3AED",
    safeMsg: "Routing executive goal -> Planner",
    riskyMsg: "Routing production ops -> Planner",
    envelope: "AgentMessageEnvelope(sender='SUPERVISOR', type='GOAL_INTAKE', confidence=0.98)",
  },
  planner: {
    stage: 1,
    id: "planner",
    name: "02 · Planner",
    role: "LangGraph DAG",
    avatar: "/agents/agent-supervisor.jpg",
    badgeColor: "text-indigo-800 bg-indigo-100",
    ringColor: "#6366F1",
    safeMsg: "Built 5-node read-only DAG",
    riskyMsg: "Detected shell_exec mutation in DAG",
    envelope: "PlannerAgent.decompose_goal(steps=5, fork=['RESEARCH', 'WORKER'])",
  },
  researcher: {
    stage: 2,
    id: "researcher",
    name: "03 · Researcher",
    role: "Tavily + RAG",
    avatar: "/agents/agent-researcher.jpg",
    badgeColor: "text-sky-800 bg-sky-100",
    ringColor: "#0EA5E9",
    safeMsg: "Fetched 4 live citations",
    riskyMsg: "Checked production runbook context",
    envelope: "ResearchAgent(source='tavily_live_search', citations=4, cosine=0.96)",
  },
  worker: {
    stage: 2,
    id: "worker",
    name: "04 · Worker",
    role: "Shadow CoW",
    avatar: "/agents/agent-worker.jpg",
    badgeColor: "text-emerald-800 bg-emerald-100",
    ringColor: "#10B981",
    safeMsg: "Prepared Markdown briefing",
    riskyMsg: "Staged rm / deploy diff in CoW overlay",
    envelope: "ShadowWorkspace.stage_diff(isolated=True, idempotency='sha256:9f82a...')",
  },
  validator: {
    stage: 3,
    id: "validator",
    name: "05 · Validator",
    role: "Evals Scorecard",
    avatar: "/agents/agent-validator.jpg",
    badgeColor: "text-pink-800 bg-pink-100",
    ringColor: "#EC4899",
    safeMsg: "Quality Eval: 9.8/10 PASS",
    riskyMsg: "Flagged irreversible OS target",
    envelope: "ValidatorAgent.scorecard(accuracy=0.98, hallucination=0.01, verdict='VERIFIED')",
  },
  security: {
    stage: 4,
    id: "security",
    name: "06 · Shield",
    role: "Canary & Entropy",
    avatar: "/agents/agent-security.jpg",
    badgeColor: "text-amber-800 bg-amber-100",
    ringColor: "#F59E0B",
    safeMsg: "0 Injections · Canary Safe",
    riskyMsg: "0 Injections · Egress Escalation",
    envelope: "SecurityAgent(canary_leaks=0, entropy=3.12, egress_allowlist=True)",
  },
  risk: {
    stage: 5,
    id: "risk",
    name: "07 · Risk Gate",
    role: "5-Factor + AST",
    avatar: "/agents/agent-risk.jpg",
    badgeColor: "text-violet-900 bg-violet-100",
    ringColor: "#8B5CF6",
    safeMsg: "Score: 14/100 -> AUTO_ALLOW",
    riskyMsg: "Score: 84/100 -> HITL_INTERRUPT",
    envelope: "PolicyGateway.evaluate(formula='100*sum(w*x)', decision='BRANCH_OUTCOME')",
  },
};

export const LangGraphStateMachine: React.FC = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [scenario, setScenario] = useState<"safe" | "risky">("risky");
  const [activeStage, setActiveStage] = useState<number>(5);
  const [selectedNodeId, setSelectedNodeId] = useState<string>("risk");
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  // GSAP ScrollTrigger: Advances state machine stage smoothly as user scrolls through section
  useGSAP(
    () => {
      if (!sectionRef.current) return;
      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: "top 68%",
        end: "bottom 55%",
        scrub: true,
        onUpdate: (self) => {
          if (autoPlay) return;
          const computed = Math.min(6, Math.floor(self.progress * 7));
          setActiveStage(computed);
          const stageToId = ["supervisor", "planner", "researcher", "validator", "security", "risk", "risk"];
          setSelectedNodeId(stageToId[computed] || "risk");
        },
      });
    },
    { scope: sectionRef, dependencies: [autoPlay] }
  );

  // Optional auto-play cycle when user toggles "Replay Flow"
  useEffect(() => {
    if (!autoPlay) return;
    const timer = setInterval(() => {
      setActiveStage((prev) => {
        const next = (prev + 1) % 7;
        const stageToId = ["supervisor", "planner", "researcher", "validator", "security", "risk", "risk"];
        setSelectedNodeId(stageToId[next]);
        return next;
      });
    }, 1100);
    return () => clearInterval(timer);
  }, [autoPlay]);

  const selectedNode = STATE_NODES[selectedNodeId] || STATE_NODES.risk;

  const renderNodeCard = (node: StateNode) => {
    const isReached = activeStage >= node.stage;
    const isCurrent = activeStage === node.stage || selectedNodeId === node.id;

    return (
      <motion.button
        key={node.id}
        type="button"
        onClick={() => {
          setAutoPlay(false);
          setActiveStage(node.stage);
          setSelectedNodeId(node.id);
        }}
        animate={{
          scale: isCurrent ? 1.05 : isReached ? 1.0 : 0.96,
          opacity: isReached ? 1 : 0.52,
        }}
        whileHover={{ y: -4, scale: 1.06 }}
        transition={{ type: "spring", stiffness: 280, damping: 20 }}
        className={`relative z-20 w-[148px] rounded-2xl p-2.5 text-left transition-shadow cursor-pointer border backdrop-blur-xl ${
          isCurrent
            ? "bg-white border-purple-500 shadow-[0_12px_30px_rgba(124,58,237,0.28)]"
            : isReached
            ? "bg-white/90 border-white shadow-md"
            : "bg-white/60 border-white/60 shadow-xs"
        }`}
      >
        {/* Pulse Ring on Currently Active Node */}
        {isCurrent && (
          <span
            className="absolute -inset-1 rounded-[18px] border-2 animate-pulse pointer-events-none"
            style={{ borderColor: node.ringColor }}
          />
        )}

        <div className="flex items-center gap-2.5">
          <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#F5F2FA] border border-purple-200/70 shrink-0">
            <img
              src={node.avatar}
              alt={node.name}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#1C1921] truncate">{node.name}</div>
            <span
              className={`inline-block mt-0.5 px-1.5 py-0.5 rounded-md font-mono text-[9px] font-semibold ${node.badgeColor}`}
            >
              {node.role}
            </span>
          </div>
        </div>

        <div className="mt-2 pt-1.5 border-t border-slate-100 font-mono text-[9px] text-[#585066] truncate">
          {scenario === "safe" ? node.safeMsg : node.riskyMsg}
        </div>
      </motion.button>
    );
  };

  return (
    <section
      id="state-machine"
      ref={sectionRef}
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-20"
    >
      <div className="glass-card rounded-[34px] p-6 sm:p-10">
        {/* Top Header + Scenario Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
          <div>
            <span className="tag-pill inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-mono font-semibold text-[#585066] mb-3">
              <GitBranch className="w-3.5 h-3.5 text-purple-700" />
              LANGGRAPH STATE MACHINE · LIVE TOPOLOGY
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold text-[#1C1921] tracking-tight">
              Scroll-Driven Multi-Agent State Machine
            </h2>
            <p className="text-xs sm:text-sm text-[#585066] mt-1.5 max-w-xl">
              Scroll down to trace packets flowing from Supervisor through parallel execution
              to the Predictive Risk Gate—or switch scenarios to test HITL branching.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-[#EBE4F7] p-1 rounded-full flex items-center gap-1 font-mono text-xs">
              <button
                onClick={() => {
                  setScenario("safe");
                  setActiveStage(6);
                }}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition-all cursor-pointer ${
                  scenario === "safe"
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "text-[#585066] hover:text-[#1C1921]"
                }`}
              >
                ✓ Safe Task (Risk 14)
              </button>
              <button
                onClick={() => {
                  setScenario("risky");
                  setActiveStage(6);
                }}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition-all cursor-pointer ${
                  scenario === "risky"
                    ? "bg-[#161224] text-white shadow-xs"
                    : "text-[#585066] hover:text-[#1C1921]"
                }`}
              >
                🖐 High-Risk Gate (Risk 84)
              </button>
            </div>

            <button
              onClick={() => setAutoPlay((p) => !p)}
              className="glass-pill px-4 py-2 rounded-full font-mono text-xs font-bold text-[#1C1921] flex items-center gap-1.5 hover:bg-white cursor-pointer"
            >
              {autoPlay ? <RotateCcw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {autoPlay ? "Scroll Mode" : "Auto-Play"}
            </button>
          </div>
        </div>

        {/* Interactive State Machine DAG Canvas */}
        <div
          className="relative w-full rounded-[28px] bg-[#EFE9F8] border border-white/80 shadow-inner p-6 sm:p-8 overflow-x-auto"
          style={{
            backgroundImage: "radial-gradient(circle, #C7B5E2 1.1px, transparent 1.1px)",
            backgroundSize: "22px 22px",
          }}
        >
          <div className="relative min-w-[1040px] h-[340px] flex items-center justify-between px-2">
            {/* Animated SVG Wires & Traveling Data Packets */}
            <svg
              viewBox="0 0 1040 340"
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              fill="none"
            >
              {/* Stage 0 -> 1: Supervisor -> Planner */}
              <path
                d="M 152 170 L 185 170"
                stroke={activeStage >= 1 ? "#7C3AED" : "#C7B5E2"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              {/* Stage 1 -> 2 Fork: Planner -> Researcher & Worker */}
              <path
                d="M 333 170 C 352 170, 345 75, 362 75"
                stroke={activeStage >= 2 ? "#0EA5E9" : "#C7B5E2"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              <path
                d="M 333 170 C 352 170, 345 265, 362 265"
                stroke={activeStage >= 2 ? "#10B981" : "#C7B5E2"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              {/* Stage 2 -> 3 Merge: Researcher & Worker -> Validator */}
              <path
                d="M 510 75 C 525 75, 520 170, 539 170"
                stroke={activeStage >= 3 ? "#EC4899" : "#C7B5E2"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              <path
                d="M 510 265 C 525 265, 520 170, 539 170"
                stroke={activeStage >= 3 ? "#EC4899" : "#C7B5E2"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              {/* Stage 3 -> 4: Validator -> Security Shield */}
              <path
                d="M 687 170 C 705 170, 700 75, 716 75"
                stroke={activeStage >= 4 ? "#F59E0B" : "#C7B5E2"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              {/* Stage 4 -> 5: Security Shield -> Risk Gate */}
              <path
                d="M 790 128 L 790 212"
                stroke={activeStage >= 5 ? "#8B5CF6" : "#C7B5E2"}
                strokeWidth="2.5"
                strokeDasharray="5 4"
              />
              {/* Stage 5 -> 6 Conditional Branches: Risk Gate -> Safe vs HITL */}
              <path
                d="M 864 265 C 875 265, 868 95, 882 95"
                stroke={activeStage >= 6 && scenario === "safe" ? "#10B981" : "#C7B5E2"}
                strokeWidth={scenario === "safe" ? "3" : "2"}
                strokeDasharray="6 4"
              />
              <path
                d="M 864 265 L 882 265"
                stroke={activeStage >= 6 && scenario === "risky" ? "#F59E0B" : "#C7B5E2"}
                strokeWidth={scenario === "risky" ? "3" : "2"}
                strokeDasharray="6 4"
              />

              {/* Animated Traveling Energy Packets */}
              {activeStage >= 1 && (
                <circle r="4.5" fill="#7C3AED">
                  <animateMotion dur="1.2s" repeatCount="indefinite" path="M 152 170 L 185 170" />
                </circle>
              )}
              {activeStage >= 2 && (
                <>
                  <circle r="4.5" fill="#0EA5E9">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path="M 333 170 C 352 170, 345 75, 362 75" />
                  </circle>
                  <circle r="4.5" fill="#10B981">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path="M 333 170 C 352 170, 345 265, 362 265" />
                  </circle>
                </>
              )}
              {activeStage >= 3 && (
                <>
                  <circle r="4.5" fill="#EC4899">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path="M 510 75 C 525 75, 520 170, 539 170" />
                  </circle>
                  <circle r="4.5" fill="#EC4899">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path="M 510 265 C 525 265, 520 170, 539 170" />
                  </circle>
                </>
              )}
              {activeStage >= 4 && (
                <circle r="4.5" fill="#F59E0B">
                  <animateMotion dur="1.2s" repeatCount="indefinite" path="M 687 170 C 705 170, 700 75, 716 75" />
                </circle>
              )}
              {activeStage >= 5 && (
                <circle r="4.5" fill="#8B5CF6">
                  <animateMotion dur="1.1s" repeatCount="indefinite" path="M 790 128 L 790 212" />
                </circle>
              )}
              {activeStage >= 6 && (
                <circle r="5" fill={scenario === "safe" ? "#10B981" : "#F59E0B"}>
                  <animateMotion
                    dur="1.2s"
                    repeatCount="indefinite"
                    path={scenario === "safe" ? "M 864 265 C 875 265, 868 95, 882 95" : "M 864 265 L 882 265"}
                  />
                </circle>
              )}
            </svg>

            {/* Col 1: Supervisor */}
            <div className="flex flex-col items-center">
              {renderNodeCard(STATE_NODES.supervisor)}
            </div>

            {/* Col 2: Planner */}
            <div className="flex flex-col items-center">
              {renderNodeCard(STATE_NODES.planner)}
            </div>

            {/* Col 3: Parallel Fork (Researcher + Worker) */}
            <div className="flex flex-col justify-between h-[280px] py-2">
              {renderNodeCard(STATE_NODES.researcher)}
              {renderNodeCard(STATE_NODES.worker)}
            </div>

            {/* Col 4: Validator */}
            <div className="flex flex-col items-center">
              {renderNodeCard(STATE_NODES.validator)}
            </div>

            {/* Col 5: Security Shield + Risk Gate Stacked */}
            <div className="flex flex-col justify-between h-[280px] py-2">
              {renderNodeCard(STATE_NODES.security)}
              {renderNodeCard(STATE_NODES.risk)}
            </div>

            {/* Col 6: Final Conditional Outcome Node */}
            <div className="flex flex-col justify-between h-[250px] py-3 relative z-20">
              <motion.div
                animate={{
                  scale: scenario === "safe" && activeStage >= 6 ? 1.06 : 0.95,
                  opacity: scenario === "safe" ? 1 : 0.4,
                }}
                className={`w-[152px] rounded-2xl p-3 border font-mono text-[10px] transition-all ${
                  scenario === "safe"
                    ? "bg-emerald-950 text-white border-emerald-400 shadow-lg"
                    : "bg-white/70 text-[#585066] border-white"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>AUTO-EXECUTE</span>
                </div>
                <div className="mt-1 opacity-80">Risk &lt; 25 · Commit &amp; Log SHA-256</div>
              </motion.div>

              <motion.div
                animate={{
                  scale: scenario === "risky" && activeStage >= 6 ? 1.06 : 0.95,
                  opacity: scenario === "risky" ? 1 : 0.4,
                }}
                className={`w-[152px] rounded-2xl p-3 border font-mono text-[10px] transition-all ${
                  scenario === "risky"
                    ? "bg-[#161224] text-white border-amber-400 shadow-lg"
                    : "bg-white/70 text-[#585066] border-white"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-amber-400">
                  <Hand className="w-4 h-4" />
                  <span>HITL INTERRUPT</span>
                </div>
                <div className="mt-1 opacity-80">Pause · Require MediaPipe Thumbs-Up</div>
              </motion.div>
            </div>
          </div>
        </div>

        {/* Bottom Live Message Envelope Inspector */}
        <div className="mt-5 rounded-2xl bg-[#161224] text-white p-4 font-mono text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-purple-300 shrink-0" />
            <span className="font-bold text-purple-300 shrink-0">{selectedNode.name}:</span>
            <AnimatePresence mode="wait">
              <motion.span
                key={selectedNode.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="text-slate-200 truncate"
              >
                {selectedNode.envelope}
              </motion.span>
            </AnimatePresence>
          </div>
          <span className="text-[11px] text-emerald-400 shrink-0 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Click any robot node to inspect · Stage {activeStage + 1}/7
          </span>
        </div>
      </div>
    </section>
  );
};
