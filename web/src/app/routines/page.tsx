"use client";
import { useEffect,useRef,useState } from "react";
import { Activity, FolderOpen, FolderSync } from "lucide-react";
import { TaskWorkspace } from "@/components/layout/TaskWorkspace";
import { apiFetch } from "@/lib/api";
import { applyStep,FileStamp,Folder,pickFolder,Planned,snapshot,Step } from "./folder";
import "./routine.css";

type Recipe={id:string;name:string;steps:Step[]};
type Recording={steps:Step[];skipped:string[]};
const actions={copy:"Copy",move:"Move",rename:"Rename"};
const compare=(before:FileStamp[],after:FileStamp[],signal?:AbortSignal)=>
  apiFetch<Recording>("/api/v1/routines/record",{method:"POST",body:JSON.stringify({before,after}),signal});
export default function Routines(){
  const [folder,setFolder]=useState<Folder>(),[before,setBefore]=useState<FileStamp[]>();
  const [recipes,setRecipes]=useState<Recipe[]>([]),[selected,setSelected]=useState("");
  const [steps,setSteps]=useState<Step[]>([]),[skipped,setSkipped]=useState<string[]>([]),[name,setName]=useState("");
  const [plan,setPlan]=useState<Planned[]>(),[busy,setBusy]=useState(false),[msg,setMsg]=useState("");
  const [done,setDone]=useState<string[]>([]);
  const [correction,setCorrection]=useState<{source:string;target:string}>();
  const [live,setLive]=useState<Recording>();
  const [activity,setActivity]=useState<string[]>([]);
  const [scanned,setScanned]=useState("");
  const lock=useRef(false);
  const log=(label:string)=>setActivity(entries=>[...entries.slice(-11),label]);
  useEffect(()=>{
    if(!folder||!before||busy)return;
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function watch(root:Folder,baseline:FileStamp[]){
      try{
        const files=await snapshot(root);
        if(controller.signal.aborted)return;
        const changes=await compare(baseline,files,controller.signal);
        if(!controller.signal.aborted){
          setLive(changes);
          setScanned(`Watching ${files.length} files · checked at ${new Date().toLocaleTimeString()}`);
        }
      }catch{
        if(!controller.signal.aborted)setScanned("Folder scan interrupted. Waiting to retry.");
      }finally{
        if(!controller.signal.aborted)timer=setTimeout(()=>void watch(root,baseline),3000);
      }
    }
    timer=setTimeout(()=>void watch(folder,before),1200);
    return ()=>{controller.abort();clearTimeout(timer);};
  },[folder,before,busy]);
  const [embedded,setEmbedded]=useState(false);
  useEffect(()=>setEmbedded(window.self!==window.top),[]);
  async function refresh(){setRecipes(await apiFetch<Recipe[]>("/api/v1/routines"));}
  function explain(e:unknown){if(e instanceof Error){try{return String(JSON.parse(e.message).detail);}catch{return e.message;}}return "Action failed.";}
  useEffect(()=>{refresh().catch(e=>setMsg(explain(e)));},[]);
  async function act(fn:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;setBusy(true);setMsg("");
    try{await fn();}catch(e){if(!(e instanceof DOMException && e.name==="AbortError")){setMsg(explain(e));log("Stopped · "+explain(e));}}finally{lock.current=false;setBusy(false);}
  }
  async function record(){
    if(!folder)return;
    const progress=(path:string,count:number)=>setScanned(`Scanned ${count} · ${path}`);
    if(!before){
      setPlan(undefined);setSteps([]);setSkipped([]);setLive(undefined);
      setActivity(["Opening "+folder.name+" and recording its starting state"]);
      const files=await snapshot(folder,progress);
      setBefore(files);
      log(`Baseline saved · ${files.length} files`);
      setScanned("Watching for changes");
      return;
    }
    log("Comparing the final folder state with the baseline");
    const r=await compare(before,await snapshot(folder,progress));
    setSteps(r.steps);setSkipped(r.skipped);setBefore(undefined);
    setLive(undefined);setScanned("");
    log(`Recording finished · ${r.steps.length} repeatable changes · ${r.skipped.length} unmatched paths`);
    if(!r.steps.length)setMsg("No repeatable renames, copies or moves were detected. Add a step manually if you know the paths.");
  }
  async function save(){
    const r=await apiFetch<{id:string}>("/api/v1/routines",{method:"POST",body:JSON.stringify({name:name.trim(),steps})});
    await refresh();setSelected(r.id);setPlan(undefined);setSteps([]);setName("");setMsg("Routine saved. Choose the folder for its next run.");
    log("Saved routine · "+name.trim());
  }
  async function preview(){
    if(!folder)return;setPlan(undefined);setDone([]);
    log("Checking sources and destination conflicts in "+folder.name);
    const res=await apiFetch<{steps:Planned[]}>("/api/v1/routines/"+selected+"/preview",{method:"POST",body:JSON.stringify({files:await snapshot(folder)})});
    setPlan(res.steps);
    log(res.steps.some(step=>step.reason) ? "Preview blocked · check the flagged steps" : "Preview ready · waiting for your approval");
  }
  async function applyBatch(root:Folder,batch:Planned[]){
    setPlan(undefined);setDone([]);
    for(const step of batch){
      log(`${actions[step.action]} · ${step.source} → ${step.target}`);
      await applyStep(root,step);
      setDone(list=>[...list,step.target]);
      log("Verified contents · "+step.target);
    }
    setMsg("Routine finished. Destination files passed content verification.");
  }
  async function run(){
    if(!plan?.length||!folder||plan.some(step=>step.reason))return;
    log("Replay approved");
    await applyBatch(folder,plan);
  }
  async function learnedPlan(){
    if(!folder||!selected)return;
    setPlan(undefined);setDone([]);setCorrection(undefined);
    log("Routine Agent · scanning "+folder.name+" and checking saved examples");
    const files=await snapshot(folder);
    const result=await apiFetch<{steps:Planned[];ready:boolean;examples:number;unmatched:number}>("/api/v1/routines/"+selected+"/learned-plan",{
      method:"POST",body:JSON.stringify({files})
    });
    log(`Routine Agent · ${result.examples} saved examples · ${result.steps.length} proposed changes · ${result.unmatched} unmatched files`);
    if(result.steps.length)setPlan(result.steps);
    else setMsg("No clear match. Record or add a matching example and save it as a routine.");
  }
  async function remember(step:Planned,target:string){
    await apiFetch("/api/v1/routines/"+selected+"/feedback",{
      method:"POST",body:JSON.stringify({action:step.action,source:step.source,target:target.trim()})
    });
    log("Memory updated · "+step.source+" → "+target.trim());
    await learnedPlan();
  }
  return <TaskWorkspace title="Desktop routines" section="LOCAL AUTOMATION" intro="Teach HUNTR how you organize files. It uses saved examples and corrections to plan the next folder." icon={<FolderSync size={44}/>}>
    <section className="gh-account"><FolderOpen aria-hidden="true"/><div><strong>{folder?.name || "Local folder"}</strong><p>File contents stay in your browser. HUNTR compares relative paths and content fingerprints.</p></div>
      {embedded?<a className="gh-secondary" href="/routines" target="_blank" rel="noreferrer">Open folder picker in browser ↗</a>:
      <button className="gh-secondary" disabled={busy||!!before} onClick={()=>act(async()=>{const f=await pickFolder();setFolder(f);setPlan(undefined);setDone([]);})}>{folder?"Change folder":"Choose folder"}</button>}</section>
    <section className="routine-activity" aria-label="Routine activity"><div className="routine-status"><Activity size={18}/><h2>Routine activity</h2><span data-active={!!before||busy}>{before?"Recording":busy?"Working":"Idle"}</span></div>
      <ol aria-live="polite">{activity.map((entry,i)=><li key={i}>{entry}</li>)}</ol>
      {!activity.length&&<p>Choose a folder to begin.</p>}
      {scanned&&<p className="routine-scan">{scanned}</p>}
      {before&&live&&<div className="routine-live" aria-live="polite">{live.steps.length?live.steps.map(step=><p key={step.target}><strong>{actions[step.action]}</strong> {step.source} → {step.target}</p>):<p>No repeatable changes detected yet.</p>}
        {!!live.skipped.length&&<p>{live.skipped.length} unmatched paths</p>}</div>}
    </section>
    <div className="fix-grid task-columns"><section className="gh-setup"><h2>Record a routine</h2>
      <p>{before?"Rename, move or copy files in File Explorer. Inferred changes appear above as the folder is checked.":"Start recording, then organize files in the selected folder using File Explorer."}</p>
      <button className="gh-action" disabled={!folder||busy} onClick={()=>act(record)}>{before?"Finish recording":"Start recording"}</button>
      {before&&<button className="gh-secondary" disabled={busy} onClick={()=>{setBefore(undefined);setLive(undefined);setScanned("");log("Recording canceled");}}>Cancel</button>}
      {!before&&<button className="gh-secondary" disabled={busy||steps.length>=100} onClick={()=>setSteps([...steps,{action:"rename",source:"",target:""}])}>Add step</button>}
      {!!skipped.length&&<details><summary>{skipped.length} unmatched paths</summary><p>Content edits, deletions, case-only renames and ambiguous matches stay outside automatic replay.</p>{skipped.map(s=><p key={s}>{s}</p>)}</details>}
      {!!steps.length&&<fieldset disabled={busy}><label>Routine name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
        {steps.map((s,i)=><section className="task-step" key={i}><label>Operation<select value={s.action} onChange={e=>setSteps(steps.map((v,j)=>i===j?{...v,action:e.target.value as Step["action"]}:v))}>{Object.entries(actions).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
          {(["source","target"] as const).map(k=><label key={k}>{k==="source"?"Source":"Destination"}<input value={s[k]} onChange={e=>setSteps(steps.map((v,j)=>i===j?{...v,[k]:e.target.value}:v))}/></label>)}
          <button onClick={()=>setSteps(steps.filter((_,j)=>j!==i))}>Remove step</button></section>)}
        <button className="gh-action" disabled={!name.trim()||steps.some(s=>!s.source.trim()||!s.target.trim())} onClick={()=>act(save)}>Save routine</button></fieldset>}
    </section><section className="gh-setup"><h2>Routine Agent</h2><p>Select the routine you taught HUNTR. The agent looks for similar filenames and repeated patterns in the current folder.</p><label>Saved routine<select disabled={busy||!!before} value={selected} onChange={e=>{setSelected(e.target.value);setPlan(undefined);setCorrection(undefined);setDone([]);}}><option value="">Select a routine</option>{recipes.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <div className="fix-actions"><button className="gh-action" disabled={!selected||!folder||busy||!!before} onClick={()=>act(learnedPlan)}>Plan from memory</button>
        <button className="gh-secondary" disabled={!selected||!folder||busy||!!before} onClick={()=>act(preview)}>Preview exact replay</button></div>
      {plan?.map((s,i)=><div className="task-step" key={i}><strong>{actions[s.action]}</strong><p>{s.source} → {s.target}</p><p className={s.reason?"gh-error":undefined}>{s.reason||"Ready to apply"}</p>
        {s.evidence&&<><p>{s.evidence}</p>{correction?.source===s.source?<label>Correct destination<input value={correction.target} onChange={e=>setCorrection({source:s.source,target:e.target.value})}/></label>:
          <button className="gh-secondary" disabled={busy} onClick={()=>setCorrection({source:s.source,target:s.target})}>Correct & teach</button>}
          {correction?.source===s.source&&<button className="gh-secondary" disabled={busy||!correction.target.trim()} onClick={()=>act(()=>remember(s,correction.target))}>Save correction</button>}</>}</div>)}
      {plan&&<button className="gh-action" disabled={busy||plan.some(s=>!!s.reason)} onClick={()=>act(run)}>Approve & apply {plan.length} steps</button>}
      {!!done.length&&<section><h3>Completed</h3>{done.map(s=><p key={s}>{s}</p>)}</section>}
    </section></div>{msg&&<p className="gh-help" role="status">{msg}</p>}</TaskWorkspace>;
}
