import Link from "next/link";
import { useRef } from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { Navbar } from "./Navbar";
import { Mascot } from "../layout/WorkspaceAgent";
import s from "./landing.module.css";
import { LeadFigure } from "./CrewMotion";
import a from "./characters.module.css";

const tools = [
  ["GitHub", "Review a pull request", "/github", "github"],
  ["Verified fixes", "Test a proposed fix", "/github/verified-fix", "fixes"],
  ["Email triage", "Sort your inbox", "/email-triage", "email"],
  ["Meeting prep", "Build a brief", "/meeting-prep", "meeting"],
] as const;

export function HeroSection() {
  const scene = useRef<HTMLDivElement>(null);
  const greeting = useRef<HTMLSpanElement>(null);

  function look(event?: React.PointerEvent<HTMLDivElement>) {
    const node = scene.current;
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = node.getBoundingClientRect();
    const dx = event ? (event.clientX - box.left) / box.width - .5 : 0;
    const dy = event ? (event.clientY - box.top) / box.height - .5 : 0;
    node.style.setProperty("--dx", String(dx));
    node.style.setProperty("--dy", String(dy));
  }

  function sayHi() {
    const bubble = greeting.current;
    if (!bubble) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    bubble.getAnimations().forEach(animation => animation.cancel());
    bubble.animate([
      {opacity:0, transform:still ? "none" : "translateY(10px) scale(.8)"},
      {opacity:1, transform:"none", offset:.13},
      {opacity:1, transform:"none", offset:.82},
      {opacity:0, transform:still ? "none" : "translateY(-6px)"}
    ], {duration:2100, easing:"ease-out"});
  }

  return <section id="hero-section-root" className={s.home}>
    <div className={s.sceneTop} ref={scene} onPointerMove={e=>look(e)} onPointerLeave={()=>look()}>
      <div className={s.landscape} aria-hidden="true"/>
      <Navbar />
      <div className={s.hero}>
        <div className={s.copy}>
          <h1>Your desktop<br/><em>has a crew.</em></h1>
          <p>Let Orbii’s AI agents review code, sort your inbox and prep for meetings. You approve the changes.</p>
          <div className={s.actions}>
            <Link className={s.primary} href="/workflows">Start a workflow <ArrowUpRight size={19}/></Link>
            <a href="#agent-swarm">Meet the crew <ArrowDown size={17}/></a>
          </div>
        </div>
        <div className={s.sky}>
          <div className={s.float}>
            <button className={s.greeter} id="hero-robot-img" type="button" aria-label="Say hello to Orbii" onClick={sayHi}>
              <LeadFigure hero>
                <span className={a.greeting} ref={greeting}>Hey there!</span>
              </LeadFigure>
            </button>
          </div>
        </div>
      </div>
    </div>
    <nav className={s.shortcuts} aria-label="Workspaces">
      {tools.map(([title, detail, href, role])=><Link href={href} key={href}>
        <span className={s.helper}><Mascot role={role} working/></span>
        <span><b>{title}</b><small>{detail}</small></span>
        <ArrowUpRight size={17} aria-hidden="true"/>
      </Link>)}
    </nav>
  </section>;
}
