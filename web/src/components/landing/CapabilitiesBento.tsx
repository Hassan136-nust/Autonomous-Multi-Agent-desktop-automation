"use client";

import React, { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Cpu, ShieldCheck, Layers, Hand, Lock, Sparkles } from "lucide-react";
import MoltenMetal from "@/components/ui/MoltenMetal";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

export const CapabilitiesBento: React.FC = () => {
  const sectionRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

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
          duration: 0.8,
          stagger: 0.14,
          ease: "power3.out",
          scrollTrigger: {
            trigger: gridRef.current,
            start: "top 80%",
            toggleActions: "play none none reverse",
          },
        }
      );
    },
    { scope: sectionRef }
  );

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
            <span>ZERO-TRUST CAPABILITIES</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-light text-[#1C1921] tracking-tight">
            Engineered for <span className="font-semibold">Governed Autonomy</span>
          </h2>
          <p className="text-sm sm:text-base text-[#585066] mt-4 max-w-xl">
            Every layer combines deterministic safety verification, Copy-on-Write sandboxing,
            and touchless HCI controls.
          </p>
        </div>

        <div ref={gridRef} className="grid grid-cols-12 gap-6 items-stretch">
          {/* Card 1 (7 cols): OGL WebGL Shader + Control Plane */}
          <div className="col-span-12 lg:col-span-7 relative rounded-[28px] overflow-hidden border border-white/80 shadow-xl min-h-[340px] flex flex-col justify-between p-7 bg-[#1C1921] text-white">
            <div className="absolute inset-0 opacity-45 pointer-events-none">
              <MoltenMetal speed={0.4} />
            </div>
            <div className="relative z-10 flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-md font-mono text-[11px] font-semibold">
                OGL WEBGL SHADER · DUAL-TIER CONTROL PLANE
              </span>
              <Sparkles className="w-5 h-5 text-purple-300" />
            </div>
            <div className="relative z-10 space-y-2 mt-16">
              <h3 className="text-2xl font-bold tracking-tight">
                Node.js BullMQ + Python LangGraph Engine
              </h3>
              <p className="text-sm text-white/80 max-w-lg">
                Transactional Outbox guarantees zero lost events while Groq LPU inference
                executes ReAct tool calls at 380+ tokens/sec.
              </p>
            </div>
          </div>

          {/* Card 2 (5 cols): 5-Factor Risk Gate */}
          <div className="col-span-12 lg:col-span-5 glass-card rounded-[28px] p-7 flex flex-col justify-between min-h-[340px]">
            <div className="flex items-center justify-between">
              <span className="tag-pill px-3 py-1 rounded-full font-mono text-[11px] font-bold text-[#1C1921]">
                PREDICTIVE RISK GATEWAY
              </span>
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
            </div>
            <div className="space-y-3 my-4 font-mono text-xs">
              <div className="flex justify-between p-2.5 rounded-xl bg-white/80 border border-[#C7B5E2]/40">
                <span>AST Safety Parser</span>
                <span className="text-emerald-700 font-bold">ACTIVE</span>
              </div>
              <div className="flex justify-between p-2.5 rounded-xl bg-white/80 border border-[#C7B5E2]/40">
                <span>Canary Token Shield</span>
                <span className="text-purple-700 font-bold">0 LEAKS</span>
              </div>
              <div className="flex justify-between p-2.5 rounded-xl bg-white/80 border border-[#C7B5E2]/40">
                <span>Outbound Egress Proxy</span>
                <span className="text-amber-700 font-bold">ALLOW-LISTED</span>
              </div>
            </div>
            <p className="text-xs text-[#585066]">
              Score &ge; 50 pauses execution and routes directly to Human Oversight.
            </p>
          </div>

          {/* Card 3 (4 cols) */}
          <div className="col-span-12 lg:col-span-4 glass-card rounded-[28px] p-6 flex flex-col justify-between min-h-[260px]">
            <Layers className="w-6 h-6 text-violet-700" />
            <div>
              <h4 className="text-lg font-bold text-[#1C1921]">Copy-on-Write Shadow</h4>
              <p className="text-xs text-[#585066] mt-1">
                All filesystem writes stage in an isolated overlay with visual unified diffs before atomic promotion.
              </p>
            </div>
          </div>

          {/* Card 4 (4 cols) */}
          <div className="col-span-12 lg:col-span-4 glass-card rounded-[28px] p-6 flex flex-col justify-between min-h-[260px]">
            <Hand className="w-6 h-6 text-emerald-700" />
            <div>
              <h4 className="text-lg font-bold text-[#1C1921]">Touchless Webcam Gestures</h4>
              <p className="text-xs text-[#585066] mt-1">
                MediaPipe Hands 60 FPS edge inference: Thumbs-Up (1.5s dwell) approves, Open-Palm halts instantly.
              </p>
            </div>
          </div>

          {/* Card 5 (4 cols) */}
          <div className="col-span-12 lg:col-span-4 glass-card rounded-[28px] p-6 flex flex-col justify-between min-h-[260px]">
            <Lock className="w-6 h-6 text-amber-700" />
            <div>
              <h4 className="text-lg font-bold text-[#1C1921]">SHA-256 Audit Ledger</h4>
              <p className="text-xs text-[#585066] mt-1">
                Every action, risk verdict, and human approval is cryptographically hash-chained for tamper evidence.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
