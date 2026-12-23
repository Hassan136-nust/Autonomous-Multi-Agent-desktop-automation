"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { apiFetch } from "@/lib/api";
import { scanStream } from "./scanStream";
import { CameraReview, openCameraGate, requestCameraReview } from "@/components/gestures/cameraGate";

type Pull = {number:number; title:string; author:string};
type FileDiff = {path:string; status:string; additions:number; deletions:number; diff:string|null; reason:string|null};
type Snapshot = {review:string; url:string; files:FileDiff[]; complete:boolean; head:string; base:string; total:number};
const api = "/api/v1/github";
const decisions = { COMMENT:"Comment", REQUEST_CHANGES:"Request changes", APPROVE:"Approve" } as const;
type Decision = keyof typeof decisions;
type ReviewSource = {type:"source"; lines:string[]; total:number};
type ReviewEvent = ReviewSource | {type:"step"; message:string} | {type:"result"; notes:string};

function failure(e: unknown) {
  const msg = e instanceof Error ? e.message : "Request failed.";
  try { return String(JSON.parse(msg).detail); } catch { return msg; }
}

type ReviewProps = { repo: string; login: string; onActivity: (message: string) => void };

export function PullReview({repo, login, onActivity}: ReviewProps) {
  const [page,setPage] = useState(1);
  const [list,setList] = useState<{items:Pull[];more:boolean}>();
  const [selected,setSelected] = useState<Pull>();
  const [error,setError] = useState("");
  useEffect(()=>{
    const abort = new AbortController();
    setList(undefined); setSelected(undefined); setError("");
    apiFetch<{items:Pull[];more:boolean}>(api+"/pulls?"+new URLSearchParams({repo,page:String(page)}), {signal:abort.signal})
      .then(setList).catch(e=>{if (!abort.signal.aborted) setError(failure(e));});
    return ()=>abort.abort();
  },[repo,page]);
  return <section className="gh-help"><h2>Review an existing pull request</h2>
    {error && <p role="alert">{error}</p>}
    {list ? <><label>Open pull request <select aria-label="Open pull request" value={selected?.number ?? ""} onChange={e=>setSelected(list.items.find(p=>p.number===Number(e.target.value)))}>
      <option value="">{list.items.length ? "Select a pull request" : "No open pull requests"}</option>
      {list.items.map(p=><option key={p.number} value={p.number}>#{p.number} · {p.title} · @{p.author}</option>)}</select></label>
      {page>1 && <button onClick={()=>setPage(page-1)}>Previous page</button>}
      {list.more && <button onClick={()=>setPage(page+1)}>Next page</button>}</> : !error && <p role="status">Loading pull requests…</p>}
    {selected && <ReviewDetail onActivity={onActivity} key={selected.number} repo={repo} pr={selected} login={login}/>}
  </section>;
}

export function PublicReview({onActivity}: Pick<ReviewProps, "onActivity">) {
  const [target,setTarget] = useState<{repo:string;number:number}>();
  const [error,setError] = useState("");
  return <section className="gh-help">
    <h2>Review a public pull request</h2>
    <p>Paste a GitHub link to inspect changes and ask for AI feedback. Connect GitHub to post a review.</p>
    <form onSubmit={e=>{
      e.preventDefault();
      const url=String(new FormData(e.currentTarget).get("url")).trim();
      const match=/^https:\/\/github\.com\/([a-z0-9-]+\/[a-z0-9_.-]+)\/pull\/([1-9]\d{0,9})(?:\/files)?\/?(?:[?#].*)?$/i.exec(url);
      setError(match ? "" : "Enter a link like https://github.com/owner/repo/pull/123");
      setTarget(match ? {repo:match[1],number:Number(match[2])} : undefined);
    }}>
      <label>Public pull request URL<input name="url" type="url" placeholder="https://github.com/owner/repo/pull/123" required onChange={()=>setTarget(undefined)} /></label>
      <button className="gh-action">Load public diff</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {target && <ReviewDetail key={target.repo+":"+target.number} repo={target.repo}
      login="" readOnly pr={{number:target.number,title:"",author:""}} onActivity={onActivity}/>}
  </section>;
}

function ReviewDetail({repo,pr,login,onActivity,readOnly=false}: ReviewProps & {pr: Pull; readOnly?: boolean}) {
  const endpoint = readOnly ? api+"/public" : api;
  const router=useRouter();
  const [snapshot,setSnapshot] = useState<Snapshot>();
  const [reload,setReload] = useState(0);
  const [fileIndex,setFileIndex] = useState(0);
  const [event,setEvent] = useState<Decision>("COMMENT");
  const [body,setBody] = useState("");
  const [notes,setNotes] = useState<Record<string,string>>({});
  const [busy,setBusy] = useState("");
  useEffect(() => {
    onActivity(busy === "analyze" ? "Reviewing changes" : busy === "submit" ? "Posting review" : "");
    return () => onActivity("");
  }, [busy, onActivity]);
  const [error,setError] = useState("");
  const [posted,setPosted] = useState("");
  const [steps,setSteps] = useState<string[]>([]);
  const [source,setSource] = useState<ReviewSource>();
  const scanController = useRef<AbortController | null>(null);
  useEffect(()=>()=>scanController.current?.abort(),[]);
  const sending = useRef(false);
  useEffect(()=>{
    const abort = new AbortController();
    setSnapshot(undefined); setFileIndex(0); setNotes({}); setBody(""); setError(""); setEvent("COMMENT"); setSteps([]); setSource(undefined);
    apiFetch<Snapshot>(endpoint+"/pulls/"+pr.number+"/review?"+new URLSearchParams({repo}), {signal:abort.signal})
      .then(setSnapshot).catch(e=>{if (!abort.signal.aborted) setError(failure(e));});
    return ()=>abort.abort();
  },[repo,pr.number,reload,endpoint]);
  const file = snapshot?.files[fileIndex];
  const self = login.toLowerCase()===pr.author.toLowerCase();
  const selfNote = self && event!=="COMMENT";
  const githubEvent = selfNote ? "COMMENT" : event;
  const canSubmit = !readOnly && !!snapshot && !busy && !posted &&
    (event!=="APPROVE" || snapshot.complete) && (githubEvent==="APPROVE" || !!body.trim());
  const actionLabel = selfNote ? "Post self-review comment" :
    event==="APPROVE" ? "Approve pull request" : event==="REQUEST_CHANGES" ? "Submit change request" : "Post comment";
  async function analyze() {
    if (!snapshot || !file || busy) return;
    const controller = new AbortController();
    scanController.current = controller;
    setBusy("analyze"); setError(""); setSteps([]); setSource(undefined);
    setNotes(n=>({...n,[file.path]:""}));
    try {
      for await (const update of scanStream<ReviewEvent>(endpoint+"/pull-review/analyze/stream",
        {review:snapshot.review,path:file.path},controller.signal)) {
        if (update.type==="step") setSteps(previous=>[...previous,update.message]);
        if (update.type==="source") setSource(update);
        if (update.type==="result") {setNotes(n=>({...n,[file.path]:update.notes})); break;}
      }
    } catch(e) {if (!controller.signal.aborted) setError(failure(e));}
    finally {scanController.current=null; if (!controller.signal.aborted) setBusy("");}
  }
  async function submit() {
    if (!snapshot || !canSubmit || sending.current) return;
    sending.current=true; setBusy("submit"); setError("");
    try {
      const text = selfNote ? `Author self-review (${decisions[event]}):\n\n${body.trim()}` : body;
      const result = await apiFetch<{url:string}>(api+"/pull-review/submit",{method:"POST",body:JSON.stringify({review:snapshot.review,event:githubEvent,body:text})});
      setPosted(result.url);
    } catch(e) {setError(failure(e));} finally {sending.current=false;setBusy("");}
  }
  useEffect(()=>{
    if (!canSubmit) return;
    const lifetime=new AbortController();
    const review:CameraReview={label:repo+" #"+pr.number+" · "+actionLabel,signal:lifetime.signal,
      instructions:"Hold a thumbs up for 1.5 seconds to confirm: "+actionLabel+". An open palm closes the gate and keeps your draft.",
      decide(gesture){if(lifetime.signal.aborted || gesture==="open_palm")return; lifetime.abort(); void submit();}};
    const provide=(e:Event)=>(e as CustomEvent<(r:CameraReview)=>void>).detail(review);
    window.addEventListener(requestCameraReview,provide,{signal:lifetime.signal});
    return ()=>lifetime.abort();
  },[snapshot,canSubmit,actionLabel,event,repo,pr.number,body]);
  return <div className="gh-pr-detail">
    {error && <p role="alert" className="gh-error">{error}</p>}
    {!posted && <button className="gh-secondary" disabled={!!busy} onClick={()=>setReload(v=>v+1)}>Reload diff</button>}
    {!snapshot && !error && <p role="status">Loading changed files…</p>}
    {snapshot && <><p>{snapshot.total} changed files · {readOnly ? "Public diff" : "into "+snapshot.base+" · revision"} {snapshot.head.slice(0,7)} · <a href={snapshot.url} target="_blank" rel="noreferrer">Open on GitHub</a></p>
      {!snapshot.complete && <p>Review coverage is partial. Hidden files or files beyond the first 100 require review on GitHub.</p>}
      <label>Changed file <select aria-label="Changed file" value={fileIndex} disabled={!!busy} onChange={e=>{setFileIndex(Number(e.target.value));setSteps([]);setSource(undefined);setError("");}}>
        {snapshot.files.map((f,i)=><option key={f.path} value={i}>{f.path} (+{f.additions} −{f.deletions})</option>)}</select></label>
      {file && <section className="gh-editor"><div className="gh-tab">{file.status} · {file.path}</div>
        {steps.length>0 && <section className="gh-trace"><h3>Agent activity</h3><ol aria-live="polite" aria-relevant="additions">
          {steps.map((step,i)=><li key={i} className={busy==="analyze" && i===steps.length-1?"gh-live-step":undefined}>{step}</li>)}</ol>
          <strong role="status">{busy==="analyze"?"Scan running…":notes[file.path]?"Review ready":"Scan stopped"}</strong></section>}
        {source && <details open className="gh-diff"><summary>Source at {snapshot.head.slice(0,7)} · {source.total} lines</summary>
          <div className="gh-source" aria-label="Reviewed source">{source.lines.map((line,i)=><pre key={i}><span aria-hidden="true">{i+1}</span>{line}</pre>)}</div>
          {(source.total>80 || source.lines.some(l=>l.length===500)) && <p>Showing up to 80 lines and 500 characters per line.</p>}</details>}
        {file.diff ? <div className="gh-code" aria-label="Pull request diff">{file.diff.split("\n").map((line,i)=><pre key={i} className={line.startsWith("+")?"plus":line.startsWith("-")?"minus":""}>{line || " "}</pre>)}</div> : <p className="gh-log">{file.reason}</p>}</section>}
      {file?.diff && <button className="gh-secondary" disabled={!!busy || file.diff.length>12000} onClick={()=>{
          sessionStorage.setItem("orbii:canvas-text",file.diff!);
          window.location.assign("/air-canvas?from=diff");
        }}>Open screened diff in Air Canvas ↗</button>}
      {file?.diff && <><button className="gh-secondary" disabled={!!busy} onClick={analyze}>{busy==="analyze"?"Reviewing file…":"Analyze file with AI"}</button>
        <p>The configured AI provider receives this screened diff.</p>
        {notes[file.path] && <section className="gh-review-report" aria-label="AI review notes"><h3>AI review notes</h3>
          <div className="gh-review-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img","input"]}
            components={{code({className,children}) {
              if(className!=="language-diff") return <code className={className}>{children}</code>;
              return <code>{String(children).trimEnd().split("\n").map((line,i)=><span key={i} className={line.startsWith("+")?"added":line.startsWith("-")?"removed":""}>{line}{"\n"}</span>)}</code>;
            }}}>{notes[file.path]}</ReactMarkdown></div>
          {!readOnly && file.path.endsWith(".py") && <button className="gh-secondary" onClick={()=>{
            try {
              sessionStorage.setItem("orrery:fix-context",JSON.stringify({repo,number:pr.number,path:file.path,head:snapshot.head,review:snapshot.review,finding:notes[file.path].slice(0,4000)}));
              router.push("/github/verified-fix");
            } catch {setError("Allow tab storage to open this finding in the verification workspace.");}
          }}>Verify a finding</button>}</section>}</>}
      {readOnly ? <p>Read-only review · Nothing is posted to GitHub.</p> : posted ? <a href={posted} target="_blank" rel="noreferrer">View submitted review on GitHub ↗</a> :
      <fieldset disabled={!!busy}><legend>Review decision</legend><div className="gh-decision-options">
        {(Object.keys(decisions) as Decision[]).map(choice=><label key={choice}><input type="radio" name="pr-decision" checked={event===choice} onChange={()=>setEvent(choice)}/>{decisions[choice]}</label>)}</div>
        {selfNote && <p>You authored this PR. This choice posts an author self-review comment. A formal review decision requires another reviewer.</p>}
        {event==="APPROVE" && !snapshot.complete && <p>Approval requires a complete diff. Review the hidden or remaining files on GitHub.</p>}
        <label>Your review<textarea rows={4} value={body} maxLength={10000} onChange={e=>setBody(e.target.value)}/></label>
        {githubEvent!=="APPROVE" && !body.trim() && <p>Write your feedback to enable submission and camera confirmation.</p>}
        <div className="gh-review-actions"><button className="gh-action" disabled={!canSubmit} onClick={submit}>{busy==="submit"?"Submitting…":actionLabel}</button>
        <button className="gh-secondary" disabled={!canSubmit} onClick={()=>window.dispatchEvent(new Event(openCameraGate))}>Review with camera</button></div></fieldset>}
    </>}
  </div>;
}
