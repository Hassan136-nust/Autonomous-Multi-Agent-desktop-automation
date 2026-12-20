import Link from "next/link";
import { ArrowUpRight, ArrowUp } from "lucide-react";
import { LeadFigure } from "./CrewMotion";
import s from "./landing.module.css";

export function Footer() {
  return <footer className={s.footer}>
    <div className={s.invite}>
      <div>
        <h2>Give the crew a task.</h2>
        <Link className={s.dark} href="/workflows">Start a workflow <ArrowUpRight size={18}/></Link>
      </div>
      <div className={s.farewell}><LeadFigure/></div>
    </div>
    <nav className={s.bottom} aria-label="Footer">
      <Link className={s.brand} href="/"><img src="/orbii-crew.svg" width="34" height="34" alt=""/>Orbii</Link>
      <Link href="/dashboard">Dashboard</Link>
      <Link href="/universe">3D universe</Link>
      <Link href="/approvals">Approvals</Link>
      <Link href="/audit">Audit log</Link>
      <a href="https://github.com/Hassan136-nust/Autonomous-Multi-Agent-desktop-automation" target="_blank" rel="noreferrer">GitHub</a>
      <a href="#hero-section-root">Back to top <ArrowUp size={16}/></a>
    </nav>
  </footer>;
}
