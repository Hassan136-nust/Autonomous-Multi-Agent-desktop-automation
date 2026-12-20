"use client";
import { WorkspaceAgent } from "@/components/layout/WorkspaceAgent";

import { useEffect, useState } from "react";
import { Github, GitPullRequest, Terminal, FileCode2, GitBranch, ArrowUpRight } from "lucide-react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { CameraReview, openCameraGate, requestCameraReview } from "@/components/gestures/cameraGate";
import { API_BASE_URL, apiFetch } from "@/lib/api";
import "./workspace.css";
import { scanStream } from "./scanStream";
import { PullReview } from "./PullReview";

type Account = { login: string | null; configured: boolean };
type Issue = {number: number; title: string};
type Patch = {diff: string; checks: string[]; proposal: string; head: string};
type Step = {type:"step"; agent:string; message:string};
type Source = {type:"source"; path:string; lines:string[]; total:number; head:string};
type ScanEvent = Step | Source | {type:"result"; patch:Patch} | {type:"error"; message:string};
type Pull = {url: string; number: number; branch: string};
const api = "/api/v1/github";
function message(err: unknown) {
  const raw = err instanceof Error ? err.message : "Request failed";
  try { return String(JSON.parse(raw).detail); } catch { return raw; }
}
async function pages<T>(path: string) {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const result = await apiFetch<{items:T[]; more:boolean}>(path + (path.includes("?") ? "&" : "?") + "page=" + page);
    items.push(...result.items);
    if (!result.more) return items;
  }
}
export default function GithubWorkspace() {
  const [account, setAccount] = useState<Account>();
  const [reconnect, setReconnect] = useState(false);
  useEffect(() => {
    const needed = () => setReconnect(true);
    window.addEventListener("huntr:github-reconnect", needed);
    return () => window.removeEventListener("huntr:github-reconnect", needed);
  }, []);
  const [reviewActivity, setReviewActivity] = useState("");
  const [mode,setMode] = useState<"issue"|"review">("issue");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "review") setMode("review");
  }, []);
  const [repos, setRepos] = useState<string[]>([]), [repo, setRepo] = useState("");
  const [issues, setIssues] = useState<Issue[]>([]), [issue, setIssue] = useState("");
  const [path, setPath] = useState(""), [patch, setPatch] = useState<Patch>(), [pull, setPull] = useState<Pull>();
  const [busy, setBusy] = useState(""), [error, setError] = useState("");
  const [steps,setSteps] = useState<Step[]>([]);
  const [source,setSource] = useState<Source>();
  useEffect(() => { apiFetch<Account>(api+"/status").then(setAccount).catch(e => setError(message(e))); }, []);
  useEffect(() => {
    let active = true;
    if (account?.login) pages<string>(api+"/repos").then(r => { if(active) setRepos(r); }).catch(e => {if(active)setError(message(e));});
    return () => { active = false; };
  }, [account]);
  useEffect(() => {
    let active = true;
    if (repo) pages<Issue>(api+"/issues?repo="+encodeURIComponent(repo)).then(r => {if(active)setIssues(r);}).catch(e => {if(active)setError(message(e));});
    return () => {active=false;};
  }, [repo]);
  function reset() {setPatch(undefined); setPull(undefined); setError(""); setSteps([]); setSource(undefined);}
  async function scan() {
    for await (const event of scanStream<ScanEvent>(api+"/preview/stream",{repo,issue:Number(issue),path})) {
      if (event.type === "step") setSteps(previous=>[...previous,event]);
      if (event.type === "source") setSource(event);
      if (event.type === "result") {setPatch(event.patch); return;}
    }
  }
  async function act(kind: "preview" | "publish" | "disconnect", method: "manual" | "camera_gesture" = "manual") {
    if (busy) return;
    setError(""); setBusy(kind);
    try {
      if (kind === "disconnect") {
        await apiFetch(api+"/connection",{method:"DELETE"});
        setReconnect(false);
        setAccount(a=>a && {...a,login:null}); setRepo("");setIssue("");setPath("");setRepos([]);setIssues([]);reset();
      } else if(kind === "preview") {
        reset();
        await scan();
      } else if(patch) {

        setPull(await apiFetch<Pull>(api+"/publish",{method:"POST",body:JSON.stringify({proposal:patch.proposal,approval_method:method})}));
      }
    } catch(e) {setError(message(e));} finally {setBusy("");}
  }
  useEffect(() => {
    if (!patch || busy || pull || mode!=="issue") return;
    const lifetime = new AbortController();
    const review: CameraReview = {
      label: repo + " #" + issue + " · " + (source?.path || path),
      signal: lifetime.signal,
      decide(gesture) {
        if (lifetime.signal.aborted) return;
        lifetime.abort();
        if (gesture === "thumbs_up") void act("publish", "camera_gesture");
        else {reset(); setError("Review dismissed. Prepare a new patch to continue.");}
      },
    };
    const provide = (e: Event) => (e as CustomEvent<(review: CameraReview) => void>).detail(review);
    window.addEventListener(requestCameraReview, provide, {signal:lifetime.signal});
    return () => lifetime.abort();
  }, [patch, busy, pull, repo, issue, source, path, mode]);
  return <main className="gh-work"><HoverSidebar/><div className="gh-shell">
    <header className="gh-hero"><WorkspaceAgent role="github" activity={
      busy === "preview" ? "Preparing patch" : busy === "publish" ? "Opening draft PR"
        : mode === "review" ? reviewActivity : ""
    }/>
      <div className="gh-intro"><small>Orbii &nbsp; / &nbsp; DEVELOPER TOOLS</small><h1>GitHub workspace</h1>
      <p>Prepare a fix for an issue or review a teammate’s pull request.</p></div></header>
    <section className="gh-account"><div className="gh-avatar"><Github size={23}/></div><div><strong>{account?.login ? "@"+account.login : "GitHub connection"}</strong>
      <p>{reconnect ? "You’re signed in to Orbii. Reconnect GitHub to access your repositories." : account?.login ? "Connected · Public repositories with write access" : account?.configured ? "Authorize Orbii to work with your public repositories." : account ? "An administrator needs to configure GitHub OAuth for this instance." : error ? "Could not check GitHub. Retry the connection." : "Checking connection…"}</p></div>
      {reconnect && <a className="gh-action" href={API_BASE_URL+api+"/connect"} target="_top">Reconnect GitHub <ArrowUpRight size={16}/></a>}
      {account?.login ? <button disabled={!!busy} onClick={()=>act("disconnect")}>Disconnect</button>
        : account?.configured ? <a className="gh-action" href={API_BASE_URL+api+"/connect"} target="_top">Connect GitHub <ArrowUpRight size={16}/></a>
        : !account && error ? <button onClick={()=>window.location.reload()}>Retry</button> : account ? <a className="gh-secondary" href="#github-setup">View setup</a> : null}</section>
    {account && !account.configured && <section id="github-setup" className="gh-help"><h2>Set up GitHub OAuth</h2>
      <ol><li>Register a GitHub OAuth App with the callback URL configured in <code>GITHUB_CALLBACK_URL</code>. The local default is <code>http://localhost:8000/api/v1/github/callback</code>.</li>
      <li>Save its <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code> in <code>backend/.env</code>.</li>
      <li>Set <code>GITHUB_TOKEN_KEY</code> to a Fernet key for encrypting user tokens, then restart the API and refresh this page.</li></ol>
      <a href="https://github.com/settings/developers" target="_blank" rel="noreferrer">Open GitHub developer settings ↗</a>
    </section>}
    {account?.login ? <><nav className="gh-pr-modes" aria-label="GitHub workspace mode">
      <button disabled={!!busy} aria-pressed={mode==="issue"} onClick={()=>setMode("issue")}>Fix an issue</button>
      <button disabled={!!busy} aria-pressed={mode==="review"} onClick={()=>setMode("review")}>Review a pull request</button>
    </nav>{mode==="review" ? <><div className="gh-setup"><label>Repository<select aria-label="Repository" value={repo} onChange={e=>{setRepo(e.target.value);setIssue("");setIssues([]);setPath("");reset();}}>
      <option value="">Select repository</option>{repos.map(r=><option key={r}>{r}</option>)}</select></label></div>
      {repo && <PullReview onActivity={setReviewActivity} key={repo} repo={repo} login={account.login}/>}</> : <><div className="gh-grid"><section className="gh-setup"><h2><GitBranch size={20}/> Issue explorer</h2>
      <fieldset disabled={!account?.login || !!busy}>
        <label>Repository<select aria-label="Repository" value={repo} onChange={e=>{setRepo(e.target.value);setIssue("");setIssues([]);setPath("");reset();}}>
          <option value="">Select repository</option>{repos.map(r=><option key={r}>{r}</option>)}</select></label>
        <label>Open issue<select aria-label="Open issue" value={issue} onChange={e=>{setIssue(e.target.value);setPath("");reset();}}>
          <option value="">Select issue</option>{issues.map(i=><option key={i.number} value={i.number}>#{i.number} · {i.title}</option>)}</select></label>
        <label>Repository file (optional)<input aria-label="Repository file" placeholder="Find the file from the issue" value={path} onChange={e=>{setPath(e.target.value);reset();}}/></label>
        <p>Describe the bug and the expected result in the GitHub issue. Orbii looks for the relevant Python or JSON file. Enter a path to guide the search.</p>
        <p>For model-assisted fixes, Orbii sends the screened issue and file to the configured AI provider.</p>
        <button className="gh-action" disabled={!repo || !issue} onClick={()=>act("preview")}>{busy==="preview"?"Checking source…":"Prepare patch"}</button>
      </fieldset></section>
      <section className="gh-editor"><div className="gh-tab"><FileCode2 size={16}/>{source?.path || path || "Patch preview"}<span>{source?.head.slice(0,7)}</span></div>
        {steps.length>0 && <div className="gh-trace"><h3>Agent activity</h3><ol aria-live="polite">{steps.map((step,i)=>
          <li key={i}><strong>{step.agent}</strong> {step.message}</li>)}</ol>
          <strong role="status">{busy==="preview" ? "Scan running…" : patch ? "Ready for review" : "Scan stopped"}</strong></div>}
        {source && <details open className="gh-diff"><summary>Source file · {source.total} lines</summary>
          <div className="gh-source" aria-label="Repository source">{source.lines.map((line,i)=>
            <pre key={i}><span aria-hidden="true">{i+1}</span>{line}</pre>)}</div>
          {(source.total>80 || source.lines.some(line=>line.length===500)) && <p>Showing up to 80 lines and 500 characters per line.</p>}</details>}
        {patch ? <><div className="gh-explainer" aria-live="polite"><h2>What will change?</h2><p>{patch.checks[0]}</p>
          <div className="gh-result"><Terminal size={16}/>{patch.checks.slice(1).join(" ")}</div>
          <p>{pull ? "Your draft is ready for review on GitHub." : "This is a preview. Open a draft PR below when you’re ready to share the change."}</p></div>
          <details open className="gh-diff"><summary>View code changes</summary>
          <div className="gh-code" aria-label="Unified diff">{patch.diff.trimEnd().split("\n").map((line,i)=><pre key={i} className={line.startsWith("+")?"plus":line.startsWith("-")?"minus":""}>{line || " "}</pre>)}</div></details></>
          : !steps.length && <div className="gh-explainer" aria-live="polite"><h2>{busy==="preview" ? "Checking the file…" : "Preview your fix"}</h2>
          <p>Choose an issue and select Prepare patch. You’ll see what Orbii would change and why.</p></div>}</section></div>
    <footer><GitPullRequest/><div><strong>{pull ? "Draft pull request opened" : "Human approval"}</strong><p>{repo && issue ? repo+" · issue #"+issue : "Review the patch before publishing a branch."}</p>
      <p>Environment files and credential paths are excluded. Orbii checks the proposed file for known secret patterns.</p></div>
      {patch && !pull && <button className="gh-secondary" disabled={!!busy} onClick={()=>window.dispatchEvent(new Event(openCameraGate))}>Review with camera</button>}
      {pull ? <a className="gh-action" href={pull.url} target="_blank" rel="noreferrer">View PR #{pull.number}</a>
      : <button className="gh-action" disabled={!patch || !!busy} onClick={()=>act("publish")}>{busy==="publish"?"Publishing…":"Approve & open draft PR"}</button>}</footer>
    </>}</> : <section className="gh-sample"><div><GitPullRequest size={24}/><h2>Review before publishing</h2><p>Connect to inspect an issue fix or review changes in an open pull request.</p></div>
      <div className="gh-editor"><div className="gh-tab"><FileCode2 size={16}/>settings.json<span>Sample patch</span></div>
      <div className="gh-code"><pre>{'  {'}</pre><pre className="minus">{'-   "enabled": true,'}</pre><pre className="plus">{'+   "enabled": true'}</pre><pre>{'  }'}</pre></div></div></section>}
    {error && <p role="alert" className="gh-error">{error}</p>}
    </div></main>;
}
