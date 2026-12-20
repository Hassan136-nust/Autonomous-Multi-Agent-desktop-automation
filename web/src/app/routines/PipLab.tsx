import { useEffect, useState, useRef } from "react";
import {
  Brain,
  Camera,
  Eye,
  Lightbulb,
  Radio,
  Trash2,
  Zap,
  Download,
} from "lucide-react";
import {
  CameraReview,
  openCameraGate,
  requestCameraReview,
} from "@/components/gestures/cameraGate";
import { apiFetch } from "@/lib/api";
import { Folder, snapshot, Step, Planned, FileStamp } from "./folder";

type Rule = {
  folder: string;
  extension: string;
  words: string[];
  count: number;
  rule: [string, string, string, string] | null;
  automatic: boolean;
  conflict: boolean;
};
export type Recipe = {
  id: string;
  name: string;
  steps: Step[];
  feedback: Step[];
  brain: Rule[];
};
const locationName = (p: string) => (p === "." ? "Root" : p);
function describe(r: Rule) {
  const [op, to, pre, post] = r.rule || [];
  return (
    locationName(r.folder) +
    " / " +
    (r.words.join(" + ") || "*") +
    (r.extension || " (no extension)") +
    " → " +
    (r.conflict
      ? "Mixed rules"
      : !op
        ? "Exact replay only"
        : op +
          " to " +
          locationName(to!) +
          "/" +
          pre +
          "{name}" +
          post +
          r.extension)
  );
}
// Rebuild the target locally so approval cannot authorize a different transformation.
function authorized(step: Planned, chosen: Rule) {
  if (!chosen.automatic || !chosen.rule || !step.automatic || step.reason)
    return false;
  const [action, destination, prefix, suffix] = chosen.rule;
  const parts = step.source.split("/");
  const name = parts.pop()!;
  const dot = name.lastIndexOf(".");
  if (
    dot <= 0 ||
    action !== step.action ||
    (parts.join("/") || ".") !== chosen.folder ||
    name.slice(dot).toLowerCase() !== chosen.extension
  )
    return false;
  const stem = name.slice(0, dot);
  const words =
    stem
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .match(/\p{L}{3,}/gu)
      ?.map((w) => w.replace(/s$/, "")) ?? [];
  if (
    !chosen.words.length ||
    !chosen.words.every((word) => words.includes(word))
  )
    return false;
  const target =
    (destination === "." ? "" : destination + "/") +
    prefix +
    stem +
    suffix +
    name.slice(dot);
  return (
    target === step.target && target.toLowerCase() !== step.source.toLowerCase()
  );
}
function download(rule: Rule) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(rule)], { type: "application/json" }),
  );
  a.download = "pip-rule.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
