"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Compass, ShieldCheck, Activity } from "lucide-react";
import { Navbar } from "./Navbar";

const CAPABILITY_TAGS = [
  "Multi-Agent Planning",
  "Predictive Risk Checks",
  "Isolated Sandboxing",
  "Command Verification",
  "Touchless Approvals",
  "Tamper-Proof Audit",
];

export const HeroSection: React.FC = () => {
  return (
    <section
      id="hero-section-root"
      className="w-full min-h-screen bg-[#F5F2FA] p-3 sm:p-6 flex flex-col justify-between"
    >
      {/* Main Soft Lavender Hero Container */}
      <div className="relative w-full max-w-7xl mx-auto bg-[#D8CBEB] rounded-[36px] overflow-hidden shadow-2xl border border-white/60 flex flex-col justify-between min-h-[720px]">
        <Navbar />

        {/* Centerpiece Robot Visual (Positioned Left-Center matching HUNTR) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 overflow-hidden"
        >
          {/* Ambient glow behind left-positioned robot */}
          <div className="absolute w-[420px] h-[420px] rounded-full bg-purple-300/45 blur-3xl -z-10 animate-pulse -translate-x-20 md:-translate-x-32 lg:-translate-x-44" />

          <motion.img
            id="hero-robot-img"
            src="/robot.png"
            alt="HUNTR Autonomous Supervisor"
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            className="h-[540px] sm:h-[660px] object-contain opacity-95 drop-shadow-[0_24px_48px_rgba(95,75,138,0.25)] -translate-x-20 md:-translate-x-32 lg:-translate-x-44"
          />

          {/* Floating subtle glass ring overlay details */}
          <div className="absolute top-1/6 left-[48%] w-40 h-40 rounded-full border border-white/60 bg-white/10 backdrop-blur-xs pointer-events-none hidden md:block" />
          <div className="absolute bottom-1/3 right-1/4 w-32 h-32 rounded-full border border-purple-200/70 bg-purple-100/15 backdrop-blur-xs pointer-events-none hidden md:block" />
        </motion.div>

        {/* Main Content Overlay */}
        <div className="relative z-20 px-6 sm:px-10 py-6 flex-1 flex flex-col justify-between">
          {/* Top Row: Explore Radar Pill (Left) & Headline (Right) */}
          <div className="flex flex-col md:flex-row items-start justify-between gap-6 pt-2">
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.97 }}
              onClick={() =>
                document
                  .querySelector("#agent-swarm")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
              className="relative glass-pill px-4 py-2.5 rounded-full flex items-center gap-3 cursor-pointer"
            >
              <span className="relative flex items-center justify-center w-7 h-7 rounded-full bg-[#1C1921] text-white">
                <span className="absolute inset-0 rounded-full bg-[#1C1921]/40 animate-radar" />
                <Compass className="w-3.5 h-3.5 relative z-10" />
              </span>
              <div className="text-left">
                <div className="text-xs font-bold text-[#1C1921]">
                  Explore Swarm
                </div>
                <div className="text-[10px] font-mono text-[#585066]">
                  4 AGENTS ONLINE
                </div>
              </div>
            </motion.button>

            <motion.div
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.75, delay: 0.15 }}
              className="max-w-md text-left md:text-right self-end md:self-auto"
            >
              <div className="inline-flex items-center gap-1.5 glass-pill px-3 py-1 rounded-full text-[11px] font-mono font-semibold text-[#585066] mb-3">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1C1921]" />
                AUTONOMOUS DESKTOP INTELLIGENCE
              </div>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#1C1921] leading-[1.08]">
                Intelligence That Acts. Control That Stays Yours.
              </h1>
              <p className="text-sm text-[#585066] mt-3 leading-relaxed">
                An intelligent multi-agent team that plans, verifies, and executes
                complex desktop workflows—while keeping you effortlessly in control.
              </p>
              <div className="mt-5 flex items-center md:justify-end gap-3">
                <Link
                  href="/workflows"
                  className="bg-[#1C1921] text-white px-5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 hover:bg-[#312B3B] transition-all shadow-lg"
                >
                  Launch Workflow
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/approvals"
                  className="glass-pill px-5 py-2.5 rounded-full text-xs font-semibold text-[#1C1921] hover:bg-white transition-all"
                >
                  Gesture Gate
                </Link>
              </div>
            </motion.div>
          </div>

          {/* Bottom Row: Floating Glass Cards & Tag Cloud */}
          <div className="flex flex-col lg:flex-row items-end justify-between gap-6 pt-12 pb-2">
            <div className="flex flex-col sm:flex-row items-stretch gap-4 w-full lg:w-auto">
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="glass-card rounded-[24px] p-4 w-full sm:w-60"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-bold text-[#585066]">
                    RISK ENGINE
                  </span>
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                </div>
                <div className="text-2xl font-bold font-mono text-[#1C1921]">
                  18.4 <span className="text-xs font-normal text-[#585066]">/ 100</span>
                </div>
                <p className="text-[11px] text-[#585066] mt-1">
                  AST parser &amp; Canary shield active across all nodes.
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
                className="glass-card rounded-[24px] p-4 w-full sm:w-60"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-bold text-[#585066]">
                    GROQ LPU SPEED
                  </span>
                  <Activity className="w-4 h-4 text-violet-700" />
                </div>
                <div className="text-2xl font-bold font-mono text-[#1C1921]">
                  380 <span className="text-xs font-normal text-[#585066]">tok/s</span>
                </div>
                <p className="text-[11px] text-[#585066] mt-1">
                  LangGraph ReAct + Tavily live search + PostgreSQL UoW.
                </p>
              </motion.div>
            </div>

            <div className="flex flex-wrap justify-start lg:justify-end gap-2 max-w-md">
              {CAPABILITY_TAGS.map((tag) => (
                <span
                  key={tag}
                  className="tag-pill px-3.5 py-1.5 rounded-full text-xs font-medium text-[#1C1921] cursor-default"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
