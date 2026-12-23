"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, MousePointer2 } from "lucide-react";
import {
  Studio,
  Mascot,
  pages,
  lessons,
  useItems,
} from "@/components/studio/Studio";
import a from "@/components/studio/assist.module.css";
import s from "@/components/studio/studio.module.css";

const routes = [0, 2, 3];
export default function GhostHand() {
  const { items, status } = useItems("lesson");
  const [active, select] = useState(0);
  const router = useRouter();
  function start() {
    router.push(pages[routes[active]][1] + "?guide=1");
  }
  return (
    <Studio
      id={1}
      air={(a) => {
        if (a.swipe) select((i) => (i + (a.swipe === "right" ? 1 : 2)) % 3);
      }}
      pose={(p) => {
        if (p === "thumbs_up") start();
      }}
      hint="Swipe to choose a lesson. Hold thumbs up to start."
    >
      <section className={a.coach}>
        <div className={a.caption}><span className={a.guide} aria-hidden/><div>
          <h3>Guide me while I work</h3>
          <p>Open a page with live guidance. Ghost Hand checks which controls are ready and points to the next step. Your text stays out of these checks.</p>
        </div></div>
        <div className={a.row} style={{marginTop:14,justifyContent:"flex-start"}}>
          {["Workflows","GitHub","Meeting prep","Magic Lens","Memory Garden","Air Canvas"].map(label=>
            <button key={label} onClick={()=>router.push("/"+label.toLowerCase().replace(" ","-")+"?coach=1")}>{label} ↗</button>)}
        </div>
      </section>
      <div className={s.row}>
        <h2>Choose a lesson</h2>
        {status || (
          <p>{new Set(items.map((item) => item.title)).size} of 3 completed</p>
        )}
      </div>
      <div className={s.lessons}>
        {routes.map((id, i) => (
          <button
            key={id}
            aria-pressed={i === active}
            onClick={() => select(i)}
          >
            <Mascot id={id} />
            <strong>{pages[id][0]}</strong>
            {items.some((item) => item.title === pages[id][0]) ? (
              <small>
                <CheckCircle2 />
                Completed
              </small>
            ) : (
              <small>3 guided steps</small>
            )}
          </button>
        ))}
      </div>
      <section className={s.card}>
        <h2>
          <MousePointer2 /> {pages[routes[active]][0]}
        </h2>
        <p>
          Follow the purple pointer inside Orbii. It moves when you finish each
          task.
        </p>
        <ol>
          {lessons[routes[active]].map((step, i) => (
            <li key={step}>
              {i + 1}. {step}
            </li>
          ))}
        </ol>
        <button className={s.dark} onClick={start}>
          Start lesson <ArrowRight />
        </button>
      </section>
    </Studio>
  );
}
