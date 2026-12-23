"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Camera, CameraOff, Check, ChevronLeft, ChevronRight, CircleHelp, Download, FileText, History, Layers, RotateCcw, Upload, X } from "lucide-react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { LandingPortrait } from "@/components/landing/LandingPortrait";
import { MediaPipeHandTracker, type AirCursorState } from "@/components/gestures/MediaPipeHandTracker";
import { apiFetch, API_BASE_URL } from "@/lib/api";
import s from "./playground.module.css";
import { Delivery, ProjectFolder, Sky, type Journey } from "./StageEffects";
import { CrewCardAction } from "@/components/landing/CrewCardAction";

const team = [
  ["coding","Coder","Fix Python & JSON",3],
  ["organize","Organizer","Sort files",1],
  ["security","Security","Harden JSON",5],
] as const;
type Agent = typeof team[number][0] | "restore";
type Snapshot = {id:string; title:string; time:string};
type Workspace = {revision:string; files:Record<string,string>; history:Snapshot[]};
type Change = {path:string;dest:string;reason:string;action:string;test:string;diff:string[]};
type Preview = {agent:Agent; target?:string;title:string;changes:Change[]; revision:string};
type Point = {x:number;y:number};
const api = "/api/v1/playground";
const clamp = (n:number)=>Math.max(0,Math.min(1,n));
const slot = ({x,y}:Point)=>y<.61 ? Math.min(2,Math.floor(x*3)) : -1;

