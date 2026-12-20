"use client";
import { WorkspaceAgent } from "@/components/layout/WorkspaceAgent";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { GitPullRequest } from "lucide-react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import { CameraReview, openCameraGate, requestCameraReview } from "@/components/gestures/cameraGate";
import "../workspace.css";
import "./workbench.css";

type Context = {repo:string; number:number; path:string; finding:string; review:string; head:string};
type Case = {input:number; expected:boolean};
type Report = {diff:string; verified:boolean; cases:(Case & {before:boolean; after:boolean})[]; proposal?:string; summary?:string};

function errorText(e:unknown) {
  if (!(e instanceof Error)) return "Request failed.";
  try { const detail=JSON.parse(e.message).detail; return typeof detail==="string"?detail:"Check the function and test inputs."; }
  catch { return e.message; }
}

export default function FixWorkbench() {
  const [context,setContext]=useState<Context>();
  const [finding,setFinding]=useState("");
  const [fn,setFn]=useState("");
  const [inputs,setInputs]=useState([{input:"",expected:true}]);
  const [result,setResult]=useState<Report>();
  const [busy,setBusy]=useState(false);
  const [approved,setApproved]=useState(false);
  const [link,setLink]=useState("");
  const [error,setError]=useState("");
  const lock=useRef(false);
  useEffect(()=>{
    try {
      const saved=JSON.parse(sessionStorage.getItem("orrery:fix-context") || "null") as Context|null;
      if(saved){setContext(saved);setFinding(saved.finding);}
    } catch {setError("Reopen this finding from its pull request.");}
  },[]);
  async function run(){
    if(lock.current)return;
    const cases=inputs.map(c=>({input:Number(c.input),expected:c.expected}));
    if(!fn.trim() || !finding.trim() || inputs.some((c,i)=>!c.input.trim() || !Number.isSafeInteger(cases[i].input))){
      setError("Enter a function, a finding and an integer for each case.");return;
    }
    lock.current=true;setBusy(true);setError("");setResult(undefined);setApproved(false);setLink("");
    try {
      const report=
        await apiFetch<Report>("/api/v1/verified-fixes/prepare",{method:"POST",body:JSON.stringify({
          review:context?.review,path:context?.path,function:fn.trim(),finding,cases})});
      setResult(report);
    } catch(e){setError(errorText(e));}finally{lock.current=false;setBusy(false);}
  }
  async function approve(method:"manual"|"camera_gesture"){
    if(lock.current || approved || !result?.verified || !result.proposal)return;
    lock.current=true;setBusy(true);setError("");
    try{
      const pr=await apiFetch<{url:string}>("/api/v1/github/publish",{method:"POST",
        body:JSON.stringify({proposal:result.proposal,approval_method:method})});
      setLink(pr.url);
      setApproved(true);
    }catch(e){setError(errorText(e));}finally{lock.current=false;setBusy(false);}
  }
  useEffect(()=>{
    if(!result?.verified || !result.proposal || approved || busy)return;
    const life=new AbortController();
    const review:CameraReview={label:context?.path || "Verified fix",signal:life.signal,
      instructions:"Thumbs up opens a follow-up draft PR. An open palm keeps the preview.",
      decide(gesture){if(gesture==="thumbs_up"&&!life.signal.aborted){life.abort();void approve("camera_gesture");}}};
    window.addEventListener(requestCameraReview,((e:CustomEvent<(r:CameraReview)=>void>)=>e.detail(review)) as EventListener,{signal:life.signal});
    return ()=>life.abort();
  },[result,approved,busy,context]);
  const showControls=!!context;
  return <main className="gh-work"><HoverSidebar/><div className="gh-shell fix-shell">
    <header className="gh-hero"><WorkspaceAgent role="fixes" activity={busy ? result ? "Opening follow-up PR" : "Verifying fix" : ""}/>
      <div className="gh-intro"><small>Orbii / CODE REVIEW</small>
      <h1>Verify a finding</h1>
      <p>Turn a review finding into a proposed edit and compare its behavior on your test cases.</p></div></header>
    <nav className="fix-nav"><Link href="/github">← GitHub workspace</Link></nav>
    {!showControls && <section className="gh-help"><h2>Select a finding</h2><p>Open a Python file in a pull request review, analyze its diff, then choose Verify a finding.</p></section>}
    {showControls && <div className="fix-grid"><section className="gh-setup"><h2>Review finding</h2>
      <p className="fix-path">{context?.repo+" #"+context?.number+" · "+context?.path}</p>
        <fieldset disabled={busy||approved} onChange={()=>setResult(undefined)}>
        <label>Finding to fix<textarea value={finding} maxLength={4000} onChange={e=>setFinding(e.target.value)}/></label>
        <p>Choose a top-level Python function that compares one integer and returns true or false.</p>
        <label>Function name<input value={fn} placeholder="free_delivery" onChange={e=>setFn(e.target.value)}/></label>
        {inputs.map((c,i)=><div className="fix-case" key={i}><label>Input<input type="number" value={c.input} onChange={e=>setInputs(inputs.map((r,j)=>i===j?{...r,input:e.target.value}:r))}/></label>
          <label>Expected<select value={String(c.expected)} onChange={e=>setInputs(inputs.map((r,j)=>i===j?{...r,expected:e.target.value==="true"}:r))}><option>true</option><option>false</option></select></label>
          {inputs.length>1 && <button onClick={()=>{setInputs(inputs.filter((_,j)=>i!==j));setResult(undefined);}}>Remove</button>}</div>)}
        <button className="gh-secondary" disabled={inputs.length>=20} onClick={()=>{setInputs([...inputs,{input:"",expected:true}]);setResult(undefined);}}>Add case</button>
      </fieldset>
      <button className="gh-action" onClick={run} disabled={busy||approved}>{busy?"Working…":"Propose fix & run cases"}</button></section>
      <section className="gh-setup" aria-live="polite"><h2>Regression results</h2>{!result?<p>{busy?"Preparing the report…":"Run the check to compare the original and proposed behavior."}</p>:<>
        <p>{result.summary}</p>
        <div className="gh-editor"><div className="gh-tab">Proposed change</div><div className="gh-code">{result.diff.split("\n").map((l,i)=><pre key={i} className={l.startsWith("+")?"plus":l.startsWith("-")?"minus":""}>{l}</pre>)}</div></div>
        <table><caption>Isolated comparison checks</caption><thead><tr>{["Input","Expected","Before","After"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{result.cases.map((c,i)=><tr key={i}><th>{c.input}</th><td>{String(c.expected)}</td><td data-pass={c.before===c.expected}>{String(c.before)}</td><td data-pass={c.after===c.expected}>{String(c.after)}</td></tr>)}</tbody></table>
        <p>{result.verified?"All proposed results match, and the cases reproduce an original failure.":"These cases did not verify a regression fix."}</p>
        {result.verified && result.proposal && !approved && <div className="fix-actions"><button className="gh-action" disabled={busy} onClick={()=>approve("manual")}>Approve & open follow-up PR</button>
          <button className="gh-secondary" disabled={busy} onClick={()=>window.dispatchEvent(new Event(openCameraGate))}>Review with camera</button></div>}
        {result.verified && !result.proposal && <p>Publication is available for pull requests with a branch in the connected repository.</p>}
        {approved && <strong><a href={link} target="_blank" rel="noreferrer"><GitPullRequest size={16}/> Open follow-up draft PR</a></strong>}</>}</section></div>}
    {error&&<p className="gh-error" role="alert">{error}</p>}</div></main>;
}
