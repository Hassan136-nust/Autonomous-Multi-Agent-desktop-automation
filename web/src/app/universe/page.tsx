"use client";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import {
  Orbit,
  RefreshCw,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Download,
  Scan,
  Stars,
  ArrowUpRight,
  Radio,
  ArrowRight,
  RotateCcw,
  Activity,
  Layers,
  FileCode2,
} from "lucide-react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import {
  AgentUniverse3D,
  UNIVERSE_AGENTS as crew,
  type BlastRadiusData,
} from "@/components/universe/AgentUniverse3D";
import { AgentTools } from "../workflows/AgentTools";
import { useMission } from "./useMission";
import s from "./universe.module.css";

function Portrait({
  index,
  working = false,
}: {
  index: number;
  working?: boolean;
}) {
  return (
    <span
      className={s.avatar}
      aria-hidden
      style={{
        backgroundPosition: `${((index % 4) * 100) / 3}% ${index < 4 ? 0 : 100}%`,
      }}
    >
      {working && <AgentTools index={index} />}
    </span>
  );
}
type NodeInfo = BlastRadiusData["nodes"][number];
const isDecision = (t: string) =>
  /risk|approval|reject|fail|blocked|conflict|clarification/.test(t);
export default function UniversePage() {
  const m = useMission();
  const [goal, write] = useState(""),
    [agent, pick] = useState<number | null>(null);
  const [view, show] = useState<"orbit" | "list">("orbit");
  const [webgl, enable3D] = useState(false);
  const [motion, move] = useState(true),
    [impact, map] = useState(false);
  const [node, inspect] = useState<NodeInfo | null>(null);
  const [cursor, seek] = useState<number | null>(null),
    [playing, play] = useState(false),
    [speed, rate] = useState(1);
  const [filter, filterBy] = useState("all"),
    [query, search] = useState("");
  const { frames, data, id } = m;
  const run = data?.run,
    result = run?.artifacts?.react_output;
  const count = frames.length;
  const pos = Math.min(cursor ?? count - 1, count - 1);
  const event = frames[pos];
  const selected = agent ?? event?.to ?? 0;
  const actor = crew[selected];
  const decision = run?.status === "awaiting_approval";
  const risk =
    run?.pending_approval?.risk_score ??
    frames.findLast((f) => f.score != null)?.score;
  const files = data?.files;
  const actions = frames.filter((f) => isDecision(f.type));
  const handoffs = frames.filter(
    (f) => f.type === "agent.handoff" || f.type === "message.sent",
  );
  const matches = frames
    .map((f, i) => ({ ...f, i }))
    .filter(
      (f) =>
        (filter === "all" ||
          (filter === "agent" && (f.from === selected || f.to === selected)) ||
          (filter === "decisions" && isDecision(f.type))) &&
        (
          f.title +
          " " +
          f.message +
          " " +
          crew[f.from].label +
          " " +
          crew[f.to].label
        )
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  const routes = useMemo(() => {
    if (!files?.length) return null;
    const nodes = files.map((file, i) => {
      const a = (2 * Math.PI * i) / files.length;
      return {
        name: file.relative_path,
        id: String(i),
        type: "Staged file",
        color: "#ffd778",
        radius: 0.5,
        position: [Math.cos(a) * 5, 2 + Math.sin(a) * 3, 1] as [
          number,
          number,
          number,
        ],
        risk_score: risk ?? 0,
      };
    });
    return {
      nodes,
      target: "Staged files",
      risk_level: "",
      risk_score: risk ?? 0,
      total_impacted_nodes: nodes.length,
      edges: [],
      primary_color: "#a9fff1",
      volumetric_radius: 3.8,
    };
  }, [files, risk]);
  useEffect(() => {
    move(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    const gl = document.createElement("canvas").getContext("webgl2");
    enable3D(!!gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    if (!gl || matchMedia("(max-width: 620px)").matches) show("list");
  }, []);
  useEffect(() => {
    seek(null);
    play(false);
    pick(null);
    map(false);
    inspect(null);
    filterBy("all");
    search("");
  }, [id]);
  useEffect(() => {
    if (!playing) return;
    if (pos >= count - 1) {
      play(false);
      return;
    }
    const t = setTimeout(() => seek(pos + 1), 1500 / speed);
    return () => clearTimeout(t);
  }, [pos, count, playing, speed]);
  const select = (i: number) => {
    pick(i);
    inspect(null);
  };
  function jump(n: number | null) {
    seek(n);
    if (filter !== "agent" || n === null) pick(null);
    play(false);
  }
  function report() {
    const text = [
      "# Orbii run",
      run?.goal,
      id,
      run?.status,
      result?.output || result?.error,
      "## Event history",
      ...frames.map((f) =>
        [
          f.time,
          f.title,
          crew[f.from].label + " → " + crew[f.to].label,
          f.message,
          f.score != null ? "Risk " + f.score + "/100" : "",
        ].join(" · "),
      ),
      "## Staged files",
      ...(files?.map((f) => f.relative_path) || []),
    ]
      .filter(Boolean)
      .join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    a.download = "orbii-" + id.slice(0, 8) + ".md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <main className={s.page} data-motion={motion}>
      <HoverSidebar />
      <div className={s.shell}>
        <header className={s.head}>
          <div>
            <h1>
              Agent <em>Universe</em>
            </h1>
            <p>Follow a task from the first handoff to the final answer.</p>
          </div>
          <div className={s.row}>
            <span className={s.signal} data-on={m.connected}>
              <Radio />
              {m.connected ? "Live updates" : "Waiting for updates"}
            </span>
            <button
              onClick={m.refresh}
              disabled={m.loading}
              aria-label="Refresh runs"
            >
              <RefreshCw />
            </button>
            <button onClick={report} disabled={!run}>
              <Download />
              Save report
            </button>
          </div>
        </header>
        <form
          className={s.launch}
          onSubmit={(e) => {
            e.preventDefault();
            if (goal.trim()) void m.start(goal);
          }}
        >
          <Stars />
          <input
            aria-label="New task"
            placeholder="Give the crew a task, like drafting a meeting agenda…"
            value={goal}
            disabled={m.launching}
            onChange={(e) => write(e.target.value)}
          />
          <button className={s.primary} disabled={!goal.trim() || m.launching}>
            {m.launching ? "Working…" : "Run task"}
            <ArrowUpRight />
          </button>
        </form>
        {m.error && (
          <p role="alert" className={s.alert}>
            {m.error}
          </p>
        )}
        <div className={s.grid}>
          <section className={s.sky}>
            <div className={s.bar}>
              <div className={s.row}>
                <button
                  disabled={!webgl}
                  aria-pressed={view === "orbit"}
                  onClick={() => show("orbit")}
                >
                  <Orbit />
                  3D orbit
                </button>
                <button
                  aria-pressed={view === "list"}
                  onClick={() => show("list")}
                >
                  <Layers />
                  Crew list
                </button>
              </div>
              <div className={s.row}>
                <button
                  onClick={() => move(!motion)}
                  aria-pressed={!motion}
                  title="Toggle motion"
                >
                  {motion ? <Pause /> : <Play />}Motion
                </button>
                {view === "orbit" && (
                  <button
                    title="Reset camera"
                    aria-label="Reset camera"
                    onClick={() =>
                      window.dispatchEvent(new Event("orbii:reset-view"))
                    }
                  >
                    <Scan />
                  </button>
                )}
              </div>
            </div>
            {view === "orbit" && webgl ? (
              <div className={s.stage}>
                <i className={s.planet} />
                <AgentUniverse3D
                  activeAgentIdx={event?.to ?? -1}
                  selectedAgentIdx={selected}
                  onSelectAgent={pick}
                  activeHandoff={
                    event && event.from !== event.to ? event : null
                  }
                  latestEventType={event?.type}
                  reducedMotion={!motion}
                  blastRadius={routes}
                  showBlastRadius={impact}
                  onSelectBlastNode={inspect}
                />
              </div>
            ) : (
              <div className={s.gallery}>
                {crew.map((a, i) => (
                  <button
                    key={i}
                    onClick={() => select(i)}
                    aria-pressed={selected === i}
                  >
                    <Portrait
                      index={i}
                      working={
                        motion && event?.to === i && (playing || m.launching)
                      }
                    />
                    {a.label}
                    <small>
                      {frames.filter((f) => f.to === i || f.from === i).length}{" "}
                      events
                    </small>
                  </button>
                ))}
              </div>
            )}
            <div className={s.foot}>
              <span>
                {view === "orbit"
                  ? "Drag to orbit · Scroll to zoom · Double-click to focus"
                  : "Select a character to inspect their activity"}
              </span>
              {routes && view === "orbit" && (
                <button
                  aria-pressed={impact}
                  onClick={() => {
                    map(!impact);
                    inspect(null);
                  }}
                >
                  <FileCode2 />
                  File map
                </button>
              )}
            </div>
          </section>
          <aside className={s.card}>
            <div className={s.bar}>
              <h2>Crew spotlight</h2>
              <button
                disabled={agent === null}
                onClick={() => {
                  pick(null);
                  inspect(null);
                }}
              >
                Follow run
              </button>
            </div>
            <div
              className={s.portrait}
              style={{
                background: `radial-gradient(ellipse at 50% 90%,${actor.color}99, ${actor.color}25)`,
              }}
            >
              <button
                aria-label="Previous agent"
                onClick={() => select((selected + 7) % 8)}
              >
                <ChevronLeft />
              </button>
              <div key={selected}>
                <Portrait
                  index={selected}
                  working={
                    motion && (playing || m.launching) && event?.to === selected
                  }
                />
              </div>
              <button
                aria-label="Next agent"
                onClick={() => select((selected + 1) % 8)}
              >
                <ChevronRight />
              </button>
            </div>
            <h3>{actor.label}</h3>
            <p>{actor.role}</p>
            <div className={s.picker}>
              {crew.map((a, i) => (
                <button
                  aria-label={a.label}
                  title={a.label}
                  key={i}
                  onClick={() => select(i)}
                  aria-pressed={selected === i}
                >
                  <Portrait index={i} />
                </button>
              ))}
            </div>
            <div className={s.note}>
              {node && impact ? (
                <>
                  <b>Staged file</b>
                  <p>{node.name}</p>
                </>
              ) : (
                <>
                  <b>{actor.label} in this run</b>
                  <p>
                    {frames
                      .slice(0, pos + 1)
                      .findLast((f) => f.to === selected || f.from === selected)
                      ?.message || "No message from this agent yet."}
                  </p>
                  <button
                    disabled={!count}
                    onClick={() => {
                      pick(selected);
                      filterBy("agent");
                      search("");
                      document
                        .getElementById("events")
                        ?.scrollIntoView({ block: "center" });
                    }}
                  >
                    See activity <ArrowRight />
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
        <section className={s.card}>
          <div className={s.bar}>
            <h2>
              <Activity />
              Run replay
            </h2>
            <select
              aria-label="Choose workflow"
              value={id}
              disabled={m.launching || !m.runs.length}
              onChange={(e) => m.select(e.target.value)}
            >
              {!m.runs.length && <option value="">No saved runs</option>}
              {m.runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.goal.slice(0, 85)} · {r.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </div>
          {!id ? (
            <p>
              Run a task above or open <Link href="/workflows">Workflows</Link>.
              Your recorded handoffs will appear here.
            </p>
          ) : (
            <>
              <div className={s.summary}>
                <div>
                  <small>Current status</small>
                  <b>
                    {m.launching
                      ? "Running"
                      : run?.status.replaceAll("_", " ") || "Loading…"}
                  </b>
                </div>
                <div>
                  <small>Handoffs</small>
                  <b>{handoffs.length}</b>
                </div>
                <div>
                  <small>Last risk check</small>
                  <b>{risk == null ? "Not recorded" : risk + " / 100"}</b>
                </div>
                <div>
                  <small>Staged files</small>
                  <b>{files?.length ?? "Unavailable"}</b>
                </div>
              </div>
              {decision && (
                <div className={s.alert}>
                  {run.pending_approval?.description ||
                    "Your decision is needed."}{" "}
                  <Link href={"/workflows?resume=" + id}>Review request →</Link>
                </div>
              )}
              {event ? (
                <>
                  <div className={s.player}>
                    <button
                      aria-label="Replay from start"
                      onClick={() => jump(0)}
                    >
                      <RotateCcw />
                    </button>
                    <button
                      aria-label="Previous event"
                      disabled={pos <= 0}
                      onClick={() => jump(pos - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    <button
                      className={s.primary}
                      disabled={count < 2}
                      onClick={() => {
                        if (!playing && pos === count - 1) seek(0);
                        pick(null);
                        play(!playing);
                      }}
                    >
                      {playing ? <Pause /> : <Play />}
                      {playing ? "Pause" : "Play"}
                    </button>
                    <button
                      aria-label="Next event"
                      disabled={pos === count - 1}
                      onClick={() => jump(pos + 1)}
                    >
                      <ChevronRight />
                    </button>
                    <input
                      aria-label="Replay position"
                      type="range"
                      min={0}
                      max={count - 1}
                      value={pos}
                      onChange={(e) => jump(Number(e.target.value))}
                    />
                    <small>
                      {pos + 1} / {count}
                    </small>
                    <button onClick={() => rate(speed === 1 ? 2 : 1)}>
                      {speed}×
                    </button>
                    <button
                      aria-pressed={cursor === null}
                      onClick={() => jump(null)}
                    >
                      Latest
                    </button>
                  </div>
                  <div className={s.row}>
                    <b>
                      {event.from !== event.to
                        ? crew[event.from].label + " → "
                        : ""}
                      {crew[event.to].label}
                    </b>{" "}
                    {event.message || event.title}
                  </div>
                </>
              ) : (
                <p>
                  {m.loading
                    ? "Loading run…"
                    : "No events recorded for this run."}
                </p>
              )}
              {result && (result.output || result.error) && (
                <details open>
                  <summary>Task {result.error ? "error" : "answer"}</summary>
                  <div className={s.answer}>
                    <ReactMarkdown skipHtml disallowedElements={["img"]}>
                      {result.error || result.output}
                    </ReactMarkdown>
                  </div>
                </details>
              )}
              {files?.map((f) => (
                <details key={f.relative_path}>
                  <summary>Review staged changes · {f.relative_path}</summary>
                  <pre>{f.diff}</pre>
                </details>
              ))}
              <Link href={"/workflows?resume=" + encodeURIComponent(id)}>
                Open this run in Workflows ↗
              </Link>
            </>
          )}
        </section>
        {!!count && (
          <section className={s.card} id="events">
            <div className={s.bar}>
              <h2>Event history</h2>
              <input
                type="search"
                placeholder="Find an event or file"
                aria-label="Search events"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <div className={s.row}>
              {["all", "agent", "decisions"].map((v, i) => (
                <button
                  key={v}
                  aria-pressed={filter === v}
                  onClick={() => filterBy(v)}
                >
                  {
                    [
                      "All events",
                      actor.label,
                      "Decisions & risks (" + actions.length + ")",
                    ][i]
                  }
                </button>
              ))}
            </div>
            <div className={s.timeline} data-lenis-prevent>
              {matches.map((f) => (
                <button
                  key={f.id}
                  onClick={() => jump(f.i)}
                  aria-pressed={pos === f.i}
                >
                  <Portrait index={f.to} />
                  <span>
                    <b>
                      {crew[f.to].label} · {f.title}
                    </b>
                    <p>{f.message}</p>
                  </span>
                  <small>
                    {f.time ? new Date(f.time).toLocaleTimeString() : ""}
                  </small>
                </button>
              ))}
              {!matches.length && (
                <p>No matching events. Try a different filter.</p>
              )}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
