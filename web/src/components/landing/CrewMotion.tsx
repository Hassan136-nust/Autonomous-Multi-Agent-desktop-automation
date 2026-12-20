import { Music2, Music4 } from "lucide-react";
import type { ReactNode } from "react";
import a from "./characters.module.css";
import s from "./landing.module.css";

export function LeadFigure({children, hero = false}: {children?: ReactNode; hero?: boolean}) {
  return <span className={a.leader} aria-hidden="true">
    <img fetchPriority={hero ? "high" : "auto"} className={s.lead} src="/agents/landing-lead.png" alt=""/>
    {[0,1].map(side => <span key={side} className={a.eye}>
      <svg viewBox="0 0 60 30">
        <path d="M7 9Q30 30 53 9" stroke="#301c32" strokeWidth="10" strokeLinecap="round" fill="none"/>
      </svg>
    </span>)}
    <Music2 className={a.note}/><Music4 className={a.note}/>
    {children}
  </span>;
}

// Local coordinates correspond to the 512px square portraits in the crew sheet.
function Action({index}: {index:number}) {
  switch (index) {
    case 1:
      return <>
        <path className={a.route} d="M202 376 C278 370 256 324 327 321 Q351 322 382 291"
          pathLength="1" fill="none" stroke="#a84d23" strokeWidth="9" />
        <circle className={a.pin} cx="402" cy="277" r="14" stroke="#fff7cb" strokeWidth="6" fill="none"/>
      </>;
    case 2:
      return <g className={a.glint} stroke="white">
        <path d="M120 279l71-102" strokeWidth="16" />
        <path d="M140 285l71-102" strokeWidth="5" />
      </g>;
    case 3:
      return <g transform="translate(392 287) skewX(-13)">
        <g className={a.compile}>
          <rect x="-72" y="-46" width="144" height="98" rx="10" fill="#312846" />
          <path d="M-49-24h50M-34-1h70M-49 24H8" stroke="#9defd5" strokeWidth="10"
            className={a.code} pathLength="1"/>
          <path d="M22 24h12" stroke="#ffcd7b" strokeWidth="9"/>
        </g>
      </g>;
    case 4:
      return <g className={a.confirm}>
        <path d="m386 145 19 19 51-53" stroke="#faffda" strokeWidth="12" fill="none" pathLength="1"/>
        <path d="M447 35l6-23m19 34 20-22m-3 44 22-6" stroke="#5e8f15" strokeWidth="10"/>
      </g>;
    case 5:
      return <g className={a.guard}>
        <path d="M274 288h166" stroke="#b0ffed" strokeWidth="13" opacity=".6"/>
        <path d="M274 288h166" stroke="white" strokeWidth="5"/>
      </g>;
    case 6:
      return <g className={a.stop} stroke="#d33551" strokeWidth="10">
        <path d="M316 81l-33-12m47-14-31-33m55 12-6-25"/>
      </g>;
  }
}

export function CrewFigure({index}: {index:number}) {
  return <span className={a.actor} aria-hidden="true" data-role={index}>
    <span className={s.mate} style={{backgroundPosition:`${(index-1)%3*50}% ${index>3?100:0}%`}}/>
    <svg className={a.prop} viewBox="0 0 512 512" strokeLinecap="round" strokeLinejoin="round">
      <Action index={index}/>
    </svg>
  </span>;
}
