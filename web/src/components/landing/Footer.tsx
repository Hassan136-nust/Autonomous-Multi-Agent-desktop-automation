"use client";

import React from "react";
import { motion } from "framer-motion";
import Link from "next/link";

export const Footer: React.FC = () => {
  return (
    <footer className="relative w-full bg-gradient-to-b from-[#F5F2FA] via-[#DECFF3] to-[#B59DE1] text-slate-950 pt-20 pb-0 overflow-hidden font-mono selection:bg-slate-950 selection:text-white">
      {/* Signature Luminous Purple Background Glow */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-gradient-to-t from-[#8B5CF6]/35 via-[#A78BFA]/25 to-transparent rounded-full blur-[120px] pointer-events-none" />

      {/* Main Container */}
      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-6 sm:px-10">
        {/* Top Multi-Column Links */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-8 pb-20 text-[11px] font-mono uppercase tracking-wider">
          <div className="flex flex-col gap-3">
            <span className="text-slate-500 font-normal">Platform</span>
            <ul className="space-y-2 text-slate-700 font-semibold">
              <li><Link href="/dashboard" className="hover:text-slate-950 transition-colors">Dashboard</Link></li>
              <li><Link href="/workflows" className="hover:text-slate-950 transition-colors">AI Workflows</Link></li>
              <li><Link href="/approvals" className="hover:text-slate-950 transition-colors">Gesture Gate</Link></li>
              <li><Link href="/audit" className="hover:text-slate-950 transition-colors">Audit Ledger</Link></li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <span className="text-slate-500 font-normal">Capabilities</span>
            <ul className="space-y-2 text-slate-700 font-semibold">
              <li><a href="#agent-swarm" className="hover:text-slate-950 transition-colors">7-Agent Swarm</a></li>
              <li><a href="#capabilities" className="hover:text-slate-950 transition-colors">Shadow Sandbox</a></li>
              <li><a href="#universe-3d" className="hover:text-slate-950 transition-colors">3D Spatial View</a></li>
              <li><a href="#capabilities" className="hover:text-slate-950 transition-colors">5-Factor Risk</a></li>
            </ul>
          </div>

          <div className="flex flex-col gap-3">
            <span className="text-slate-500 font-normal">Architecture</span>
            <ul className="space-y-2 text-slate-950 font-bold">
              <li><a href="#hero-section-root" className="hover:opacity-75 transition-opacity">Overview</a></li>
              <li><a href="#capabilities" className="hover:opacity-75 transition-opacity">LangGraph ReAct</a></li>
              <li><a href="#universe-3d" className="hover:opacity-75 transition-opacity">Three.js WebGL</a></li>
              <li><Link href="/approvals" className="hover:opacity-75 transition-opacity">MediaPipe Hands</Link></li>
              <li><Link href="/audit" className="hover:opacity-75 transition-opacity">SHA-256 Chain</Link></li>
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-3 flex flex-wrap items-start justify-between gap-6 pt-2 md:pt-0">
            <a
              href="https://github.com/Hassan136-nust/Autonomous-Multi-Agent-desktop-automation"
              target="_blank"
              rel="noreferrer"
              className="text-slate-950 font-bold hover:opacity-70 transition-opacity"
            >
              GitHub
            </a>
            <a href="#agent-swarm" className="text-slate-950 font-bold hover:opacity-70 transition-opacity">
              Swarm Docs
            </a>
            <Link href="/dashboard" className="text-slate-950 font-bold hover:opacity-70 transition-opacity">
              Console
            </Link>
            <Link href="/approvals" className="text-slate-950 font-bold hover:opacity-70 transition-opacity">
              Live Demo
            </Link>
          </div>
        </div>

        {/* Legal & Copyright Row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-12 text-[11px] font-mono text-slate-700 uppercase tracking-wider">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 flex items-center justify-center">
              <img src="/logo.png" alt="HUNTR" className="w-full h-full object-contain" />
            </div>
            © {new Date().getFullYear()} HUNTR CORP. ALL RIGHTS RESERVED.
          </div>

          <div className="flex items-center gap-8 text-slate-950 font-bold">
            <Link href="/audit" className="hover:opacity-70 transition-opacity">SECURITY POLICY</Link>
            <Link href="/approvals" className="hover:opacity-70 transition-opacity">HUMAN GOVERNANCE</Link>
          </div>
        </div>
      </div>

      {/* Massive Geometric Watermark Typography */}
      <div className="relative z-10 w-full overflow-hidden leading-none select-none pointer-events-none pt-4 pb-0">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          viewport={{ once: true }}
          className="w-full flex justify-center items-center"
        >
          <h1 className="text-[13vw] font-black tracking-[-0.08em] text-slate-950 text-center leading-[0.72] uppercase font-mono w-full drop-shadow-sm scale-y-110">
            HUNTR
          </h1>
        </motion.div>
      </div>
    </footer>
  );
};
