"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { HeroSection } from "./HeroSection";
import { AgentSwarmShowcase } from "./AgentSwarmShowcase";
import { CapabilitiesBento } from "./CapabilitiesBento";
import { LangGraphStateMachine } from "./LangGraphStateMachine";
import { Footer } from "./Footer";
import s from "./landing.module.css";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger, useGSAP);

export function InteractiveScrollExperience() {
  const wrapper = useRef<HTMLDivElement>(null);
  const traveler = useRef<HTMLImageElement>(null);

  useGSAP(() => {
    const hero = wrapper.current!.querySelector<HTMLElement>("#hero-robot-img")!;
    const slot = wrapper.current!.querySelector<HTMLElement>("#card1-image-slot")!;
    const flyer = traveler.current!;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference) and (min-height: 580px)", () => {
      function place({progress}: ScrollTrigger) {
        const flying = progress > 0 && progress < 1;
        hero.style.visibility = progress === 0 ? "visible" : "hidden";
        slot.style.visibility = progress === 1 ? "visible" : "hidden";
        flyer.style.visibility = flying ? "visible" : "hidden";
        if (!flying) return;

        // Measure both ends on the scroll frame so the flight also works in reverse.
        const start = hero.getBoundingClientRect();
        const end = slot.getBoundingClientRect();
        const t = progress * progress * (3 - 2 * progress);
        const lift = Math.sin(Math.PI * progress);
        const size = gsap.utils.interpolate(start.width, end.width, t);
        const x = gsap.utils.interpolate(start.left, end.left, t);
        const y = gsap.utils.interpolate(start.top, end.top, t) - lift * Math.min(90, innerHeight * .09);
        flyer.style.transform = `translate3d(${x}px,${y}px,0) scale(${size / flyer.offsetWidth}) rotate(${-10 * lift}deg)`;
      }
      ScrollTrigger.create({
        trigger: "#hero-section-root", start: "top top", end: "bottom top",
        onUpdate: place, onRefresh: place,
      });
      return () => {
        hero.style.visibility = slot.style.visibility = "";
        flyer.style.visibility = "hidden";
      };
    });
    const frame = requestAnimationFrame(()=>ScrollTrigger.refresh());
    return () => { cancelAnimationFrame(frame); mm.revert(); };
  }, {scope: wrapper});

  function followAnchor(event: React.MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || !link.hash || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    window.history.pushState(window.history.state, "", link.hash);
    target.scrollIntoView({behavior:"smooth"});
  }

  return <div ref={wrapper} className={s.page} onClick={followAnchor}>
    <img ref={traveler} src="/agents/landing-lead.png" alt="" className={s.traveler}/>
    <HeroSection/>
    <AgentSwarmShowcase/>
    <CapabilitiesBento/>
    <LangGraphStateMachine/>
    <Footer/>
  </div>;
}
