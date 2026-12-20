import { useEffect, useRef } from "react";
import { FileCode2, History } from "lucide-react";
import s from "./playground.module.css";

export type Journey = { type:"send"|"preview"|"compare"|"saved"|"restored"; index:number };

export function Sky() {
  return <div className={s.sky} aria-hidden="true">
    <div className={s.aurora}/>
    {Array.from({length:32},(_,i)=>
      <i key={i} style={{left:(i*47%101)+"%",top:(i*i*19%83)+"%",animationDelay:-i*.47+"s"}}/>)}
    <div className={s.floor}/>
  </div>;
}

export function ProjectFolder() {
  return <span className={s.fileBox}>
    <i/><i/><i/>
    <b>Project</b>
  </span>;
}

// Anchor the flight to the actual controls so it works in both grid layouts.
export function Delivery({journey}:{journey?:Journey}) {
  const packet=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=packet.current;
    const root=node?.parentElement;
    if(!node || !root || !journey || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const {type,index}=journey;
    const folder=root.querySelector('[data-project]');
    const agent=root.querySelectorAll('[data-station]')[index];
    const shadow=root.querySelector('[data-shadow]');
    const mark=root.querySelector('[data-checkpoint][aria-pressed="true"]');
    const [from,to]=type==="send"?[folder,agent]:type==="preview"?[agent,shadow]:
      type==="compare"?[mark,shadow]:type==="restored"?[mark,folder]:[shadow,mark];
    if(!from || !to) return;
    const origin=root.getBoundingClientRect();
    const center=(el:Element)=>{
      const r=el.getBoundingClientRect();
      return {x:r.left+r.width/2-origin.left,y:r.top+r.height/2-origin.top};
    };
    const a=center(from), b=center(to);
    const arc=Math.min(110,Math.abs(a.x-b.x)*.18+32);
    const delay=type==="preview"?600:0;
    const duration=type==="send"?510:780;
    const animations:Animation[]=[];
    for(const [i,child] of Array.from(node.children).entries()){
      const frames=Array.from({length:25},(_,n)=>{
        const t=n/24;
        const x=a.x+(b.x-a.x)*t;
        const y=a.y+(b.y-a.y)*t-4*arc*t*(1-t);
        return {transform:`translate(${x}px,${y}px) translate(-50%,-50%) rotate(${(t-.5)*48}deg) scale(${.5+Math.sin(t*Math.PI)*.6})`,
          opacity: Math.min(1, t*7, (1-t)*6)};
      });
      animations.push(child.animate(frames,{duration,delay:delay+i*42,easing:"ease-in-out"}));
    }
    animations.push(to.animate([{scale:"1"},{scale:"1.09"},{scale:"1"}],
      {duration:380,delay:delay+duration-110,easing:"ease-out"}));
    return ()=>animations.forEach(a=>a.cancel());
  },[journey]);

  return <div className={s.delivery} ref={packet} aria-hidden="true">
    <b>{journey?.type==="compare" || journey?.type==="restored"?<History/>:<FileCode2/>}</b>
    <i/><i/><i/><i/>
  </div>;
}
