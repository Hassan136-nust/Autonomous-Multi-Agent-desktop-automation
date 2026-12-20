import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles, Check } from "lucide-react";
import styles from "./swarm.module.css";
import { AgentTools } from "./AgentTools";

// Order matches the workflow event indices and the four-by-two character sheet.
export const SWARM_NODES = [
  { label: "Supervisor", action: "Coordinating", role: "I assign work to the team and step in when a task needs another try." },
  { label: "Planner", action: "Planning", role: "I turn your goal into steps you can edit and flag the risky ones." },
  { label: "Research", action: "Searching", role: "I look through project files and search for information the team needs." },
  { label: "Coding", action: "Coding", role: "I prepare changes in a separate workspace so your originals stay untouched." },
  { label: "Testing", action: "Testing", role: "I run the allowed checks and send failures back to Coding." },
  { label: "Security", action: "Reviewing", role: "I review proposed changes and flag actions that need your approval." },
  { label: "Execution", action: "Applying", role: "I carry out approved actions and apply the changes you accepted." },
  { label: "Verification", action: "Verifying", role: "I compare the result with your goal and report what worked." },
];

type Handoff = { from: number; to: number; message: string };
type CrewProps = {
  active: number;
  working: boolean;
  paused: boolean;
  finished: boolean;
  visited: number[];
  edge: Handoff | null;
  trace: Handoff[];
  status?: string;
  step?: number;
  total?: number;
};

function Portrait({ index }: { index: number }) {
  return <span aria-hidden="true" className={styles.portrait}
    style={{ backgroundPosition: `${(index % 4) * 100 / 3}% ${index < 4 ? 0 : 100}%` }} />;
}

export function AgentCrew({ active, working, paused, finished, visited, edge, trace, status, step, total }: CrewProps) {
  const running = working && !paused && !finished;
  const live = paused ? 5 : running ? active : -1;
  const [inspection, setInspection] = useState<{ index: number; live: number } | null>(null);
  const selected = inspection?.live === live ? inspection.index : Math.max(0, live);
  const select = (index: number) => setInspection({ index, live });
  const agent = SWARM_NODES[selected];
  const count = SWARM_NODES.length;
  const caption = paused ? "Approval needed" : finished ? "Run complete"
    : running ? "In progress" : step && total ? `Step ${step} of ${total}`
    : status?.replaceAll("_", " ") || "Ready for a goal";

  return (
    <section className={styles.crew} aria-label="Agent team">
      <header className={styles.header}>
        <h2><Sparkles size={20} aria-hidden="true" /> Agent crew</h2>
        <span className={styles.status} role="status" data-live={running} data-paused={paused}>{caption}</span>
      </header>
      <div className={styles.lineup}>
        <div className={styles.orbit} aria-hidden="true">
          <i /><i /><i />
        </div>
        {SWARM_NODES.map((node, index) => {
          const current = index === live;
          const done = !current && visited.includes(index);
          return (
            <button key={node.label} type="button" className={styles.agent}
              data-agent={index}
              data-slot={(index - selected + count) % count}
              data-working={current && running} aria-pressed={selected === index}
              onClick={() => select(index)}>
              {current && <span className={styles.bubble}>{paused ? "Your turn" : node.action}</span>}
              <span className={styles.figure}>
                <Portrait index={index} />
                {current && running && <AgentTools index={index} />}
                {done && <span className={styles.check} aria-label="Visited"><Check size={13} strokeWidth={3} /></span>}
              </span>
              <span className={styles.name}>{node.label}</span>
            </button>
          );
        })}
      </div>
      <div className={styles.panel}>
        <div className={styles.profile}>
          <div className={styles.mini}><Portrait index={selected} /></div>
          <div aria-live="polite"><strong>{agent.label}</strong><p>{agent.role}</p></div>
          <div className={styles.controls}>
            <button type="button" aria-label="Previous agent" onClick={() => select((selected + count - 1) % count)}><ChevronLeft size={16} /></button>
            <button type="button" aria-label="Next agent" onClick={() => select((selected + 1) % count)}><ChevronRight size={16} /></button>
          </div>
        </div>
        {edge && <div className={styles.update} role="status">
          <strong>{SWARM_NODES[edge.from]?.label} <ArrowRight size={14} /> {SWARM_NODES[edge.to]?.label}</strong>
          {edge.message}
        </div>}
        {trace.length > 0 && <details className={styles.history}>
          <summary>Handoff history</summary>
          {trace.map((item, i) => <p key={i}>
            <b>{SWARM_NODES[item.from]?.label} → {SWARM_NODES[item.to]?.label}</b> {item.message}
          </p>)}
        </details>}
      </div>
    </section>
  );
}
