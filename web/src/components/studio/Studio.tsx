"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import {
  Camera,
  CameraOff,
  MousePointer2,
  X,
  ArrowRight,
  Download,
} from "lucide-react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import {
  MediaPipeHandTracker,
  type AirCursorState,
} from "@/components/gestures/MediaPipeHandTracker";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import s from "./studio.module.css";

export const pages = [
  [
    "Magic Lens",
    "/magic-lens",
    "Capture a region, read the text and put it to work.",
  ],
  [
    "Ghost Hand",
    "/ghost-hand",
    "Follow a little guide through real tasks in Orbii.",
  ],
  [
    "Memory Garden",
    "/memory-garden",
    "Keep useful knowledge growing with every reuse.",
  ],
  [
    "Air Canvas",
    "/air-canvas",
    "Connect skills and run them on your own text.",
  ],
];
export const lessons: Record<number, string[]> = {
  0: [
    "Capture a window or upload a screenshot.",
    "Select the text and press Read selection.",
    "Check the text, then run a summary.",
  ],
  2: [
    "Choose New memory.",
    "Enter a title and a note, then plant it.",
    "Send the saved note to Air Canvas.",
  ],
  3: [
    "Enter or paste some text.",
    "Add a skill to the canvas.",
    "Run your workflow and inspect its output.",
  ],
};
export const ops = {
  clean: "Clean text",
  summary: "Summarize",
  keywords: "Keywords",
  tasks: "Find tasks",
  outline: "Outline",
  explain: "AI explain",
  recall: "Garden notes",
  brief: "Meeting brief",
  reply: "AI reply draft",
};
export type Op = keyof typeof ops;
export type Item = {
  kind: "memory" | "flow" | "lesson";
  id: string;
  title: string;
  text: string;
  source: string;
  steps: Op[];
  version: number;
  uses: number;
  created: string;
};
export type Trace = { step: Op; text: string }[];
export type Air = AirCursorState;
export const api = "/api/v1/studio";
export async function call<T>(
  route: string,
  body?: unknown,
  method = body ? "POST" : "GET",
) {
  try {
    return await apiFetch<T>(api + route, {
      method,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch (e) {
    let msg = "Can't reach Orbii. Check your connection and retry.";
    if (e instanceof Error)
      try {
        const detail = JSON.parse(e.message).detail;
        msg =
          typeof detail === "string"
            ? detail
            : "Check the input length and selected steps.";
      } catch {}
    throw new Error(msg);
  }
}
export function failure(e: unknown) {
  toast.error(e instanceof Error ? e.message : "Please try again.");
}
export function useItems(kind: Item["kind"]) {
  const [items, set] = useState<Item[]>([]);
  const [loading, busy] = useState(true);
  const [error, fail] = useState("");
  const serial = useRef(0);
  async function refresh() {
    const id = ++serial.current;
    busy(true);
    fail("");
    try {
      const list = await call<Item[]>("/items?kind=" + kind);
      if (id === serial.current) set(list);
    } catch (e) {
      if (id === serial.current) fail((e as Error).message);
    } finally {
      if (id === serial.current) busy(false);
    }
  }
  useEffect(() => {
    void refresh();
    return () => {
      serial.current++;
    };
  }, [kind]);
  return {
    items,
    refresh,
    status: error ? (
      <button onClick={refresh}>{error} Retry</button>
    ) : loading ? (
      <p>Opening your collection…</p>
    ) : null,
  };
}

export function useLesson(id: number) {
  const [step, set] = useState(-1);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("guide") === "1") set(0);
  }, []);
  const saving = useRef(false);
  async function advance(n: number) {
    if (step !== n || saving.current) return;
    if (n + 1 === lessons[id].length) {
      saving.current = true;
      try {
        await call("/items", { kind: "lesson", title: pages[id][0] });
        set(n + 1);
        toast.success("Lesson completed!");
      } catch (e) {
        failure(e);
      } finally {
        saving.current = false;
      }
    } else set(n + 1);
  }
  return { step, advance, exit: () => set(-1) };
}
export function Mascot({ id }: { id: number }) {
  return (
    <div className={s.pet} data-pet={id} aria-hidden="true">
      <span
        style={{
          backgroundPosition:
            (id % 2) * 100 + "% " + Math.floor(id / 2) * 100 + "%",
        }}
      />
      <svg viewBox="0 0 100 100" className={s.scene} focusable="false">
        {id === 2 && <>
          <ellipse cx="-10" cy="96" rx="19" ry="2.6" fill="#185941" opacity=".18"/>
          <g className={s.sprout}>
            <path d="M-10 84 Q-13 73 -7 62" stroke="#237952" strokeWidth="2" fill="none"/>
            <path d="M-11 79 Q-26 79 -25 68 Q-12 67 -11 79" fill="#339858"/>
            <path d="M-11 75 Q-8 63 4 66 Q3 76 -11 75" fill="#62b941"/>
            <g className={s.bloom}>
              {[0,72,144,216,288].map(angle=><ellipse key={angle} cx="-7" cy="56" rx="3.5" ry="5" fill="#fffaf0" transform={`rotate(${angle} -7 62)`}/>)}
              <circle cx="-7" cy="62" r="3.6" fill="#ffb22e"/>
            </g>
          </g>
          <path d="M-21 82H1L-2 94Q-10 98 -18 94Z" fill="#ce6346"/>
          <rect x="-23" y="80" width="26" height="5" rx="2" fill="#ffa676"/>
          <g className={s.pour} fill="none" strokeLinecap="round" strokeWidth="1.45">
            <path d="M45 76 Q14 47 -15 79" stroke="#218ec9"/>
            <path d="M45 76 Q19 53 -7 79" stroke="#efffff"/>
            <path d="M45 76 Q17 40 -21 76" stroke="#56baf1"/>
          </g>
        </>}
        {id === 3 && <g strokeLinecap="round" fill="none">
          <path d="M-19 81L-12 23L-4 81" stroke="#ac633a" strokeWidth="3"/>
          <rect x="-35" y="16" width="47" height="51" rx="4" fill="#fffaf1" stroke="#efbc88" strokeWidth="1.5"/>
          <path d="M-33 55Q-21 40 -10 51T10 49V64H-33Z" fill="#80cbb0"/>
          <circle cx="-22" cy="30" r="6" fill="#ffc553"/>
          <path className={s.ribbon} pathLength="1" d="M-27 44Q-19 31 -10 39T10 26" stroke="#ed6681" strokeWidth="4"/>
          <path d="M-36 68H14" stroke="#cd8251" strokeWidth="4"/>
          <path className={s.brush} d="M10 26l3 2" stroke="#fd92aa" strokeWidth="3"/>
        </g>}
        {id === 1 && <>
          <path className={s.spell} d="M17 25 Q-6 -3 -23 28 T-7 64" pathLength="1" fill="none" stroke="#fff" strokeWidth="1.5"/>
          <g className={s.guideStar} fill="#ffcf5a" stroke="#fff9df" strokeWidth="1.4">
            <path d="M-7 51L-4 61L6 64L-4 67L-7 77L-10 67L-20 64L-10 61Z"/>
            <circle cx="-7" cy="64" r="16" fill="none" strokeDasharray="2 4"/>
          </g>
          <path className={s.pointer} d="M-7 64L-3 84L1 78L7 85L11 81L5 74L12 73Z" stroke="white" strokeWidth="1.5" fill="#7044bc"/>
        </>}
        {id === 0 && <>
          <g transform="rotate(-9 -12 50)">
            <rect x="-33" y="25" width="40" height="52" rx="5" fill="#fff" stroke="#93c6e4" strokeWidth="1.5"/>
            <path d="M-25 36H-11M-25 43H-2M-25 50H-5M-25 57H-2M-25 64H-13" stroke="#89adde" strokeLinecap="round" strokeWidth="2.6"/>
            <rect className={s.beam} x="-35" y="32" width="44" height="3" rx="1.5" fill="#06c6ae"/>
            <path className={s.found} d="M-10 66l4 4 9-11" stroke="#128368" strokeWidth="3" fill="none" strokeLinecap="round"/>
          </g>
          <path className={s.glint} d="M9 34q2-6 9-6" stroke="white" strokeWidth="2.4" strokeLinecap="round" fill="none"/>
        </>}
      </svg>
    </div>
  );
}

