"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import Link from "next/link";
import {X, MousePointer2} from "lucide-react";
import s from "./assist.module.css";
import {apiFetch} from "@/lib/api";

const routes=["memory-garden","magic-lens","air-canvas","workflows","github","meeting-prep"];
const targets:Record<string,string>={
  title:'[aria-label="Memory title"]',details:'[aria-label="Memory details"]',save:'[data-guide="1"] button:enabled' ,reuse:'[data-guide="2"]',
  input:'[data-guide="0"]',recipe:'[data-coach="recipe"]',notes:'[data-coach="notes"]',
  consent:'[data-coach="consent"]',run:'[data-guide="2"]',output:'[data-coach="output"]',
  capture:'[data-guide="0"]',read:'[data-guide="1"]',goal:'#goal',preview:'[data-coach="preview"]',
  review:'[data-coach="review"]',repo:'[aria-label="Repository"]',pull:'[aria-label="Open pull request"]',
  diff:'[aria-label="Pull request diff"]',calendar:'.task-calendar',email:'a[href="/email-triage"]:not(aside a)',
  prepare:'[data-coach="prepare"]',
};
const el=(key:string)=>document.querySelector<HTMLElement>(targets[key]);
function ready(page:string){
  const value=(key:string)=>!!(el(key) as HTMLInputElement|null)?.value?.trim();
  const enabled=(key:string)=>el(key)?.matches(":enabled");
  const state:Record<string,boolean|undefined>={
    input:page==="air-canvas"?value("input"):page==="memory-garden"?value("title"):
      page==="workflows"?value("goal"):enabled("run"),
    details:page==="memory-garden" && value("details"),
    saved:enabled("reuse"), steps:!!document.querySelector("[data-has-steps=true]"),
    notes:!!document.querySelector("[data-missing-notes=true]"), consent:!!document.querySelector("[data-coach=consent]:not(:checked)"),
    image:enabled("read"), review:el("review")?.getAttribute("aria-pressed")==="true",
    repo:value("repo"),pull:value("pull"),diff:!!el("diff"),messages:enabled("prepare"),
    output:!!(el("calendar")||el("output"))
  };
  return Object.keys(state).filter(key=>state[key]);
}
type Tip={hint:string;target:string;suggest:boolean;practiced:boolean};
export function LiveCoach(){
  const page=usePathname().slice(1);
  return routes.includes(page)?<Coach key={page} page={page}/>:null;
}
function Coach({page}:{page:string}){
  const [open,show]=useState(false);
  const [tip,set]=useState<Tip>();
  const [offer,invite]=useState(false);
  const [error,fail]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    if(new URLSearchParams(location.search).has("coach"))show(true);
  },[]);
  useEffect(()=>{
    let last="",misses=0;
    let controller:AbortController|undefined;
    let timer:ReturnType<typeof setTimeout>;
    function check(stuck=false){
      if(document.hidden||document.querySelector("dialog[open]"))return;
      if(page==="memory-garden" && !el("title")?.matches(":enabled"))return;
      const state=ready(page);
      if(!open&&!stuck&&location.search.includes("guide=1"))return;
      if(page==="github"&&!el("review"))return;
      const key=JSON.stringify(state);
      if(last===key&&!stuck)return;
      last=key;
      if(open && page==="memory-garden")set(undefined);
      controller?.abort();
      const request=new AbortController();
      controller=request;
      fail(false);
      apiFetch<Tip>("/api/v1/studio/coach",{method:"POST",signal:request.signal,
        body:JSON.stringify({page,ready:state,stuck})}).then(data=>{
          if(request.signal.aborted)return;
          set(data);
          if(!open&&data.suggest)invite(true);
        }).catch(()=>{if(!request.signal.aborted&&open)fail(true)});
    }
    const idle=()=>{
      clearTimeout(timer);
      if(!open&&!sessionStorage.getItem("orbii:quiet:"+page))timer=setTimeout(()=>check(),18000);
    };
    const click=(e:PointerEvent)=>{
      if(!open&&(e.target as HTMLElement)?.closest?.("button:disabled")&&++misses>=2){check(true);misses=0}
      idle();
    };
    const onInput=()=>{
      if(open && page==="memory-garden")check();
      else idle();
    };
    if(open)check();else idle();
    const loop=open?setInterval(()=>check(),750):undefined;
    document.addEventListener("pointerdown",click,true);
    document.addEventListener("input",onInput);
    return ()=>{clearInterval(loop);clearTimeout(timer);controller?.abort();document.removeEventListener("pointerdown",click,true);document.removeEventListener("input",onInput)};
  },[open,page,attempt]);
  useEffect(()=>{
    if(!open||!tip)return;
    const node=el(tip.target);
    node?.classList.add(s.focus);
    return ()=>node?.classList.remove(s.focus);
  },[tip,open]);
  function close(){show(false);invite(false);set(undefined);sessionStorage.setItem("orbii:quiet:"+page,"1")}
  return <aside data-garden={open && page==="memory-garden"} className={s.dock} aria-label="Ghost Hand">
    {open?<div className={s.coach}>
      <div className={s.row}><strong>Ghost Hand</strong><button aria-label="Close guide" onClick={close}><X size={18}/></button></div>
      <p aria-live="polite">{error?"Could not load guidance. Try again.":page==="github"&&!tip?"Connect GitHub to follow the review guide.":tip?.hint||"Finding the next step…"}</p>
      {error?<button onClick={()=>retry(i=>i+1)}>Retry</button>:tip&&<button className={s.primary} onClick={()=>{
        const node=el(tip.target);
        node?.scrollIntoView({block:"center",behavior:"instant"});
        node?.focus({preventScroll:true});
      }}><MousePointer2 size={16}/>Show me</button>}
      <Link href="/ghost-hand">Lessons</Link>
    </div>:<button className={s.launch} aria-label="Ask Ghost Hand" onClick={()=>show(true)}>
      <span className={s.guide} aria-hidden/>{offer?"Need a hand?":"Help"}
    </button>}
  </aside>
}
