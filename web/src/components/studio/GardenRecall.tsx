"use client";
import {useEffect, useState} from "react";
import {Sprout, Sparkles, Check, Copy, ArrowUpRight} from "lucide-react";
import Link from "next/link";
import {call, failure} from "./Studio";
import s from "./assist.module.css";

export type RefNote = {id:string; version:number};
type Match = RefNote & {title:string; text:string; matches:string[]; truncated:boolean};
type Answer = {answer:string; sources:string[]};

export function MemoryPicker({text, selected, select, disabled, revision=0}:{
  text:string; selected:RefNote[]; select:(notes:RefNote[])=>void; disabled:boolean; revision?:number
}) {
  const [matches,set]=useState<Match[]>([]);
  const [status,report]=useState("");
  const [retry,refresh]=useState(0);
  useEffect(()=>{
    let live=true;
    set([]);
    report(text.trim()?"Looking for relevant notes…":"Enter a request to find relevant notes.");
    if(!text.trim())return;
    const timer=setTimeout(()=>{
      call<Match[]>("/recall",{text}).then(rows=>{
        if(!live)return;
        set(rows);
        report(rows.length?"Select the notes to include. Expand each title to check the exact text.":"No match yet. Try a name or topic from your notes.");
      }).catch(()=>{if(live)report("Could not load your notes. Try refreshing.");});
    },450);
    return ()=>{live=false;clearTimeout(timer)};
  },[text,retry,revision]);
  return <div data-coach="notes" className={s.picker}>
    <div className={s.row}><strong>Garden matches</strong>
      <button type="button" disabled={disabled} onClick={()=>{select([]);refresh(v=>v+1)}}>Refresh</button>
    </div>
    <p role="status">{status}</p>
    {matches.map(m=>{
      const checked=selected.some(n=>n.id===m.id && n.version===m.version);
      return <div className={s.match} key={m.id}>
        <input type="checkbox" aria-label={"Include "+m.title} checked={checked} disabled={disabled}
          onChange={()=>select(checked?selected.filter(n=>n.id!==m.id):[...selected,{id:m.id,version:m.version}])}/>
        <details><summary>{m.title}</summary><p>{m.text}</p>{m.truncated&&<small>First 2,000 characters only</small>}</details>
        <small>{m.matches.slice(0,2).join(" · ")}</small>
      </div>
    })}
    {!matches.length && <Link href="/memory-garden">Manage Garden notes ↗</Link>}
  </div>
}

export function GardenRecall({goal,revision=0,onUsed}:{goal?:string;revision?:number;onUsed?:()=>void}){
  const [open,toggle]=useState(false);
  const [question,write]=useState("");
  const [selected,select]=useState<RefNote[]>([]);
  const [busy,wait]=useState(false);
  const [result,show]=useState<Answer>();
  const [copied,copy]=useState(false);
  const text=goal??question;
  useEffect(()=>{select([]);show(undefined);copy(false)},[text,revision]);
  async function ask(){
    wait(true);show(undefined);copy(false);
    try{
      const data=await call<Answer>("/ask",{text,memories:selected,allow_provider:true});
      show(data);onUsed?.();
    }catch(e){failure(e)}finally{wait(false)}
  }
  return <section className={s.garden} data-coach="recall">
    <div className={s.row}>
      <div className={s.caption}><Sprout aria-hidden/><div><h3>Ask your Garden</h3>
        <p>{goal===undefined?"Turn your notes into a personal answer or draft.":"Use this goal for a private draft with selected notes. No tools run."}</p></div></div>
      <button type="button" aria-expanded={open} disabled={busy} onClick={()=>toggle(!open)}>{open?"Collapse":"Find memories"} <ArrowUpRight size={17}/></button>
    </div>
    {open&&<div className={s.stack}>
      {goal===undefined&&<textarea maxLength={16000} aria-label="Ask your Garden" value={text} disabled={busy}
        placeholder="Write an email to my HCI supervisor requesting a meeting with my team." onChange={e=>write(e.target.value)}/>}
      <MemoryPicker text={text} revision={revision} disabled={busy} selected={selected} select={notes=>{select(notes);show(undefined)}}/>
      <p>Only your request and selected excerpts go to the configured AI provider when you ask. Nothing is sent by email.</p>
      <button type="button" className={s.primary} disabled={!text.trim()||!selected.length||busy} onClick={ask}>
        <Sparkles size={17}/>{busy?"Drafting…":"Ask AI with "+selected.length+" selected"}</button>
      {result&&<div className={s.result} role="status">
        <strong>Used {result.sources.length} {result.sources.length===1?"memory":"memories"}</strong>
        <p>{result.sources.map((name,i)=>"["+(i+1)+"] "+name).join(" · ")}</p>
        <p>{result.answer}</p>
        <button type="button" onClick={()=>navigator.clipboard.writeText(result.answer).then(()=>copy(true)).catch(failure)}>
          {copied?<Check size={16}/>:<Copy size={16}/>}{copied?"Copied":"Copy answer"}</button>
      </div>}
    </div>}
  </section>
}