export default function Playground() {
  const [data,setData] = useState<Workspace>();
  const [plan,setPlan] = useState<Preview>();
  const [selected,setSelected] = useState<string[]>([]);
  const [outbound,setOutbound] = useState<Journey>();
  const [journey,setJourney] = useState<Journey>();
  const [busy,setBusy] = useState("");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [camera,setCamera] = useState(false);
  const [pointer,setPointer] = useState<Point>();
  const [drag,setDrag] = useState<Point>();
  const [file,setFile] = useState("");
  const [help,setHelp] = useState(false);
  const [confirm,setConfirm] = useState<"sample"|Record<string,string>>();
  const stage = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const held = useRef(false);
  const lastSwipe = useRef(-Infinity);
  const reviewedAt = useRef(Infinity);
  const mouseDrag = useRef(false);
  const timelineBar = useRef<HTMLDivElement>(null);
  const timeline = data?.history ?? [];
  const current = timeline.length-1;
  const at = plan?.target ? timeline.findIndex(item=>item.id===plan.target) : current;
  const active = drag ? slot(drag) : outbound?.index ?? team.findIndex(t=>t[0]===plan?.agent);
  const rewinding = plan?.agent==="restore" || journey?.type==="restored";

  useEffect(()=>{
    const bar=timelineBar.current;
    const chosen=bar?.children[at] as HTMLElement | undefined;
    if (bar && chosen) bar.scrollLeft=chosen.offsetLeft-(bar.clientWidth-chosen.offsetWidth)/2;
  },[at,data?.revision]);

  function clear() {
    setOutbound(undefined);setJourney(undefined);
    reviewedAt.current=Infinity;
    setPlan(undefined);setSelected([]);setNotice("");setError("");
  }

  async function request(label:string, work:()=>Promise<void>) {
    if(lock.current) return;
    lock.current=true;
    setBusy(label);setError("");setNotice("");
    try {await work()} catch (err) {
      let message="Could not reach Playground. Check the backend and retry.";
      if(err instanceof Error) {
        try {
          const detail=JSON.parse(err.message).detail;
          message=typeof detail==="string"?detail:"Check the file limits and try again.";
        } catch { /* network failure */ }
      }
      setOutbound(undefined);setJourney(undefined);
      setError(message);
      setPlan(undefined);
    } finally {lock.current=false;setBusy("")}
  }

  function reload() {
    return request("Opening workspace",async()=>{
      const result=await apiFetch<Workspace>(api,{cache:"no-store"});
      setData(result);clear();setFile("");
    });
  }
  useEffect(()=>{void reload()},[]);

  function preview(agent:Agent,target?:string) {
    if(!data || lock.current) return;
    clear();
    const index=team.findIndex(t=>t[0]===agent);
    if(index>=0) setOutbound({type:"send",index});
    const payload={agent,target,revision:data.revision};
    void request(agent==="restore"?"Comparing checkpoints":"Scanning project",async()=>{
      const result=await apiFetch<Pick<Preview,"title"|"changes">>(api+"/preview",{method:"POST",body:JSON.stringify(payload)});
      reviewedAt.current=performance.now();
      setPlan({...result,...payload});
      setJourney({type:agent==="restore"?"compare":"preview",index});
      setSelected(result.changes.map(c=>c.path));
    });
  }

  function save() {
    if(!plan || !selected.length || lock.current) return;
    const {agent,target,revision}=plan;
    void request("Saving checkpoint",async()=>{
      const result=await apiFetch<Workspace>(api+"/apply",{method:"POST",body:JSON.stringify({revision,agent,target,selected})});
      setData(result);clear();setFile("");
      setJourney({type:agent==="restore"?"restored":"saved",index:-1});
      setNotice(agent==="restore"?"Restored. Your later version is still on the timeline.":"Changes applied. Compare an earlier checkpoint below.");
    });
  }

  function load() {
    if(!confirm || !data) return;
    const files=confirm==="sample"?null:confirm;
    setConfirm(undefined);
    void request("Loading project",async()=>{
      const result=await apiFetch<Workspace>(api+"/load",{method:"POST",body:JSON.stringify({revision:data.revision,files})});
      setData(result);clear();setFile("");
    });
  }

  async function importFiles(files:File[]) {
    if(!files.length) return;
    if(files.length>12 || files.reduce((n,f)=>n+f.size,0)>49152 || new Set(files.map(f=>f.name.toLowerCase())).size!==files.length) {
      setError("Choose up to 12 uniquely named files, 48 KB total.");return;
    }
    try {
      const entries=await Promise.all(files.map(async f=>[f.name,await f.text()]));
      setConfirm(Object.fromEntries(entries));
    } catch {setError("Couldn't read those files.")}
  }

  function compare(i:number) {
    if(i===current) clear();
    else if(timeline[i]) preview("restore",timeline[i].id);
  }
  function drop(p:Point) {
    held.current=false;setDrag(undefined);
    const idx=slot(p);
    if(idx>=0) preview(team[idx][0]);
  }
  function onAir(state:AirCursorState) {
    if(!camera || document.hidden || help || confirm || lock.current || mouseDrag.current) return;
    const p={x:clamp(state.x),y:clamp(state.y)};
    setPointer(state.active?p:undefined);
    if(state.dragCanceled || !state.active) {
      held.current=false;setDrag(undefined);
    } else if(state.pinching) {
      if(p.y>.6 && Math.abs(p.x-.5)<.28) held.current=true;
      if(held.current) setDrag(p);
    } else if(held.current) {
      drop(p);return;
    } else if(state.clicked && slot(p)>=0) {
      preview(team[slot(p)][0]);return;
    }
    if(state.swipe && !held.current && !state.pinching && !state.dragging && !state.dragCanceled && (!plan || !plan.changes.length || plan.agent==="restore")) {
      lastSwipe.current=performance.now();
      compare(at+(state.swipe==="left"?-1:1));
    }
  }
  function pose(gesture:"thumbs_up"|"open_palm") {
    if(!camera || document.hidden || lock.current || confirm || help || performance.now()-lastSwipe.current<900) return;
    if(gesture==="open_palm") {held.current=false;setDrag(undefined);clear()}
    else if(!held.current && performance.now()-reviewedAt.current>=1500) save();
  }
  function toggleCamera() {
    setCamera(!camera);held.current=false;setDrag(undefined);setPointer(undefined);
  }
  function point(e:{clientX:number;clientY:number}) {
    const r=stage.current!.getBoundingClientRect();
    return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)};
  }

  return <main className={s.page}>
    <HoverSidebar/>
    <div className={s.shell} data-effect={journey?.type}>
      <Delivery journey={outbound}/>
      <Delivery journey={journey}/>
      <header className={s.header}>
        <h1>Orbii <em>Playground</em></h1>
        <div className={s.buttons}>
          <button onClick={()=>setHelp(!help)}><CircleHelp/>How to play</button>
          <button className={s.primary} onClick={toggleCamera}>{camera?<CameraOff/>:<Camera/>}{camera?"Stop camera":"Gesture mode"}</button>
        </div>
      </header>
      {help && <aside className={s.guide}>
        <button aria-label="Close guide" onClick={()=>setHelp(false)}><X/></button>
        <b>1. Hand off</b> Drag the folder to Coder or click a character. For camera control, point at the folder, pinch, move to an agent and return to pointing.
        <br/><b>2. Check Shadow Mode</b> Inspect the diff and select files. Hold thumbs up for 1.5 seconds to apply, or hold an open palm to cancel.
        <br/><b>3. Rewind</b> Swipe left or select a checkpoint. Inspect the comparison and confirm to restore. Swipe right to move forward before confirming.
        <br/>Only Playground copies change. Opening this guide pauses gesture commands.
      </aside>}
      {error && <p className={s.error} role="alert">{error} <button onClick={reload}>Refresh</button></p>}
      {confirm && <div className={s.guide}>
        <b>{confirm==="sample"?"Load the Campus shop sample?":"Upload "+Object.keys(confirm).length+" files as private copies?"}</b>
        <p>This replaces the current view. Only the last 12 checkpoints are kept on the server. Don’t upload secrets or private data.</p>
        <div className={s.buttons}><button onClick={()=>setConfirm(undefined)}>Cancel</button><button className={s.primary} onClick={load}>Load project</button></div>
      </div>}
      <div className={s.grid}>
        <section className={s.spatial} data-rewind={rewinding} data-drag={!!drag}>
          <Sky/>
          <header><h2>Spatial workspace</h2><span>{data?Object.keys(data.files).length:0} files · Sandbox</span></header>
          <div className={s.stage} ref={stage}>
            <svg className={s.routes} viewBox="0 0 100 100" preserveAspectRatio="none">
              {team.map(([id],i)=><path key={id} data-active={active===i} d={`M50 80 Q50 61 ${(i+.5)*100/3} 44`} vectorEffect="non-scaling-stroke"/>)}
            </svg>
            {team.map(([id,title,desc,role],i)=><button key={id} className={s.agent} data-station={id} style={{left:(i+.5)*100/3+"%"}} data-active={active===i} disabled={!!busy || !data} onClick={()=>preview(id)}>
              <div className={s.figure}>
                <i className={s.platform} aria-hidden="true"/>
                <div className={s.character}><LandingPortrait index={role}/></div>
                {active===i && !drag && <div className={s.action} aria-hidden="true"><CrewCardAction role={role}/></div>}
              </div>
              <b>{title}</b><small>{drag && active===i?"Drop here":desc}</small>
            </button>)}
            <div className={s.portal} aria-hidden="true"><i/><i/><i/></div>
            {rewinding && <div className={s.clock} aria-hidden="true"><i/><i/></div>}
            <button data-project="" className={s.folder} aria-label="Drag project to an agent or open file list" disabled={!data || !!busy}
              style={drag?{left:drag.x*100+"%",top:drag.y*100+"%"}:undefined}
              onPointerDown={e=>{mouseDrag.current=true;e.currentTarget.setPointerCapture(e.pointerId);setDrag(point(e))}}
              onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setDrag(point(e))}}
              onPointerCancel={()=>{mouseDrag.current=false;setDrag(undefined)}}
              onPointerUp={e=>{mouseDrag.current=false;drop(point(e))}}
              onClick={e=>{if(e.detail===0 || slot(point(e))<0) document.getElementById("playground-files")?.scrollIntoView({block:"center"})}}>
              <ProjectFolder/>
            </button>
            {notice && <div className={s.burst} aria-hidden="true">
              {Array.from({length:16},(_,i)=><i key={i} style={{rotate:i*22.5+"deg"}}/>)}
            </div>}
            {pointer && <i className={s.cursor} style={{left:pointer.x*100+"%",top:pointer.y*100+"%"}}/>}
          </div>
          <p className={s.hint}>{busy || (drag?"Release over an agent":plan?.agent==="restore"?"Comparing with "+timeline[at]?.title:plan?plan.title+" · "+plan.changes.length+" proposed changes":notice?"Checkpoint saved in Time Machine":"Drag the folder to an agent or select one to preview")}</p>
          {camera && <div className={s.camera}>
            <MediaPipeHandTracker onAirCursorUpdate={onAir} onGestureConfirmed={pose}
              renderNavigation={({preview:video,start,ready,starting,error:issue,gesture,progress})=><>
                <div className={s.video}>{video}</div>
                <div>{ready?<><b>{gesture.replaceAll("_"," ")}</b><progress max={100} value={progress}/></>:<button onClick={start} disabled={starting}>{starting?"Starting…":"Enable camera"}</button>}
                  <button type="button" onClick={toggleCamera}>Close camera</button>
                  <small>{issue || (help || confirm?"Paused": "Pinch to drag · Thumb to confirm · Palm to cancel · Swipe to rewind")}</small>
                </div>
              </>}/>
          </div>}
        </section>
        <section className={s.panel}>
          <header><h2 data-shadow=""><Layers/>Shadow Mode</h2><span>{plan?"Preview":"Read only"}</span></header>
          {busy ? <div className={s.empty} role="status"><div><LandingPortrait index={2}/></div><strong>{busy}…</strong></div> :
            plan ? <>
              <div className={s.summary}><strong>{plan.title} · {plan.changes.length} {plan.changes.length===1?"change":"changes"}</strong><button onClick={clear}><X/>Discard</button></div>
              {!plan.changes.length ? <p>No supported changes found. Try another agent. Security needs valid JSON.</p> : <>
                <div className={s.changes} data-lenis-prevent>
                  {plan.changes.map(c=><article key={c.path}>
                    <label><input type="checkbox" disabled={plan.agent==="restore"} checked={selected.includes(c.path)} onChange={e=>{reviewedAt.current=performance.now();setSelected(e.target.checked?[...selected,c.path]:selected.filter(k=>k!==c.path))}}/>
                      {c.action} {c.path}{c.dest!==c.path?" → "+c.dest:""}</label>
                    <p>{c.reason}</p>
                    {!!c.diff.length && <pre>{c.diff.slice(2).map((line,i)=><span key={i} data-sign={line[0]}>{line+"\n"}</span>)}</pre>}
                    <small><Check/>{c.test}</small>
                  </article>)}
                </div>
                <button disabled={!selected.length} className={s.apply} onClick={save}>{plan.agent==="restore"?"Restore checkpoint":"Apply selected ("+selected.length+")"}<ArrowRight/></button>
              </>}
            </> : <div className={s.empty} role="status">
              <div><LandingPortrait index={notice?4:2}/></div>
              <strong>{notice?"Checkpoint saved":"Preview before you apply"}</strong>
              <p>{notice || (timeline[0]?.title==="Campus shop" && current===0 ? "Try Coder first. See why two shoppers share one cart and how to fix it." : "Choose an agent to compare proposed changes with your current files.")}</p>
              {data && <button onClick={()=>preview("coding")}>Scan with Coder <ArrowRight/></button>}
            </div>}
        </section>
      </div>
      <section className={s.panel}>
        <header><h2><History/>Time Machine</h2>
          <div className={s.buttons}><button disabled={at<=0||!!busy} onClick={()=>compare(at-1)} aria-label="Previous checkpoint"><ChevronLeft/></button>
          <button disabled={at>=current||!!busy} onClick={()=>compare(at+1)} aria-label="Next checkpoint"><ChevronRight/></button></div>
        </header>
        <div className={s.timeline} ref={timelineBar} data-lenis-prevent>{timeline.map((item,i)=>
          <button data-checkpoint="" key={item.id} disabled={!!busy} aria-pressed={at===i} onClick={()=>compare(i)}>
            <span>{i===current?"Now":new Date(item.time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",second:"2-digit"})}</span>
            <b>{item.title}</b>
          </button>)}</div>
        <small>Select a checkpoint to compare it. Restoring creates a new checkpoint. Last 12 saved versions retained.</small>
      </section>
      <section className={s.panel}>
        <header id="playground-files"><h2>Project files</h2><div className={s.buttons}>
          <button disabled={!!busy} onClick={()=>setConfirm("sample")}><RotateCcw/>Load sample</button>
          <label><Upload/>Import copies<input type="file" className="sr-only" multiple accept=".json,.py,.md,.txt" onChange={e=>{void importFiles(Array.from(e.target.files??[]));e.target.value=""}}/></label>
          <a href={API_BASE_URL+api+"/export"}><Download/>Export ZIP</a>
        </div></header>
        <small>Up to 12 files · 48 KB total · Python, JSON, Markdown or text. Original files stay on your device.</small>
        <div className={s.buttons}>{Object.keys(data?.files??{}).map(path=><button key={path} aria-pressed={file===path} onClick={()=>setFile(file===path?"":path)}><FileText/>{path}</button>)}</div>
        {file && <pre data-lenis-prevent>{data?.files[file]}</pre>}
      </section>
    </div>
  </main>;
}
