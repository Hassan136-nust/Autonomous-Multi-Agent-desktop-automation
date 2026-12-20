import { CrewCardAction } from "./CrewCardAction";
import m from "./crewCards.module.css";
import { useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import gsap from "gsap";
import { crew, LandingPortrait } from "./LandingPortrait";
import s from "./landing.module.css";

export function AgentSwarmShowcase() {
  const section = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);

  useGSAP(() => {
    const area = viewport.current!, track = row.current!;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference) and (min-height: 580px)", () => {
      const distance = () => Math.max(0, track.scrollWidth - area.clientWidth);
      const tween = gsap.to(track, {
        x: () => -distance(), ease: "none",
        scrollTrigger: {
          trigger: section.current, start: "top top", end: () => "+=" + distance(),
          pin: true, scrub: true, invalidateOnRefresh: true, refreshPriority: 2,
        }
      });
      trigger.current = tween.scrollTrigger ?? null;
      return () => { trigger.current = null; };
    });
    return () => mm.revert();
  }, {scope: section});

  function advance(direction: number) {
    const track = row.current!;
    const amount = (track.children[1] as HTMLElement).offsetLeft - (track.children[0] as HTMLElement).offsetLeft;
    const scroll = trigger.current;
    if (!scroll) return viewport.current?.scrollBy({left: direction * amount});
    window.scrollTo({top: gsap.utils.clamp(scroll.start, scroll.end, scroll.scroll() + direction * amount), behavior:"smooth"});
  }

  return <section ref={section} id="agent-swarm" className={s.swarm}>
    <div className={s.heading}>
      <div><span className={s.eyebrow}>The Orbii team</span><h2>Meet the crew.</h2></div>
      <div className={s.arrows}>
        <button aria-label="Previous agent" onClick={()=>advance(-1)}><ArrowLeft/></button>
        <button aria-label="Next agent" onClick={()=>advance(1)}><ArrowRight/></button>
      </div>
    </div>
    <div ref={viewport} className={s.viewport}>
      <div ref={row} className={s.row}>
        {crew.map(([name,task,description,color],index)=>
          <article key={name} className={s.card} style={{backgroundColor:color}}>
            <div className={s.cardTop}><span>0{index+1}</span><span>{task}</span></div>
            <div className={`${s.slot} ${m.portrait}`} data-agent={index} id={!index?"card1-image-slot":undefined}>
              <LandingPortrait index={index}/>
              <CrewCardAction role={index}/>
            </div>
            <h3>{name}</h3>
            <p>{description}</p>
          </article>)}
      </div>
    </div>
  </section>;
}