export function Studio({
  id,
  children,
  air,
  pose,
  hint,
  lesson,
  busy = false,
}: {
  id: number;
  children: ReactNode;
  air?: (state: Air) => void;
  pose?: (p: "thumbs_up" | "open_palm") => void;
  hint: string;
  lesson?: ReturnType<typeof useLesson>;
  busy?: boolean;
}) {
  const [cam, setCam] = useState(false);
  const step = lesson?.step ?? -1;
  const [target, setTarget] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  }>();
  useEffect(() => {
    if (step < 0 || !lessons[id]?.[step]) return;
    const el = document.querySelector('[data-guide="' + step + '"]');
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      setTarget({ x: r.left, y: r.top, w: r.width, h: r.height });
    };
    el.scrollIntoView({ block: "nearest", behavior: "instant" });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      setTarget(undefined);
    };
  }, [step, id]);
  return (
    <main className={s.page} data-tool={id} data-working={busy}>
      <HoverSidebar />
      <div className={s.shell}>
        <nav>
          {pages.map(([name, url], i) => (
            <Link
              key={url}
              aria-current={i === id ? "page" : undefined}
              href={url}
            >
              {name}
            </Link>
          ))}
        </nav>
        <header className={s.banner}>
          <div>
            <h1>{pages[id][0]}</h1>
            <p>{pages[id][2]}</p>
            <button className={s.dark} onClick={() => setCam(!cam)}>
              {cam ? <CameraOff /> : <Camera />}
              {cam ? "Stop camera" : "Gesture mode"}
            </button>
          </div>
          <Mascot id={id} />
        </header>
        {cam && (
          <div className={s.camera}>
            <MediaPipeHandTracker
              onAirCursorUpdate={(a) => {
                if (!document.hidden && !busy) air?.(a);
              }}
              onGestureConfirmed={(p) => {
                if (!document.hidden && !busy) pose?.(p);
              }}
              renderNavigation={({
                preview,
                start,
                starting,
                ready,
                gesture,
                error,
                progress,
              }) => (
                <>
                  <div className={s.video}>{preview}</div>
                  <div>
                    {ready ? (
                      <>
                        <b>{gesture.replaceAll("_", " ")}</b>
                        <progress value={progress} max={100} />
                      </>
                    ) : (
                      <button onClick={start} disabled={starting}>
                        {starting ? "Loading…" : "Enable camera"}
                      </button>
                    )}
                    <p>{error || hint}</p>
                  </div>
                  <button
                    aria-label="Close camera"
                    onClick={() => setCam(false)}
                  >
                    <X />
                  </button>
                </>
              )}
            />
          </div>
        )}
        {step >= 0 && (
          <div className={s.coach}>
            <Mascot id={1} />
            <div>
              <b>Ghost Hand · {step === 3 ? "Complete" : step + 1 + " / 3"}</b>
              <p>
                {lessons[id][step] ||
                  "Well done! Your progress has been saved."}
              </p>
            </div>
            <button onClick={lesson?.exit} aria-label="Dismiss lesson">
              <X />
            </button>
          </div>
        )}
        {target && (
          <div
            className={s.focus}
            style={{
              left: target.x - 4,
              top: target.y - 4,
              width: target.w + 8,
              height: target.h + 8,
            }}
          >
            <MousePointer2 />
          </div>
        )}
        {children}
      </div>
    </main>
  );
}

export function Output({
  text,
  source,
}: {
  text: string;
  source: "Magic Lens" | "Air Canvas";
}) {
  const [saving, set] = useState(false);
  async function plant() {
    const title = window.prompt("Name this memory", text.trim().slice(0, 55));
    if (!title?.trim()) return;
    set(true);
    try {
      await call("/items", {
        kind: "memory",
        title: title.trim(),
        source,
        text,
      });
      toast.success("Planted in Memory Garden");
    } catch (e) {
      failure(e);
    } finally {
      set(false);
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Orbii-" + source + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  return (
    <div className={s.output}>
      <pre>{text}</pre>
      <div className={s.row}>
        <button disabled={saving} onClick={plant}>
          Plant memory
        </button>
        <button onClick={download}>
          <Download />
          Save text
        </button>
        {source === "Magic Lens" && (
          <Link
            href="/air-canvas"
            onClick={() => sessionStorage.setItem("orbii:canvas-text", text)}
          >
            Air Canvas <ArrowRight />
          </Link>
        )}
      </div>
    </div>
  );
}
