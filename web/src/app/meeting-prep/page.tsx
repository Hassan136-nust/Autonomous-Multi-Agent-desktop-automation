"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import { WorkspaceAgent } from "@/components/layout/WorkspaceAgent";
import { TaskWorkspace } from "@/components/layout/TaskWorkspace";
import { API_BASE_URL,apiFetch } from "@/lib/api";

type Message={id:string;subject:string;sender:string;body:string};
type Point={text:string;source:string;sender:string};
type Brief={decisions:Point[];updates:Point[];agenda:Point[];questions:Point[];commitments:Point[]};
const groups=[["decisions","Scheduling replies and decisions (latest first)"],["updates","Thread updates (latest first)"],["agenda","Agenda"],["questions","Open questions"],["commitments","Follow-ups"]] as const;
export default function MeetingPrep(){
  const [messages,setMessages]=useState<Message[]>([]),[chosen,setChosen]=useState<string[]>([]);
  const [brief,setBrief]=useState<Brief>(),[title,setTitle]=useState(""),[description,setDescription]=useState("");
  const [starts,setStarts]=useState(""),[minutes,setMinutes]=useState(30),[activity,setActivity]=useState(""),[error,setError]=useState("");
  const busy = Boolean(activity);
  useEffect(()=>{
    const controller=new AbortController();
    async function restore(){
      const raw=sessionStorage.getItem("orrery:meeting-input");
      if(!raw)return;
      const ref=JSON.parse(raw);
      if(!ref.run || !ref.message)return;
      const thread=await apiFetch<Message[]>("/api/v1/email-triage/runs/"+encodeURIComponent(ref.run)+"/thread?message_id="+encodeURIComponent(ref.message),{signal:controller.signal});
      if(controller.signal.aborted || !thread.length)return;
      const ids:string[]=ref.chosen??thread.map(m=>m.id);
      setMessages(thread);setChosen(ids);setTitle(ref.title??thread[0].subject);setDescription(ref.description??"");setStarts(ref.starts??"");setMinutes(ref.minutes??30);setBrief(ref.brief);
    }
    void restore().catch(()=>{if(!controller.signal.aborted)setError("Open the message again from your inbox.")});
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!messages.length)return;
    const raw=sessionStorage.getItem("orrery:meeting-input");
    if(raw){const ref=JSON.parse(raw);sessionStorage.setItem("orrery:meeting-input",JSON.stringify({...ref,title,chosen,description,starts,minutes,brief}));}
  },[messages,title,chosen,description,starts,minutes,brief]);
  async function prepare(){
    setActivity("Preparing brief");setError("");
    try{
      const b=await apiFetch<Brief>("/api/v1/meeting-prep/brief",{method:"POST",body:JSON.stringify({messages:messages.filter(m=>chosen.includes(m.id))})});
      setBrief(b);setDescription(groups.filter(([k])=>b[k].length).map(([k,label])=>label+"\n"+b[k].map(p=>"• "+p.text+" — "+p.sender).join("\n")).join("\n\n"));
    }catch(e){setError(e instanceof Error?e.message:"Preparation failed.");}finally{setActivity("");}
  }
  async function download(){
    setActivity("Creating calendar draft");setError("");
    try{
      const r=await fetch(API_BASE_URL+"/api/v1/meeting-prep/calendar",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({title,description,starts:new Date(starts).toISOString(),minutes})});
      if(!r.ok)throw new Error(await r.text());
      const url=URL.createObjectURL(await r.blob());const a=document.createElement("a");a.href=url;a.download="meeting-draft.ics";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){setError(e instanceof Error?e.message:"Download failed.");}finally{setActivity("");}
  }
  return <TaskWorkspace title="Meeting preparation" section="EXECUTIVE WORKSPACE" intro="Build a meeting brief from selected emails, check each source and draft a calendar event." companion={<WorkspaceAgent role="meeting" activity={activity}/> }>
    <div className="fix-grid"><section className="gh-setup"><h2>Source messages</h2><Link href="/email-triage">Open Email Triage ↗</Link>
      {!messages.length && <p>Choose Prepare meeting on a message in your categorized inbox.</p>}
      <fieldset disabled={busy}>{messages.map((m,i)=><article id={"source-"+encodeURIComponent(m.id)} key={m.id} className="task-source">
        <label><input type="checkbox" checked={chosen.includes(m.id)} onChange={e=>{setChosen(e.target.checked?[...chosen,m.id]:chosen.filter(id=>id!==m.id));setBrief(undefined);}}/>{m.subject}</label>
        <small>{m.sender}</small><details open={i===0}><summary>Read email</summary><p>{m.body}</p></details></article>)}</fieldset>
      <button className="gh-action" disabled={!chosen.length||busy} data-coach="prepare" onClick={prepare}>Prepare brief</button></section>
      <section className="gh-setup" aria-live="polite"><h2>Meeting brief</h2>{!brief?<p>Select the messages to include. Related subjects can be reviewed together.</p>:
        groups.map(([key,label])=><section key={key}><h3>{label}</h3>{brief[key].length?<ul>{brief[key].map((p,i)=><li key={i}>{p.text} <a href={"#source-"+encodeURIComponent(p.source)}>Source email ↗</a></li>)}</ul>:<p>None identified in the selected messages.</p>}</section>)}</section></div>
    {brief&&<form className="gh-setup task-calendar" onSubmit={e=>{e.preventDefault();void download();}}><h2>Calendar draft</h2><label>Meeting title<input required maxLength={300} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <div className="fix-case"><label>Start in your time zone<input required type="datetime-local" value={starts} onChange={e=>setStarts(e.target.value)}/></label><label>Minutes<input required type="number" min={5} max={480} value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/></label></div>
      <label>Agenda and notes<textarea rows={6} value={description} maxLength={20000} onChange={e=>setDescription(e.target.value)}/></label>
      <button className="gh-action" disabled={busy}>Download calendar draft (.ics)</button></form>}
    {error&&<p role="alert" className="gh-error">{error}</p>}</TaskWorkspace>;
}
