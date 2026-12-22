"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Check, CircleCheck, Clock3, FileCode2, MousePointer2, Pause, Play, ShieldX, Sparkles, Terminal, Send } from "lucide-react";
import { LandingPortrait, crew } from "./LandingPortrait";
import s from "./workbench.module.css";

const checks = [
  { title:"Shopping cart", detail:"Each shopper now gets a fresh cart.", status:"Fixed", icon:FileCode2, result:CircleCheck },
  { title:"Delete system files", detail:"The command would erase protected files.", status:"Blocked", icon:Terminal, result:ShieldX },
  { title:"Send invoice", detail:"Check the recipient before sending.", status:"Waiting", icon:Send, result:Clock3 },
];
const demos = [
  { title:"Code", file:"cart.py", steps:[
    ["Found a shared cart","def add_item(item, cart=[]):","    cart.append(item)","    return cart"],
    ["Preparing a fix","def add_item(item, cart=None):","    if cart is None:","        cart = []","    cart.append(item)","    return cart"],
    ["Ready for review","+ Each cart starts empty","+ Existing carts keep their items","  2 sample checks passed"],
  ]},
  { title:"Terminal", file:"test session", steps:[
    ["Starting tests","$ pytest tests/test_cart.py","  Collecting tests…"],
    ["Checking both cases","  test_new_cart       PASS","  test_existing_cart  PASS"],
    ["Tests complete","✓ 2 passed · 0 failed","  Ready for review"],
  ]},
  { title:"Desktop", file:"invoice draft", steps:[
    ["Opening invoice","Recipient    Campus shop","Reference    INV-0042"],
    ["Checking details","✓ Recipient matched","✓ Attachment found"],
    ["Waiting for you","  Send invoice?","  Approval required","  Nothing sent"],
  ]},
];
const commands = [
  ["Run tests","pytest tests/test_cart.py","Low risk","Checks the cart in a test workspace.",12],
  ["Deploy","deploy_config(prod_gateway)","Ask first","This would change a live service.",68],
  ["Delete","Delete system files","Blocked","System files are protected.",98],
] as const;
const metrics = [
  ["Safety","99.8%","Actions within policy",[42,65,58,82,74,92,100]],
  ["Speed","18 ms","Policy check time",[60,72,85,78,94,88,96]],
  ["Audit","100%","Actions with a recorded decision",[50,68,75,84,90,95,100]],
] as const;

function Agent({index,title,caption}:{index:number;title:string;caption:string}) {
  return <header className={s.agent}>
    <div><small>{crew[index][0]}</small><h3>{title}</h3><p>{caption}</p></div>
    <div className={s.actor}><LandingPortrait index={index}/><Sparkles className={s.spark}/></div>
  </header>;
}

function Choices({items,value,choose}:{items:string[];value:number;choose:(i:number)=>void}) {
  return <div className={s.choices}>{items.map((label,i)=>
    <button key={label} aria-pressed={value===i} onClick={()=>choose(i)}>{label}</button>)}</div>;
}

function Results() {
  const [filter,setFilter]=useState(0);
  const [expanded,setExpanded]=useState(-1);
  return <article className={s.results}>
    <Agent key={"agent-"+filter+"-"+expanded} index={4} title="Review the results" caption="See what passed and what needs you."/>
    <Choices items={["All","Fixed","Blocked","Waiting"]} value={filter} choose={i=>{setFilter(i);setExpanded(-1)}}/>
    <div className={s.list} key={filter}>
      {checks.map(({title,detail,status,icon:Icon,result:Result},i)=>filter && filter!==i+1 ? null :
        <button key={title} data-kind={i} aria-expanded={expanded===i} onClick={()=>setExpanded(expanded===i?-1:i)}>
          <Icon size={19}/><span><b>{title}</b><small>{detail}</small>
            {expanded===i && <em>{["The fix creates a new list on each call.","Stopped before the command could run.","Open the desktop demo to practice approval."][i]}</em>}
          </span>
          <strong><Result size={15}/>{status}</strong>
        </button>)}
    </div>
    <Link className={s.link} href="/workflows">Open workflows <ArrowUpRight size={17}/></Link>
  </article>;
}

