"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, RefreshCw, Search, Plus, ShieldCheck, RotateCcw } from "lucide-react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { ProjectSelector, type ProjectItem } from "@/components/layout/ProjectSelector";
import { LandingPortrait } from "@/components/landing/LandingPortrait";
import { apiFetch } from "@/lib/api";
import s from "./dashboard.module.css";

import { AgentDeck } from "./AgentDeck";

type Run = {
  id?: string; workflow_id?: string; mode: string; goal: string;
  project_id?: string; status: string; updated_at?: string;
};
type Review = {
  workflow_id: string; goal: string;
  pending_action: { description?: string; operation?: string; risk_level?: string };
};

const labels: Record<string,string> = {
  created:"Draft", planned:"Planned", executing:"Running",
  awaiting_input:"Needs input", awaiting_approval:"In review",
};
const runId = (run:Run) => run.id || run.workflow_id || "";
const reviewLink = (id:string) => "/approvals?review=" + encodeURIComponent(id);

function useQueue<T>(path:string, key:string, refresh:number) {
  const [items,setItems] = useState<T[]>();
  const [failed,setFailed] = useState(false);
  const [busy,setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function load() {
      if (loading || document.hidden) return;
      loading = true;
      setBusy(true);
      try {
        const result = await apiFetch<Record<string,T[]>>(path, {signal:controller.signal, cache:"no-store"});
        if (!Array.isArray(result[key])) throw new Error("Unexpected response");
        if (!controller.signal.aborted) {
          setItems(result[key]);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        loading = false;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    const timer = window.setInterval(load, 20000);
    document.addEventListener("visibilitychange",load);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange",load);
    };
  }, [path,key,refresh]);
  return {items,failed,busy};
}

export default function DashboardPage() {
  const router = useRouter();
  const [goal,setGoal] = useState("");
  const [project,setProject] = useState<ProjectItem|null>(null);
  const [history,setHistory] = useState(false);
  const [scope,setScope] = useState(false);
  const [query,setQuery] = useState("");
  const [limit,setLimit] = useState(5);
  const [refresh,setRefresh] = useState(0);
  const reviews = useQueue<Review>("/api/v1/approvals/pending","approvals",refresh);
  const runs = useQueue<Run>("/api/v1/workflows","workflows",refresh);
  const past = useQueue<Run>("/api/v1/workflows/history","workflows",refresh);
  const current = history ? past : runs;
  const filtered = current.items?.filter(run =>
    (!scope || !project || run.project_id === project.id) &&
    [run.goal,run.mode,run.status,labels[run.status]].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const questions = runs.failed ? [] : runs.items?.filter(run=>run.status==="awaiting_input") ?? [];
  const pending = reviews.failed ? [] : reviews.items ?? [];
  const retry = () => setRefresh(n=>n+1);
  function draft(text:string) {
    if (!text.trim()) return;
    sessionStorage.setItem("huntr:goal-draft",text.trim());
    router.push("/workflows?draft=1");
  }

  return <main className={s.page}>
    <HoverSidebar/>
    <div className={s.shell}>
      <header className={s.header}>
        <h1>Dashboard</h1>
        <ProjectSelector onProjectChange={setProject}/>
        <button className={s.refresh} onClick={retry} aria-label="Refresh dashboard" title="Refresh dashboard">
          <RefreshCw size={17} className={current.busy || reviews.busy ? "motion-safe:animate-spin" : ""}/>
        </button>
        <Link className={s.newRun} href="/magic-lens">Magic Lens <ArrowUpRight size={16}/></Link>
        <Link className={s.newRun} href="/playground">Playground <ArrowUpRight size={16}/></Link>
        <Link className={s.newRun} href="/workflows?draft=1"><Plus size={17}/>New workflow</Link>
      </header>
      <AgentDeck/>
      <div className={s.grid}>
        <section className={s.panel}>
          <div className={s.heading}>
            <h2>Workflows</h2>
            <div className={s.tabs}>
              {["Active","History"].map((label,i)=><button key={label} aria-pressed={history===!!i}
                onClick={()=>{setHistory(!!i);setLimit(5)}}>{label}</button>)}
            </div>
          </div>
          <form className={s.composer} onSubmit={event=>{event.preventDefault(); draft(goal)}}>
            <input aria-label="Workflow goal" placeholder="Describe a new task…" value={goal} onChange={e=>setGoal(e.target.value)}/>
            <button disabled={!goal.trim()}>Draft <ArrowRight size={16}/></button>
          </form>
          <div className={s.filter}>
            <label><Search size={16}/><input type="search" aria-label="Search workflows" placeholder="Search goals or status" value={query} onChange={e=>setQuery(e.target.value)}/></label>
            {project && <select aria-label="Filter by project" value={scope?"selected":"all"} onChange={e=>setScope(e.target.value==="selected")}>
              <option value="all">All projects</option><option value="selected">{project.name}</option>
            </select>}
          </div>
          {current.failed && <p role="alert">Couldn’t refresh workflows. <button onClick={retry}>Retry</button></p>}
          {!filtered && !current.failed && <p role="status">Loading workflows…</p>}
          {filtered?.slice(0,limit).map(run=>{
            const id = runId(run);
            const url = run.status==="awaiting_approval" ? reviewLink(id) : "/workflows?resume="+encodeURIComponent(id);
            const content = <>
              <span className={s.details}><strong>{run.goal}</strong>
                <small>{run.mode.replaceAll("_"," ")}{run.updated_at && " · "+new Date(run.updated_at).toLocaleDateString()}</small>
              </span>
              <span className={s.status} data-state={run.status}>{labels[run.status] || run.status.replaceAll("_"," ")}</span>
              {history ? <RotateCcw size={16}/> : <ArrowUpRight size={17}/>}
            </>;
            return history ? <button className={s.row} key={id} title="Reuse goal in a new draft" onClick={()=>draft(run.goal)}>{content}</button>
              : <Link key={id} className={s.row} href={url}>{content}</Link>;
          })}
          {!!filtered?.length && history && <small>Last 50 finished runs. Select one to reuse its goal in a new draft.</small>}
          {filtered && filtered.length>limit && <button className={s.more} onClick={()=>setLimit(limit+5)}>Show more</button>}
          {!current.failed && filtered?.length===0 && <div className={s.empty}>
            {query || scope ? <><strong>No matching workflows</strong><button onClick={()=>{setQuery("");setScope(false)}}>Clear filters</button></> :
              <><strong>{history?"No finished runs yet":"No active workflows"}</strong>
                <Link href="/workflows?draft=1">Start a workflow <ArrowRight size={15}/></Link></>}
          </div>}
        </section>
        <section className={s.panel}>
          <div className={s.heading}><h2>Needs you</h2><Link href="/approvals">Approvals <ArrowUpRight size={15}/></Link></div>
          {(reviews.failed || runs.failed) && <p role="alert">Some requests may be missing or outdated. <button onClick={retry}>Retry</button></p>}
          {!reviews.failed && !runs.failed && (!reviews.items || !runs.items) && <p role="status">Checking requests…</p>}
          {!reviews.failed && !runs.failed && reviews.items && runs.items && !pending.length && !questions.length &&
            <div className={s.clear}><div><LandingPortrait index={5}/></div><span><strong>You’re all caught up</strong><small>No approvals or questions waiting.</small></span></div>}
          {pending.map(item=><Link className={s.request} key={item.workflow_id} href={reviewLink(item.workflow_id)}>
            <small><ShieldCheck size={15}/> Review action {item.pending_action.risk_level && " · "+item.pending_action.risk_level+" risk"}</small>
            <strong>{item.goal}</strong><span>{item.pending_action.description || item.pending_action.operation}</span>
          </Link>)}
          {questions.map(run=><Link className={s.request} key={runId(run)} href={"/workflows?resume="+encodeURIComponent(runId(run))}>
            <small>Answer a question <ArrowRight size={15}/></small><strong>{run.goal}</strong>
          </Link>)}
          <div className={s.links}><Link href="/audit">Activity log <ArrowUpRight size={14}/></Link><Link href="/universe">Agent replay <ArrowUpRight size={14}/></Link></div>
        </section>
      </div>
    </div>
  </main>;
}
