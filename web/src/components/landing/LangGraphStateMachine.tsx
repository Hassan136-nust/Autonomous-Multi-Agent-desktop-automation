"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { crew, LandingPortrait } from "./LandingPortrait";
import styles from "./story.module.css";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger, useGSAP);

// Island centres in percentages of the painted backdrop, in crew order.
const islands = [[48,55],[17.5,35],[73,31],[87,54],[69.5,82],[20,77]];
const steps = [
  [0,1,"Plan the fix","A customer’s $50 order missed the discount. The planner starts by tracing the checkout rule."],
  [0,2,"Find the cause","The researcher finds the problem. Checkout only applies the discount to orders above $50."],
  [0,3,"Change the rule","The worker edits a private copy so orders of exactly $50 qualify too."],
  [3,4,"Test the boundary","The validator checks three orders. $49 stays at full price, while $50 and $51 get the discount."],
  [0,5,"Wait for approval","Security checks the patch for sensitive files. You decide whether to open a draft pull request."],
] as const;

export function LangGraphStateMachine() {
  const section = useRef<HTMLElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const recipient = useRef<HTMLDivElement>(null);
  const animation = useRef<gsap.core.Timeline | null>(null);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [from,to,title,description] = steps[step];
  const [x,y] = islands[from];
  const [u,v] = islands[to];
  const cx = from === 3 ? 75 : (x+u)/2;
  const cy = from === 3 ? 49 : Math.min(y,v)-30;
  const route = `M${x} ${y-10} Q${cx} ${cy} ${u} ${v-10}`;

  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add("(min-height: 700px) and (min-width: 801px) and (prefers-reduced-motion: no-preference), (min-height: 700px) and (max-width: 800px) and (max-aspect-ratio: 4/5) and (prefers-reduced-motion: no-preference)", () => {
      trigger.current = ScrollTrigger.create({
        trigger: section.current, start: "top top", end: "+=2000", pin: true,
        onUpdate: self => setStep(Math.min(steps.length-1, Math.floor(self.progress*steps.length))),
      });
      return () => { trigger.current = null; };
    });
    return () => media.revert();
  }, {scope: section});

  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const paper = plane.current!;
      const board = stage.current!;
      const progress = {t:0};
      const flight = gsap.timeline({repeat:-1, repeatDelay:1});
      animation.current = flight;
      flight.to(progress, { t:1, duration:1.85, ease:"power1.inOut", onUpdate() {
        const t = progress.t, a = 1-t;
        const dx = a*(cx-x)+t*(u-cx);
        const dy = a*(cy-y+10)+t*(v-10-cy);
        const angle = Math.atan2(dy*board.offsetHeight,dx*board.offsetWidth);
        paper.style.left = (a*a*x+2*a*t*cx+t*t*u)+"%";
        paper.style.top = (a*a*(y-10)+2*a*t*cy+t*t*(v-10))+"%";
        paper.style.transform = `translate(-50%,-50%) rotate(${angle}rad) scaleY(${dx<0?-1:1})`;
        paper.style.opacity = String(Math.min(1,t*6,a*6));
      }})
      .to(recipient.current,{yPercent:-15, duration:.24, ease:"power2.out"},1.38)
      .to(recipient.current,{yPercent:0, duration:.46, ease:"bounce.out"});
      return () => {
        paper.style.opacity = "0";
        animation.current = null;
      };
    });
    return () => media.revert();
  }, {scope:section,dependencies:[step],revertOnUpdate:true});

  useGSAP(() => { animation.current?.paused(paused); }, {dependencies:[step,paused]});

  function select(index:number) {
    const pin = trigger.current;
    if (pin) pin.scroll(pin.start+(index+.45)*(pin.end-pin.start)/steps.length);
    setStep(index);
  }

  return <section id="state-machine" ref={section} className={styles.story} aria-label="Example workflow">
    <header className={styles.heading}>
      <h2>How the crew works.</h2>
      <button className={styles.pause} onClick={()=>setPaused(!paused)} aria-label={paused?"Play animation":"Pause animation"}>
        {paused?<Play size={17}/>:<Pause size={17}/>}
      </button>
    </header>
    <div className={styles.frame}>
      <div className={styles.stage} ref={stage} data-paused={paused} aria-hidden="true">
        <svg className={styles.trail} viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d={route} fill="none" stroke="#563582" strokeWidth="2.5" strokeDasharray="3 8" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
        </svg>
        {islands.map(([left,top],i)=>
          <div key={i} className={styles.island} style={{left:left+"%",top:top+"%"}} data-active={i===to} data-chief={i===0}>
            <div ref={i===to?recipient:null} className={styles.figure}><LandingPortrait index={i}/></div>
            <span>{crew[i][0]}</span>
          </div>)}
        <div className={styles.plane} ref={plane}>
          <svg viewBox="0 0 52 40"><path fill="#fff" stroke="#553285" strokeLinejoin="round" strokeWidth="2" d="M2 2 50 19 3 37 11 20Z"/>
            <path fill="#ae88f3" d="M10 18 47 19 11 24 3 35Z"/><path fill="#68429b" d="M10 18 47 19 11 21Z"/>
          </svg>
        </div>
      </div>
      <div className={styles.panel}>
        <div className={styles.copy} aria-live="polite">
          <small>0{step+1} / 05 &nbsp; · &nbsp; {crew[from][0]} <ArrowRight size={14}/> {crew[to][0]}</small>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <nav aria-label="Workflow steps">
          <button disabled={!step} aria-label="Previous step" onClick={()=>select(step-1)}><ArrowLeft size={19}/></button>
          {steps.map((item,i)=><button key={item[2]} className={styles.dot} aria-label={item[2]} aria-current={i===step?"step":undefined} onClick={()=>select(i)}/>)}
          <button aria-label={step===4?"Restart example":"Next step"} onClick={()=>select((step+1)%steps.length)}><ArrowRight size={19}/></button>
        </nav>
      </div>
    </div>
  </section>;
}