function Patch({playing}:{playing:boolean}) {
  const [mode,setMode]=useState(0);
  const [step,setStep]=useState(0);
  const [manual,setManual]=useState(false);
  useEffect(()=>{
    if(!playing || manual) return;
    const timer=setInterval(()=>setStep(n=>(n+1)%3),3800);
    return ()=>clearInterval(timer);
  },[playing,manual,mode]);
  const demo=demos[mode];
  const [status,...lines]=demo.steps[step];
  return <article className={s.patch}>
    <Agent key={"agent-"+mode+"-"+step} index={3} title="Watch a fix" caption="Follow a change from bug to review."/>
    <Choices items={demos.map(d=>d.title)} value={mode} choose={i=>{setMode(i);setManual(false);setStep(0)}}/>
    <div className={s.editor}>
      <div><i/><i/><i/>{demo.file}<span>{step+1} / 3</span></div>
      <div className={s.code} key={mode+"-"+step}>
        {lines.map((line,i)=><code key={i}>{line}</code>)}
      </div>
      <div><span>{status}</span><progress value={step+1} max={3}/></div>
    </div>
    <button className={s.next} onClick={()=>{setManual(true);setStep((step+1)%3)}}>{step===2?"Replay demo":"Next step"} <ArrowRight size={17}/></button>
  </article>;
}

function Risk() {
  const [text,setText]=useState<string>(commands[1][1]);
  const [result,setResult]=useState({index:1,run:0});
  const match=commands[result.index];
  function scan(input:string){
    setText(input);
    setResult(prev=>({index:commands.findIndex(c=>c[1]===input.trim()),run:prev.run+1}));
  }
  return <article className={s.risk}>
    <Agent key={"agent-"+result.run} index={5} title="Risk check" caption="Try a sample command."/>
    <form onSubmit={e=>{e.preventDefault();scan(text)}}>
      <input aria-label="Sample command" value={text} onChange={e=>{setText(e.target.value);setResult({index:-1,run:result.run})}}/>
      <button disabled={!text.trim()}>Scan</button>
    </form>
    <Choices items={commands.map(c=>c[0])} value={result.index} choose={i=>scan(commands[i][1])}/>
    <div key={result.run} className={s.verdict} data-kind={result.index} aria-live="polite">
      <b>{match?.[2]??"Needs review"}</b><strong>{match && match[4]+"/100"}</strong>
      <div><i style={{width:match?match[4]+"%":"0%"}}/></div>
      <p>{match?.[3]??"Choose a preset for a sample score. Nothing runs here."}</p>
    </div>
  </article>;
}

function Desktop(){
  const [approved,setApproved]=useState(false);
  return <article className={s.desktop}>
    <Agent key={"agent-"+String(approved)} index={2} title="Desktop actions" caption="Practice a decision."/>
    <div className={s.invoice}>
      <small>Invoice · INV-0042</small>
      <b>Campus shop</b>
      <p>Send this invoice to the shop?</p>
      <button onClick={()=>setApproved(!approved)}>{approved?<><Check size={17}/>Approved · Reset</>:"Approve sample"}</button>
      <MousePointer2 className={s.cursor} key={String(approved)} fill="#6745b1" stroke="white" size={34}/>
    </div>
    <small role="status">{approved?"Decision recorded in this demo. No email sent.":"Waiting for your approval. No email will be sent."}</small>
  </article>;
}

function Impact(){
  const [tab,setTab]=useState(0);
  const [,value,caption,bars]=metrics[tab];
  return <article className={s.impact}>
    <Agent key={"agent-"+tab} index={0} title="Crew stats" caption="Explore sample metrics."/>
    <Choices items={metrics.map(m=>m[0])} value={tab} choose={setTab}/>
    <div key={tab} className={s.chart}>
      <b>{value}</b><p>{caption}</p>
      <div aria-hidden="true">{bars.map((h,i)=><i key={i} style={{height:h+"%",animationDelay:i*65+"ms"}}/>)}</div>
    </div>
  </article>;
}

export function CapabilitiesBento(){
  const section=useRef<HTMLElement>(null);
  const visible=useInView(section);
  const reduced=useReducedMotion();
  const [paused,setPaused]=useState(false);
  const playing=visible && !paused && !reduced;
  return <section ref={section} id="capabilities" className={s.workbench} data-playing={playing} data-paused={paused}>
    <header className={s.heading}>
      <div><h2>Try the workbench.</h2><p>Interactive examples only. Your files and accounts stay untouched.</p></div>
      {!reduced && <button onClick={()=>setPaused(!paused)} aria-label={paused?"Play workbench animations":"Pause workbench animations"}>
        {paused?<Play size={18}/>:<Pause size={18}/>}
      </button>}
    </header>
    <div className={s.grid}>
      <Results/><Patch playing={playing}/><Risk/><Desktop/><Impact/>
    </div>
  </section>;
}
