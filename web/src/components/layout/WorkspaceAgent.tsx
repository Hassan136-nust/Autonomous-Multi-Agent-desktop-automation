"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import s from "./WorkspaceAgent.module.css";

type Role = "github" | "fixes" | "email" | "meeting";
type Props = { role: Role; activity?: string };

// Positions are in the local 100 x 100 coordinates of each sprite quadrant.
function Tools({ role }: { role: Role }) {
  switch (role) {
    case "github":
      return <g>
        <rect x="32" y="56" width="40" height="22" rx="3" fill="#211b39" />
        <path d="M38 62h4m-2-2v4m-2 8h4" stroke="#c5a4ff" strokeWidth="1.7" />
        <path className={s.diff} pathLength="1" d="M46 62h20" stroke="#61f5c3" strokeWidth="2.5" />
        <path className={s.diff} pathLength="1" d="M46 72h13" stroke="#ff929f" strokeWidth="2.5" />
        <path className={s.scan} d="M31 58h42" stroke="#f3e3ff" strokeWidth="1.1" />
      </g>;
    case "fixes":
      return <g>
        <g className={s.gear} fill="#556183" stroke="#dde3fc" strokeWidth="2">
          <circle cx="45" cy="69" r="11" />
          {Array.from({length:8},(_,i)=><path key={i} transform={`rotate(${i*45} 45 69)`} d="M45 56v3" strokeWidth="5" />)}
          <circle cx="45" cy="69" r="4" fill="#8edfd2"/>
        </g>
        <path className={s.sparks} d="M83 24l-2-7m6 7 4-9m1 12 7-3" stroke="#ffdc72" strokeWidth="3"/>
      </g>;
    case "email":
      return <g>
        {[-1,1].map(side=><g key={side} transform={`translate(${side < 0 ? 14 : 91} 57) rotate(${side * 16})`}>
          <g className={s.letter}>
            <rect x="-11" y="-7" width="22" height="15" rx="3" fill="#fffaf4" />
            <path d="M-10-5 0 2 10-5" stroke="#9382c6" fill="none" strokeWidth="2" />
          </g>
        </g>)}
      </g>;
    case "meeting":
      return <g transform="rotate(-10 30 66)">
        {[0,1,2].map(i=><path className={s.note} key={i} pathLength="1" d={`M23 ${60+i*5}h${i===2?9:15}`}
          stroke="#523a89" strokeWidth="2.5"/>)}
        <path className={s.cursor} d="M0-1v2" stroke="#fcf7ff" strokeWidth="2.5"/>
        <g transform="translate(89 23) rotate(10)">
          <path d="M-9-9h18a7 7 0 0 1 7 7v4a7 7 0 0 1-7 7H-3l-8 5 2-5a7 7 0 0 1-7-7v-4a7 7 0 0 1 7-7Z" fill="#fff8ef"/>
          {[-6,0,6].map((cx,i)=><circle key={cx} className={s.thought} cx={cx} r="2" fill="#66428e"
            style={{animationDelay: `${i * .16}s`}}/>)}
        </g>
      </g>;
  }
}

export function Mascot({ role, working }: { role: Role; working: boolean }) {
  return <span className={s.character} data-role={role} data-working={working} aria-hidden="true">
    {working && <svg viewBox="0 0 100 100" strokeLinecap="round" strokeLinejoin="round"><Tools role={role}/></svg>}
  </span>;
}

export function WorkspaceAgent({ role, activity = "" }: Props) {
  const anchor = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const working = Boolean(activity);
  useEffect(() => {
    const node = anchor.current;
    if (!node || !working || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setAway(entry.intersectionRatio < .35), {threshold: .35});
    observer.observe(node);
    return () => { observer.disconnect(); setAway(false); };
  }, [working]);

  return <>
    <div ref={anchor} className={`gh-orbits ${s.stage}`}>
      <i/><i/><i/>
      <Mascot role={role} working={working}/>
      <span className={s.caption} role="status">{activity}</span>
    </div>
    {working && away && createPortal(
      <div className={s.dock} aria-hidden="true">
        <Mascot role={role} working/>{activity}
      </div>, document.body
    )}
  </>;
}
