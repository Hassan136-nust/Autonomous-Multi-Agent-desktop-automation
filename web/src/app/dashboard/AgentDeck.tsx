"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Camera, CameraOff, Hand, MoveHorizontal, Orbit, ThumbsUp } from "lucide-react";
import { MediaPipeHandTracker } from "@/components/gestures/MediaPipeHandTracker";
import { LandingPortrait } from "@/components/landing/LandingPortrait";
import s from "./deck.module.css";

const stations = [
  ["Workflows", "Plan a task with the crew", "/workflows?draft=1", 0],
  ["GitHub", "Review a pull request", "/github?tab=review", 2],
  ["Code fixes", "Verify a proposed fix", "/github/verified-fix", 3],
  ["Routines", "Teach a desktop routine", "/routines", 6],
  ["Approvals", "Inspect pending decisions", "/approvals", 5],
  ["Meetings", "Prepare a meeting brief", "/meeting-prep", 1],
  ["Inbox", "Sort and draft email", "/email-triage", 4],
] as const;

export function AgentDeck() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [cameraKey, setCameraKey] = useState(0);
  const lastMove = useRef(0);
  const touch = useRef<number | null>(null);
  const [name, description, url] = stations[index];

  function select(next: number) {
    lastMove.current = performance.now();
    setIndex((next + stations.length) % stations.length);
  }

  function stop() {
    setCameraKey(k=>k+1);
    setPaused(false);
  }

  return <div className={s.layout}>
    <section className={s.deck} aria-label="Agent launcher"
      onKeyDown={event=>{
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        select(index + (event.key === "ArrowRight" ? 1 : -1));
      }}>
      <header><h2><Orbit size={21}/>Agent deck</h2><span>0{index+1} / 07</span></header>
      <div className={s.stage}
        onTouchStart={e=>{touch.current = e.touches[0].clientX}}
        onTouchEnd={e=>{
          if (touch.current === null) return;
          const delta = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(delta)>48) select(index + (delta<0 ? 1 : -1));
          touch.current = null;
        }}>
        <div className={s.ring}/>
        {stations.map(([label,,,role],i)=>{
          const position = (i-index+10)%7-3;
          return <button key={label} aria-label={label} aria-pressed={position===0}
            data-position={position} className={s.station} onClick={()=>select(i)}>
            <LandingPortrait index={role}/>
            <span>{label}</span>
          </button>;
        })}
      </div>
      <div className={s.selection}>
        <button aria-label="Previous agent" onClick={()=>select(index-1)}><ArrowLeft size={20}/></button>
        <div aria-live="polite"><h3>{name}</h3><p>{description}</p></div>
        <button aria-label="Next agent" onClick={()=>select(index+1)}><ArrowRight size={20}/></button>
      </div>
      <div className={s.footer}>
        <div className={s.dots}>{stations.map(([label],i)=>
          <button key={label} aria-label={"Select "+label} aria-current={index===i} onClick={()=>select(i)}/>
        )}</div>
        <Link href={url}>Open {name}<ArrowUpRight size={18}/></Link>
      </div>
    </section>
    <section className={s.camera}>
      <MediaPipeHandTracker key={cameraKey}
        onAirCursorUpdate={state=>{
          if (document.hidden || paused || !state.swipe || state.pinching || state.dragging) return;
          select(index + (state.swipe === "right" ? 1 : -1));
        }}
        onGestureConfirmed={pose=>{
          if (document.hidden || performance.now()-lastMove.current < 800) return;
          if (pose==="open_palm") setPaused(value=>!value);
          else if (!paused) {
            stop();
            router.push(url);
          }
        }}
        renderNavigation={({preview,ready,starting,start,gesture,progress,error})=><>
          <header><h2>Gesture control</h2>
            <span data-live={ready && !paused}>{starting?"Starting":ready ? paused?"Paused":"Live":"Off"}</span>
          </header>
          <div className={s.preview} data-live={ready}>
            {preview}
            {!ready && <div className={s.standby}>
              {!error && <div className={s.scan}><Hand size={46} strokeWidth={1.5}/></div>}
              <span role="status">{error || (starting?"Starting hand tracking…":"Camera off")}</span>
            </div>}
            {ready && <div className={s.feedback}>
              {paused ? "Paused · Hold palm to resume" : gesture==="THUMBS_UP" ? "Open "+name : gesture==="OPEN_PALM" ? "Pause" : gesture==="NONE" ? "Show your hand" : gesture.replaceAll("_"," ").toLowerCase()}
              <progress max="100" value={progress} aria-label="Gesture hold"/>
            </div>}
          </div>
          <div className={s.guide}>
            <p><MoveHorizontal/>Swipe left or right <b>Browse</b></p>
            <p><ThumbsUp/>Thumbs up · 1.5s <b>Open</b></p>
            <p><Hand/>Hold palm · 0.65s <b>{paused?"Resume":"Pause"}</b></p>
          </div>
          {ready || starting ? <div className={s.controls}>
            {ready && <button onClick={()=>setPaused(v=>!v)}>{paused?"Resume":"Pause"}</button>}
            <button onClick={stop}><CameraOff size={17}/>Stop camera</button>
          </div> : <button onClick={start}><Camera size={18}/>{error?"Retry camera":"Enable camera"}</button>}
          <small>Navigation only. Approvals stay in the review screen.</small>
        </>}
      />
    </section>
  </div>;
}
