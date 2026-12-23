"use client";
import { useState, useRef, useEffect } from "react";
import {
  Paintbrush,
  Play,
  Trash2,
  Save,
  Plus,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import {
  Studio,
  Output,
  call,
  failure,
  useItems,
  useLesson,
  ops,
  type Air,
  type Op,
  type Trace,
} from "@/components/studio/Studio";
import s from "@/components/studio/studio.module.css";
import toast from "react-hot-toast";

import {MemoryPicker, type RefNote} from "@/components/studio/GardenRecall";
import {CalendarExport} from "@/components/studio/CalendarExport";
import a from "@/components/studio/assist.module.css";

const recipes: {label:string; steps:Op[]}[] = [
  {label:"Email → meeting brief",steps:["clean","brief"]},
  {label:"Garden → reply draft",steps:["clean","recall","reply"]},
  {label:"Notes → action list",steps:["clean","tasks"]},
  {label:"Code → explanation",steps:["explain"]},
];
const tools = Object.keys(ops) as Op[];
type Point = { x: number; y: number };
function pos(i: number) {
  return { x: [17, 50, 83, 83, 50, 17][i], y: i < 3 ? 25 : 75 };
}
function near(p: Point, n: number) {
  return Array.from({ length: n }, (_, i) => i).findIndex(
    (i) => Math.abs(pos(i).x - p.x) < 14 && Math.abs(pos(i).y - p.y) < 17,
  );
}
export default function Canvas() {
  const guide = useLesson(3);
  const { items, status, refresh } = useItems("flow");
  const [replyTarget,target]=useState<{run:string;draft:string}>();
  const [notes,chooseNotes]=useState<RefNote[]>([]);
  const [steps, set] = useState<Op[]>([]);
  const hasAI=steps.some(op=>op==="explain"||op==="reply");
  const [input, write] = useState("");
  const [index, select] = useState(0);
  const [tool, pick] = useState(0);
  const [result, output] = useState<Trace>([]);
  const [consent, allow] = useState(false);
  const [busy, wait] = useState(false);
  const [path, trace] = useState<Point[]>([]);
  const [cursor, point] = useState<Point>();
  const stroke = useRef<Point[]>([]);
  const canvas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const value = sessionStorage.getItem("orbii:canvas-text");
    if (value) {
      write(value);
      const source=new URLSearchParams(location.search).get("from");
      if(source==="email"){
        set(["clean","brief"]);
        const stored=sessionStorage.getItem("orbii:reply-target");
        sessionStorage.removeItem("orbii:reply-target");
        if(stored)target(JSON.parse(stored));
      }
      if(source==="diff")set(["explain"]);
      sessionStorage.removeItem("orbii:canvas-text");
    }
  }, []);
  function change(next: Op[], active = 0) {
    if (busy) return;
    set(next);
    chooseNotes([]);
    select(Math.max(0, active));
    output([]);
    allow(false);
    if (next.length && input.trim()) void guide.advance(1);
  }
  function add(i: number) {
    if (steps.length >= 6) {
      toast.error("Six skills per workflow.");
      return;
    }
    if(tools[i]==="recall" && steps.includes("recall")){toast.error("Only one Garden step per workflow.");return;}
    if (["reply","explain"].includes(tools[i]) && hasAI) {
      toast.error("Only one AI step per workflow.");
      return;
    }
    change([...steps, tools[i]], steps.length);
  }
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= steps.length) return;
    const next = [...steps];
    next.splice(to, 0, ...next.splice(from, 1));
    change(next, to);
  }
  function draw(p: Point) {
    if (busy) return;
    if (stroke.current.length < 300) {
      stroke.current.push(p);
      trace([...stroke.current]);
    }
  }
  function finish() {
    const pts = stroke.current;
    stroke.current = [];
    trace([]);
    if (!pts.length || busy) return;
    const a = pts[0],
      b = pts[pts.length - 1],
      xs = pts.map((p) => p.x),
      ys = pts.map((p) => p.y);
    const first = near(a, steps.length),
      last = near(b, steps.length);
    if (first >= 0 && last >= 0 && first !== last) {
      move(first, last);
      return;
    }
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys);
    if (
      w > 10 &&
      h > 14 &&
      Math.hypot(a.x - b.x, a.y - b.y) < Math.max(w, h) * 0.55
    ) {
      add(tool);
    } else if (first >= 0) select(first);
    else toast("Close the loop to add a skill.");
  }
  function local(e: React.PointerEvent) {
    const r = canvas.current!.getBoundingClientRect();
    return {
      x: (100 * (e.clientX - r.left)) / r.width,
      y: (100 * (e.clientY - r.top)) / r.height,
    };
  }
  function air(a: Air) {
    const p = { x: a.x * 100, y: a.y * 100 };
    point(a.active ? p : undefined);
    if (a.active && a.pinching) draw(p);
    else if (a.dragCanceled) {
      stroke.current = [];
      trace([]);
    } else if (stroke.current.length) finish();
    else if (a.swipe)
      pick(
        (i) =>
          (i + (a.swipe === "left" ? -1 : 1) + tools.length) % tools.length,
      );
  }
  const runnable =
    !!input.trim() &&
    steps.length > 0 &&
    (!hasAI || consent) && (!steps.includes("recall") || notes.length>0) &&
    !busy;
  async function run() {
    if (!runnable) return;
    wait(true);
    allow(false);
    output([]);
    try {
      output(
        await call<Trace>("/run", {
          text: input,
          steps,
          allow_provider: consent,
          memories: notes,
        }),
      );
      await guide.advance(2);
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  async function save() {
    const title = window.prompt("Save this sequence without the input text");
    if (!title?.trim()) return;
    try {
      await call("/items", {
        title: title.trim(),
        steps,
        kind: "flow",
        source: "Air Canvas",
      });
      await refresh();
    } catch (e) {
      failure(e);
    }
  }
  return (
    <Studio
      id={3}
      busy={busy}
      lesson={guide}
      air={air}
      pose={(p) => {
        if (p === "thumbs_up") void run();
        else {
          stroke.current = [];
          trace([]);
        }
      }}
      hint="Swipe to choose a skill. Pinch and draw a loop, then release to pointing. Drag between nodes to reorder. Thumb runs."
    >
      <section data-coach="recipe" data-has-steps={!!steps.length} data-missing-notes={steps.includes("recall")&&!notes.length} className={a.recipes}>
        <h3>Start with a recipe</h3>
        <p>Choose a sequence to replace the current steps. Bring a message from Email Triage, a screened diff from GitHub or a note from your Garden.</p>
        <div className={a.row} style={{marginTop:12,justifyContent:"flex-start"}}>
          {recipes.map(r=><button key={r.label} disabled={busy} onClick={()=>change(r.steps)}>{r.label}</button>)}
        </div>
      </section>
      <div className={s.grid}>
        <section className={s.card}>
          <h2>Build a workflow</h2>
          <div className={s.row}>
            {tools.map((op, i) => (
              <button
                key={op}
                disabled={busy}
                aria-pressed={tool === i}
                onClick={() => pick(i)}
              >
                {ops[op]}
              </button>
            ))}
          </div>
          <div
            className={s.board}
            ref={canvas}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              draw(local(e));
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                draw(local(e));
            }}
            onPointerUp={finish}
            onPointerCancel={() => {
              stroke.current = [];
              trace([]);
            }}
          >
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline
                points={steps
                  .map((_, i) => pos(i).x + "," + pos(i).y)
                  .join(" ")}
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={path.map((p) => p.x + "," + p.y).join(" ")}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {path.length > 0 && (
              <div aria-hidden="true" className={s.paintTip}
                style={{left:path[path.length-1].x+"%",top:path[path.length-1].y+"%"}}>
                <Paintbrush />
              </div>
            )}
            {!steps.length && !path.length && (
              <div className={s.placeholder}>
                <b>Draw a loop to add {ops[tools[tool]]}</b>
                <p>Use your hand or mouse, or press Add below.</p>
              </div>
            )}
            {steps.map((op, i) => (
              <div
                key={i + op}
                className={s.node}
                data-current={i === index}
                style={{ left: pos(i).x + "%", top: pos(i).y + "%" }}
              >
                <span>{i + 1}</span>
                {ops[op]}
              </div>
            ))}
            {cursor && (
              <i
                className={s.cursor}
                style={{ left: cursor.x + "%", top: cursor.y + "%" }}
              />
            )}
          </div>
          <div className={s.row}>
            <button
              data-guide="1"
              className={s.dark}
              disabled={busy || steps.length === 6}
              onClick={() => add(tool)}
            >
              <Plus />
              Add {ops[tools[tool]]}
            </button>
            <button disabled={busy || !steps.length} onClick={save}>
              <Save />
              Save flow
            </button>
          </div>
          <p>Nodes run in number order. Drag one onto another to move it.</p>
          {!!steps.length && (
            <div className={s.row}>
              <select
                aria-label="Selected step"
                value={index}
                onChange={(e) => select(+e.target.value)}
              >
                {steps.map((op, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {ops[op]}
                  </option>
                ))}
              </select>
              <button
                aria-label="Move earlier"
                onClick={() => move(index, index - 1)}
                disabled={!index || busy}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Move later"
                onClick={() => move(index, index + 1)}
                disabled={index === steps.length - 1 || busy}
              >
                <ChevronRight />
              </button>
              <button
                aria-label="Remove selected step"
                disabled={busy}
                onClick={() => change(steps.filter((_, i) => i !== index))}
              >
                <X />
              </button>
            </div>
          )}
        </section>
        <section className={s.card}>
          <h2>Input & results</h2>
          <textarea
            data-guide="0"
            disabled={busy}
            maxLength={12000}
            placeholder="Paste notes or open a memory from your garden…"
            value={input}
            onChange={(e) => {
              write(e.target.value);
              chooseNotes([]);
              output([]);
              allow(false);
              if (e.target.value.trim()) void guide.advance(0);
            }}
          />
          {steps.includes("recall") && <MemoryPicker text={input} selected={notes} disabled={busy}
            select={next=>{chooseNotes(next);allow(false);output([])}}/>}
          {hasAI && (
            <label>
              <input
                disabled={busy}
                type="checkbox"
                data-coach="consent" checked={consent}
                onChange={(e) => allow(e.target.checked)}
              />{" "}
              Share the text entering this AI step with my configured provider
              for this run, including any preceding Garden excerpts. Review the draft before using it.
            </label>
          )}
          <button
            data-guide="2"
            className={s.dark}
            disabled={!runnable}
            onClick={run}
          >
            <Play />
            {busy ? "Running…" : "Run workflow"}
          </button>
          {result.map((r, i) => (
            <details key={i}>
              <summary>
                {i + 1}. {ops[r.step]}
              </summary>
              <pre>{r.text}</pre>
            </details>
          ))}
          {replyTarget && result.at(-1)?.step==="reply" && <button className={s.dark} onClick={()=>{
            sessionStorage.setItem("orbii:reply-review",JSON.stringify({...replyTarget,text:result.at(-1)?.text}));
            window.location.assign("/email-triage");
          }}>Edit reply in Email Triage ↗</button>}
          {!!result.length && <div data-coach="output">{result.some(r=>r.step==="brief") &&
            <CalendarExport text={result.find(r=>r.step==="brief")!.text}/>}</div>}
          {!!result.length && (
            <Output text={result[result.length - 1].text} source="Air Canvas" />
          )}
        </section>
      </div>
      <section className={s.card}>
        <h2>Saved workflows</h2>
        {status ||
          (!items.length && (
            <p>Save a sequence to run it on another document.</p>
          ))}
        {items.map((f) => (
          <div key={f.id} className={s.row}>
            <button disabled={busy} onClick={() => change(f.steps)}>
              {f.title}
            </button>
            <p>{f.steps.map((k) => ops[k]).join(" → ")}</p>
            <button
              aria-label={"Delete " + f.title}
              onClick={async () => {
                if (confirm("Delete this saved workflow?"))
                  try {
                    await call(
                      "/items/" + f.id + "?version=" + f.version,
                      undefined,
                      "DELETE",
                    );
                    await refresh();
                  } catch (e) {
                    failure(e);
                  }
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </section>
    </Studio>
  );
}
