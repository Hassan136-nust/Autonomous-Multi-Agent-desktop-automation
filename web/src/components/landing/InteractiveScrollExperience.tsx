"use client";

import React, { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { HeroSection } from "@/components/landing/HeroSection";
import { AgentSwarmShowcase } from "@/components/landing/AgentSwarmShowcase";
import { AgentUniverse3D } from "@/components/three/AgentUniverse3D";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

export const InteractiveScrollExperience: React.FC = () => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const flyingRobotRef = useRef<HTMLImageElement>(null);

  useGSAP(
    () => {
      const flyBot = flyingRobotRef.current;
      if (!flyBot) return;

      const heroImg = document.getElementById("hero-robot-img") as HTMLImageElement | null;
      const card1Img = document.getElementById("card1-robot-img") as HTMLImageElement | null;
      const card1Slot = document.getElementById("card1-image-slot") as HTMLElement | null;

      if (!heroImg || !card1Img || !card1Slot) return;

      const placeAtHero = () => {
        const r = heroImg.getBoundingClientRect();
        gsap.set(flyBot, {
          position: "fixed",
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
          opacity: 0,
          zIndex: 9999,
          pointerEvents: "none",
        });
      };
      placeAtHero();
      window.addEventListener("resize", placeAtHero);

      ScrollTrigger.create({
        trigger: "#hero-section-root",
        start: "top top",
        end: "bottom 50%",
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;
          const startR = heroImg.getBoundingClientRect();
          const endR = card1Slot.getBoundingClientRect();

          const top = gsap.utils.interpolate(startR.top, endR.top, p);
          const left = gsap.utils.interpolate(startR.left, endR.left, p);
          const width = gsap.utils.interpolate(startR.width, endR.width, p);
          const height = gsap.utils.interpolate(startR.height, endR.height, p);

          const heroOpacity = gsap.utils.clamp(0, 1, 1 - p * 3.5);
          const flyOpacity =
            p < 0.8
              ? gsap.utils.clamp(0, 1, p * 3.5)
              : gsap.utils.clamp(0, 1, 1 - (p - 0.8) * 5);
          const cardOpacity = gsap.utils.clamp(0, 1, (p - 0.8) * 5);

          gsap.set(flyBot, { top, left, width, height, opacity: flyOpacity });
          gsap.set(heroImg, { opacity: heroOpacity });
          gsap.set(card1Img, { opacity: cardOpacity });
        },
        onLeave: () => {
          gsap.set(flyBot, { opacity: 0 });
          gsap.set(heroImg, { opacity: 0 });
          gsap.set(card1Img, { opacity: 1 });
        },
        onEnterBack: () => {
          gsap.set(heroImg, { opacity: 1 });
          gsap.set(flyBot, { opacity: 0 });
          gsap.set(card1Img, { opacity: 0 });
        },
        onLeaveBack: () => {
          gsap.set(heroImg, { opacity: 1 });
          gsap.set(flyBot, { opacity: 0 });
          gsap.set(card1Img, { opacity: 0 });
        },
      });

      return () => {
        window.removeEventListener("resize", placeAtHero);
        gsap.set(heroImg, { clearProps: "opacity" });
        gsap.set(card1Img, { clearProps: "opacity" });
        gsap.set(flyBot, { clearProps: "all" });
      };
    },
    { scope: wrapperRef }
  );

  return (
    <div ref={wrapperRef} className="relative w-full bg-[#F5F2FA]">
      {/* Fixed flying robot clone that travels from Hero down into Card 01 */}
      <img
        ref={flyingRobotRef}
        src="/robot.png"
        alt=""
        aria-hidden="true"
        style={{ position: "fixed", opacity: 0, pointerEvents: "none", zIndex: 9999 }}
        className="object-contain drop-shadow-[0_24px_60px_rgba(70,40,110,0.35)]"
      />

      <HeroSection />
      <AgentSwarmShowcase />

      {/* 3D Spatial Universe Section */}
      <section id="universe-3d" className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="glass-card rounded-[32px] p-6 sm:p-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <span className="tag-pill inline-block px-3.5 py-1 rounded-full text-xs font-mono font-semibold text-[#585066] mb-3">
                3D SPATIAL OBSERVABILITY
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1921]">
                Real-Time Three.js Agent Universe
              </h2>
            </div>
            <Link
              href="/dashboard"
              className="bg-[#1C1921] text-white px-5 py-2.5 rounded-full text-xs font-semibold flex items-center gap-2 w-fit hover:bg-[#312B3B] transition-all"
            >
              Open Live Console
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
          <AgentUniverse3D riskScore={24} activeMode="chief_of_staff" />
        </div>
      </section>

      <footer
        id="architecture"
        className="w-full max-w-7xl mx-auto px-6 py-10 border-t border-[#C7B5E2]/40 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#585066]"
      >
        <div className="flex items-center gap-2 font-semibold text-[#1C1921]">
          <img src="/logo.png" alt="HUNTR" className="w-5 h-5 object-contain" />
          <span>HUNTR · Human-in-the-Loop Multi-Agent Platform</span>
        </div>
        <div className="font-mono">
          FastAPI · LangGraph · Groq · Redis BullMQ · PostgreSQL · Three.js · MediaPipe
        </div>
      </footer>
    </div>
  );
};
