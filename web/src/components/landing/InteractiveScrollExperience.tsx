"use client";

import React, { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { HeroSection } from "@/components/landing/HeroSection";
import { AgentSwarmShowcase } from "@/components/landing/AgentSwarmShowcase";
import { CapabilitiesBento } from "@/components/landing/CapabilitiesBento";
import { AgentUniverse3D } from "@/components/three/AgentUniverse3D";
import { Footer } from "@/components/landing/Footer";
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

          // Exact pixel interpolation matching Agent-Hack Card 1 slot (-76px pop-out, 176px height)
          const top = gsap.utils.interpolate(startR.top, endR.top, p);
          const left = gsap.utils.interpolate(startR.left, endR.left + endR.width * 0.12, p);
          const width = gsap.utils.interpolate(startR.width, endR.width * 0.76, p);
          const height = gsap.utils.interpolate(startR.height, 176, p);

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
      {/* Fixed flying robot clone traveling smoothly from Hero into Card 01 */}
      <img
        ref={flyingRobotRef}
        src="/robot.png"
        alt=""
        aria-hidden="true"
        style={{ position: "fixed", opacity: 0, pointerEvents: "none", zIndex: 9999 }}
        className="object-contain drop-shadow-[0_24px_60px_rgba(70,40,110,0.35)]"
      />

      {/* Section 1: Hero */}
      <HeroSection />

      {/* Section 2: 7-Agent Pinned Horizontal Scroll */}
      <AgentSwarmShowcase />

      {/* Section 3: Capabilities Bento with OGL MoltenMetal */}
      <CapabilitiesBento />

      {/* Section 4: Interactive HD Three.js Agent Universe */}
      <section id="universe-3d" className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="glass-card rounded-[32px] p-6 sm:p-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <span className="tag-pill inline-block px-3.5 py-1 rounded-full text-xs font-mono font-semibold text-[#585066] mb-3">
                3D SPATIAL OBSERVABILITY
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1921]">
                Interactive Three.js Agent Universe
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

      {/* Section 5: Exact HUNTR Footer */}
      <Footer />
    </div>
  );
};