type Props = {
  confirmBatch: () => boolean;
  recipe: Recipe;
  folder?: Folder;
  busy: boolean;
  watching: boolean;
  watch: (v: boolean) => void;
  act: (fn: () => Promise<void>) => Promise<void>;
  update: () => Promise<void>;
  execute: (steps: Planned[]) => Promise<void>;
  log: (s: string) => void;
};
type Prediction = {
  steps: Planned[];
  skipped: { path: string; reason: string }[];
  observed: string[];
  brain: Rule[];
};
const modes = ["Observe", "Suggest", "Autopilot"];
export function PipLab({
  confirmBatch,
  recipe,
  folder,
  busy,
  watching,
  watch,
  act,
  update,
  execute,
  log,
}: Props) {
  const [mode, setMode] = useState(1),
    [rule, pick] = useState("");
  const [status, say] = useState(""),
    [pending, queue] = useState<Planned[]>([]);
  const [editing, edit] = useState(-1),
    [target, setTarget] = useState("");
  const [fix, correct] = useState("");
  const [notes, note] = useState<string[]>([]);
  const [session, start] = useState<FileStamp[]>();
  const active = useRef(false);
  const outputs = useRef(new Set<string>());
  const auto = recipe.brain.filter((r) => r.automatic);
  const chosen = auto.find((r) => JSON.stringify(r) === rule);
  const url = "/api/v1/routines/" + recipe.id;
  function stop() {
    active.current = false;
    watch(false);
    start(undefined);
    queue([]);
    correct("");
    say("Watch stopped");
  }
  async function begin() {
    if (!folder || (mode === 2 && !chosen)) return;
    if (
      chosen &&
      mode === 2 &&
      !confirm(
        "Allow Pip to automatically " +
          chosen.rule![0] +
          " new matching files in " +
          folder.name +
          " while this page stays open?\n" +
          describe(chosen) +
          (chosen.rule![0] === "copy"
            ? "\nOriginals stay in place."
            : "\nThe original path will be removed after verification. Stop watching to undo before leaving this page."),
      )
    )
      return;
    if (mode !== 0 && !confirmBatch()) return;
    const initial = await snapshot(folder);
    outputs.current.clear();
    active.current = true;
    start(initial);
    watch(true);
    note([]);
    say("Watching " + folder.name + " for new files");
    log(modes[mode] + " started");
  }
  const first = pending[0];
  function decide(accept: boolean) {
    if (!first || busy || !active.current) return;
    if (!accept) {
      log("Skipped " + first.source);
      queue((p) => p.slice(1));
      correct("");
      return;
    }
    void act(async () => {
      try {
        await execute([first]);
        outputs.current.add(first.target);
        queue((p) => p.slice(1));
      } catch (e) {
        stop();
        throw e;
      }
    });
  }
  const decideRef = useRef(decide);
  useEffect(() => {
    decideRef.current = decide;
  });
  useEffect(() => {
    if (!first || busy || fix || !watching) return;
    const life = new AbortController();
    const review: CameraReview = {
      label: first.action + " · " + first.source + " → " + first.target,
      instructions: "Thumbs up applies this file. Open palm skips it.",
      signal: life.signal,
      decide(g) {
        if (life.signal.aborted) return;
        life.abort();
        decideRef.current(g === "thumbs_up");
      },
    };
    window.addEventListener(
      requestCameraReview,
      ((e: CustomEvent<(r: CameraReview) => void>) =>
        e.detail(review)) as EventListener,
      { signal: life.signal },
    );
    return () => life.abort();
  }, [first, busy, fix, watching]);
  const handlers = useRef({ act, execute, stop, busy });
  useEffect(() => {
    handlers.current = { act, execute, stop, busy };
  });
  useEffect(() => {
    if (!session || !folder || !watching) return;
    const root = folder;
    let known = session,
      previous = session,
      timer: ReturnType<typeof setTimeout>;
    const control = new AbortController();
    async function scan() {
      try {
        if (!active.current || control.signal.aborted || handlers.current.busy)
          return;
        const after = await snapshot(root);
        if (control.signal.aborted || handlers.current.busy || !active.current)
          return;
        const old = new Set(known.map((f) => f.path));
        const fresh = after.filter(
          (f) => !old.has(f.path) && !outputs.current.has(f.path),
        );
        const baseline = after.filter(
          (f) => old.has(f.path) || outputs.current.has(f.path),
        );
        for (const path of outputs.current)
          if (!after.some((f) => f.path === path)) outputs.current.delete(path);
        const result = fresh.length
          ? await apiFetch<Prediction>(url + "/predict", {
              method: "POST",
              body: JSON.stringify({ before: baseline, previous, after }),
              signal: control.signal,
            })
          : undefined;
        if (control.signal.aborted || handlers.current.busy || !active.current)
          return;
        previous = after;
        const seen = new Set(result?.observed);
        known = after.filter(
          (f) =>
            old.has(f.path) || outputs.current.has(f.path) || seen.has(f.path),
        );
        say(
          "Checked " +
            after.length +
            " files · " +
            new Date().toLocaleTimeString(),
        );
        if (!result) return;
        if (JSON.stringify(result.brain) !== JSON.stringify(recipe.brain))
          throw new Error("Memory changed. Refresh before restarting.");
        const items = result.steps.filter((s) => !s.reason);
        const messages = [
          ...result.skipped.map((s) => s.path + " · " + s.reason),
          ...result.steps.map(
            (s) => s.source + " · " + (s.reason || s.action + " → " + s.target),
          ),
        ];
        if (messages.length) note((rows) => [...messages, ...rows].slice(0, 8));
        if (mode === 0) return;
        const automatic = items.filter(
          (s) => mode === 2 && chosen && authorized(s, chosen),
        );
        if (items.length)
          queue((rows) => [
            ...rows,
            ...items.filter((s) => !automatic.includes(s)),
          ]);
        if (automatic.length)
          await handlers.current.act(async () => {
            try {
              await handlers.current.execute(automatic);
              automatic.forEach((s) => outputs.current.add(s.target));
            } catch (e) {
              handlers.current.stop();
              throw e;
            }
          });
      } catch (e) {
        if (!control.signal.aborted) {
          handlers.current.stop();
          say(
            "Watch stopped · " +
              (e instanceof Error ? e.message : "Check folder access"),
          );
        }
      } finally {
        if (!control.signal.aborted && active.current)
          timer = setTimeout(scan, 3000);
      }
    }
    timer = setTimeout(scan, 1200);
    return () => {
      control.abort();
      clearTimeout(timer);
    };
  }, [session, folder, watching, mode, chosen, url, recipe]);
  function change(previous: Step, correction: boolean, replacement?: Step) {
    if (!replacement && !confirm("Forget this example? Files stay untouched."))
      return;
    void act(async () => {
      await apiFetch(url + "/memory", {
        method: "POST",
        body: JSON.stringify({ previous, correction, replacement }),
      });
      edit(-1);
      await update();
    });
  }
  return (
    <>
      <div className="pl-watch" data-live={watching}>
        <div className="pip-row">
          <i className="pip-mini" />
          <div className="pip-grow">
            <h2>Pip Predict</h2>
            <p>
              {watching ? (
                <>
                  <Radio /> {status}
                </>
              ) : (
                status || "Teach once, then watch for new arrivals."
              )}
            </p>
          </div>
          <button
            className="pip-primary"
            disabled={busy || !folder || (!watching && mode === 2 && !chosen)}
            onClick={() => (watching ? stop() : act(begin))}
          >
            {watching ? "Stop watching" : "Watch folder"}
          </button>
        </div>
        <nav aria-label="Watch mode">
          {[Eye, Lightbulb, Zap].map((Icon, i) => (
            <button
              key={i}
              aria-pressed={mode === i}
              disabled={watching || busy}
              onClick={() => setMode(i)}
            >
              <Icon />
              {modes[i]}
            </button>
          ))}
        </nav>
        <p>
          {
            [
              "See what Pip notices without changing files.",
              "Approve each suggestion with a click or gesture.",
              "Pick one rule for new files. Other changes wait for your approval.",
            ][mode]
          }{" "}
          Keep this tab open. New files must match across two scans.
        </p>
        {mode === 2 && (
          <>
            {auto.length ? (
              <>
                <select
                  aria-label="Authorized automation rule"
                  disabled={watching || busy}
                  value={rule}
                  onChange={(e) => pick(e.target.value)}
                >
                  <option value="">Choose a copy, move or rename rule</option>
                  {auto.map((r) => (
                    <option key={describe(r)} value={JSON.stringify(r)}>
                      {describe(r)}
                    </option>
                  ))}
                </select>
                {chosen?.rule && (
                  <div className="pip-box">
                    <strong>
                      Automatic {chosen.rule[0]} · {chosen.count} examples
                    </strong>
                    <p>{describe(chosen)}</p>
                    <p>
                      {chosen.rule[0] === "copy"
                        ? "Pip keeps the original."
                        : "Pip verifies the new file before removing the original path. Stop watching to undo in this tab."}{" "}
                      Existing destinations are skipped.
                    </p>
                  </div>
                )}
                {chosen && (
                  <details>
                    <summary>Run in the desktop companion</summary>
                    <p>
                      For PDF, TXT, MD, CSV, JPG, JPEG, PNG, DOCX, XLSX and PPTX
                      files up to 32 MiB. Create both folders first. Download
                      this rule, then choose Start Pip watch from the tray.
                      Select the rule and folder there. Stop browser watching
                      first.
                    </p>
                    <button onClick={() => download(chosen)}>
                      <Download /> Download rule
                    </button>
                  </details>
                )}
              </>
            ) : (
              <small>
                Teach two similar files the same action in one recording. For
                example, move invoice-Jan.pdf and invoice-Feb.pdf into Finance,
                or rename both by adding paid- before each filename. Keep the
                original stem and extension. All examples in this folder and
                file type must agree.
              </small>
            )}
          </>
        )}
        {first && (
          <div className="pip-box">
            <strong>
              {pending.length} waiting · {first.action} {first.source} →{" "}
              {first.target}
            </strong>
            <p>
              {first.evidence} · {first.support} of {first.compared} examples
              follow this pattern.
            </p>
            {fix ? (
              <>
                <input
                  aria-label="New destination"
                  value={fix}
                  onChange={(e) => correct(e.target.value)}
                />
                <button
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await apiFetch(url + "/feedback", {
                        method: "POST",
                        body: JSON.stringify({ ...first, target: fix.trim() }),
                      });
                      stop();
                      await update();
                      say(
                        "Correction saved. Use Plan from memory to review existing files.",
                      );
                    })
                  }
                >
                  Teach & stop watch
                </button>
                <button onClick={() => correct("")}>Cancel</button>
              </>
            ) : (
              <div className="pip-row">
                <button
                  disabled={busy}
                  className="pip-primary"
                  onClick={() => decide(true)}
                >
                  Apply
                </button>
                <button disabled={busy} onClick={() => decide(false)}>
                  Skip
                </button>
                <button disabled={busy} onClick={() => correct(first.target)}>
                  Correct
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    window.dispatchEvent(new Event(openCameraGate))
                  }
                >
                  <Camera /> Gesture
                </button>
              </div>
            )}
          </div>
        )}
        {notes.length > 0 && (
          <details open>
            <summary>Recent arrivals</summary>
            {notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
          </details>
        )}
      </div>
      <details className="pl-brain">
        <summary>
          <Brain /> Pip’s Brain · {recipe.brain.length} groups
        </summary>
        {recipe.brain.map((r) => (
          <div className="pl-rule" key={r.folder + "/" + r.extension}>
            <strong>{describe(r)}</strong>
            <small>
              {r.count} examples ·{" "}
              {r.automatic ? "Ready for Autopilot" : "Review required"}
            </small>
          </div>
        ))}
        <p>
          Corrections override matching sources. Editing memory leaves your
          files untouched.
        </p>
        {[...recipe.steps, ...recipe.feedback].map((s, i) => {
          const c = i >= recipe.steps.length;
          return (
            <div key={i} className="pip-row pl-memory">
              <span className="pip-grow">
                {c ? "Correction" : s.action} · {s.source} → {s.target}
              </span>
              {editing === i ? (
                <>
                  <input
                    aria-label="Edit destination"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  />
                  <button
                    disabled={busy || watching || !target.trim()}
                    onClick={() =>
                      change(s, c, { ...s, target: target.trim() })
                    }
                  >
                    Save
                  </button>
                  <button onClick={() => edit(-1)}>Cancel</button>
                </>
              ) : (
                <>
                  <button
                    disabled={busy || watching}
                    onClick={() => {
                      edit(i);
                      setTarget(s.target);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    disabled={
                      busy || watching || (!c && recipe.steps.length === 1)
                    }
                    onClick={() => change(s, c)}
                  >
                    <Trash2 /> Forget
                  </button>
                </>
              )}
            </div>
          );
        })}
      </details>
    </>
  );
}
