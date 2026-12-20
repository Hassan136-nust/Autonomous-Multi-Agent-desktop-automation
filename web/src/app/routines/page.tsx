"use client";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Brain,
  Check,
  CircleDot,
  Copy,
  FileText,
  FolderOpen,
  FolderSync,
  History,
  LockKeyhole,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Undo2,
  WandSparkles,
  X,
} from "lucide-react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import { apiFetch } from "@/lib/api";
import {
  FileStamp,
  Folder,
  pickFolder,
  Planned,
  snapshot,
  Step,
  undoStep,
} from "./folder";
import "./routine.css";
import { useGhost } from "./Ghost";
import "./pip-tools.css";

const api = "/api/v1/routines";
const post = <T,>(path: string, body: unknown, signal?: AbortSignal) =>
  apiFetch<T>(api + path, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
const countLabel = (n: number, label: string) =>
  n + " " + label + (n === 1 ? "" : "s");
const actions = { move: "Move", copy: "Copy", rename: "Rename" };
import { PipLab, Recipe } from "./PipLab";
type Recording = { steps: Step[]; skipped: string[] };
type Plan = { steps: Planned[]; skipped?: { path: string; reason: string }[] };
type Stats = {
  count: number;
  types: Record<string, number>;
  duplicates: string[][];
};
const modes = ["Teach Pip", "My routines", "Quick sort"];
function explain(e: unknown) {
  if (!(e instanceof Error)) return "Something went wrong. Please try again.";
  try {
    const d = JSON.parse(e.message).detail;
    return typeof d === "string"
      ? d
      : d?.[0]?.msg || "Check the file paths and try again.";
  } catch {
    return e.message;
  }
}
export default function Routines() {
  const [folder, setFolder] = useState<Folder>(),
    [stats, inspect] = useState<Stats>();
  const [before, baseline] = useState<FileStamp[]>(),
    [live, observe] = useState<Recording>();
  const [steps, edit] = useState<Step[]>([]),
    [name, title] = useState("");
  const [recipes, list] = useState<Recipe[]>([]),
    [selected, select] = useState("");
  const [mode, tab] = useState(0),
    [prefix, type] = useState("Project");
  const [plan, preview] = useState<Plan>(),
    [chosen, choose] = useState<string[]>([]);
  const [done, record] = useState<Planned[]>([]);
  const [busy, working] = useState(false),
    [error, fail] = useState(""),
    [message, tell] = useState("");
  const [progress, scan] = useState(""),
    [activity, events] = useState<string[]>([]);
  const [embedded, embed] = useState(false);
  const [correction, correct] = useState<Step>();
  const [query, filter] = useState("");
  const watchBatch = useRef(false);
  const [watching, watch] = useState(false);
  const ghost = useGhost();
  const lock = useRef(false);
  const recipe = recipes.find((r) => r.id === selected);
  const log = (label: string) =>
    events((rows) => [label, ...rows.slice(0, 14)]);
  const reset = () => {
    preview(undefined);
    correct(undefined);
    choose([]);
    filter("");
    tell("");
    fail("");
  };
  async function refresh() {
    list(await apiFetch<Recipe[]>(api));
  }
  useEffect(() => {
    embed(window.self !== window.top);
    void refresh().catch((e) => fail(explain(e)));
  }, []);
  async function act(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    working(true);
    fail("");
    tell("");
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        fail(explain(e));
        log("Stopped · " + explain(e));
      }
    } finally {
      scan("");
      working(false);
      lock.current = false;
    }
  }
  async function read(root: Folder) {
    const files = await snapshot(root, (path, n) =>
      scan("Reading " + n + " · " + path),
    );
    inspect(await post<Stats>("/inspect", { files }));
    return files;
  }
  function allowUndoLoss() {
    return (
      !done.length ||
      confirm("This will clear undo for the last batch. Continue?")
    );
  }
  async function open() {
    if (!allowUndoLoss()) return;
    const root = await pickFolder();
    const files = await read(root);
    setFolder(root);
    reset();
    record([]);
    observe(undefined);
    log("Opened " + root.name + " · " + countLabel(files.length, "file"));
  }
  useEffect(() => {
    if (!folder || !before || busy) return;
    const control = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const watch = async () => {
      try {
        const after = await snapshot(folder);
        if (control.signal.aborted) return;
        const changes = await post<Recording>(
          "/record",
          { before, after },
          control.signal,
        );
        if (!control.signal.aborted) {
          observe(changes);
          scan(
            countLabel(after.length, "file") +
              " checked · " +
              new Date().toLocaleTimeString(),
          );
        }
      } catch {
        if (!control.signal.aborted) scan("Scan interrupted. Retrying…");
      } finally {
        if (!control.signal.aborted) timer = setTimeout(watch, 3000);
      }
    };
    timer = setTimeout(watch, 900);
    return () => {
      control.abort();
      clearTimeout(timer);
    };
  }, [folder, before, busy]);
  async function teach() {
    if (!folder) return;
    if (!before) {
      if (
        steps.length &&
        !confirm("Replace the unsaved examples with a recording?")
      )
        return;
      const files = await read(folder);
      baseline(files);
      edit([]);
      observe(undefined);
      log("Recording started · " + folder.name);
    } else {
      const result = await post<Recording>("/record", {
        before,
        after: await read(folder),
      });
      edit(result.steps);
      observe(result);
      baseline(undefined);
      log("Captured " + countLabel(result.steps.length, "repeatable change"));
      if (!result.steps.length)
        tell(
          "No repeatable change found. Try moving or renaming one unchanged file inside this folder.",
        );
    }
  }
  async function save() {
    const r = await post<{ id: string }>("", { name: name.trim(), steps });
    await refresh();
    select(r.id);
    tab(1);
    edit([]);
    title("");
    observe(undefined);
    tell(
      "Routine saved. Add similar files or choose another folder, then plan from memory.",
    );
    log("Learned " + name.trim());
  }
  async function forget(all: boolean) {
    if (
      !recipe ||
      !confirm(
        all
          ? "Delete this routine and its corrections? Your files will stay in place."
          : "Forget corrections and keep the original examples?",
      )
    )
      return;
    await apiFetch(api + "/" + recipe.id + (all ? "" : "/feedback"), {
      method: "DELETE",
    });
    reset();
    if (all) select("");
    await refresh();
    log(all ? "Routine deleted" : "Corrections cleared");
  }
  async function planFiles(
    kind: "learned-plan" | "preview" | "sort" | "prefix",
  ) {
    if (!folder) return;
    reset();
    log("Checking " + folder.name + " for matches and conflicts");
    const files = await read(folder);
    const quick = kind === "sort" || kind === "prefix";
    const result = await post<Plan>(
      quick ? "/organize" : "/" + selected + "/" + kind,
      quick
        ? { files, operation: kind, prefix: kind === "prefix" ? prefix : "" }
        : { files },
    );
    preview(result);
    choose(result.steps.filter((s) => !s.reason).map((s) => s.target));
    log(
      countLabel(result.steps.length, "change") +
        " proposed · " +
        result.steps.filter((s) => s.reason).length +
        " blocked",
    );
    if (!result.steps.length)
      tell(
        "No matching files to change. Check the folder or try another rule.",
      );
  }
  async function remember() {
    if (!correction) return;
    await post("/" + selected + "/feedback", {
      ...correction,
      target: correction.target.trim(),
    });
    log("Learned a correction for " + correction.source);
    correct(undefined);
    await refresh();
    await planFiles("learned-plan");
  }
  async function apply() {
    if (!folder || !plan || !chosen.length || !allowUndoLoss()) return;
    const batch = plan.steps.filter(
      (s) => chosen.includes(s.target) && !s.reason,
    );
    await execute(batch, false);
  }
  async function execute(batch: Planned[], append = true) {
    if (!folder) return;
    if (append && watchBatch.current && done.length + batch.length > 500)
      throw new Error("Undo history full. Stop and review your files.");
    const files = new Map(
      (await snapshot(folder)).map((f) => [f.path, f.digest]),
    );
    for (const s of batch) {
      if (files.get(s.source) !== s.digest || files.has(s.target))
        throw new Error("The folder changed. Preview again before applying.");
    }
    reset();
    if (!append) record([]);
    inspect(undefined);
    const count = await ghost.run(batch, folder, (s) => {
      const firstWatchFile = append && !watchBatch.current;
      if (append) watchBatch.current = true;
      record((rows) => (firstWatchFile ? [s] : [...rows, s]));
      log("Verified " + s.target);
    });
    tell(
      (count < batch.length ? "Stopped. " : "") +
        "Applied and verified " +
        countLabel(count, "change") +
        ".",
    );
    await read(folder);
    if (append && count < batch.length)
      throw new Error("Watch stopped. Check the verified files below.");
  }
  async function undo() {
    if (
      !folder ||
      !done.length ||
      !confirm(
        "Reverse the last batch? Matching copies will be removed and moved files will return to their original paths. Changed files stop the undo.",
      )
    )
      return;
    reset();
    inspect(undefined);
    for (const s of [...done].reverse()) {
      scan("Restoring " + s.source);
      await undoStep(folder, s);
      record((rows) => rows.slice(0, -1));
      log("Reversed " + s.target);
    }
    tell("Last batch reversed. Empty folders may remain.");
    await read(folder);
  }
  const recording = !!before,
    locked = recording || watching || busy;
  const pose = locked ? 1 : done.length && !plan && !error ? 2 : 0;
  const ready = plan?.steps.filter((s) => !s.reason) || [];
  const visible =
    plan?.steps.filter((s) =>
      (s.source + " " + s.target).toLowerCase().includes(query.toLowerCase()),
    ) || [];
  return (
    <main className="pip-page">
      <HoverSidebar />
      <div className="pip-wrap">
        {ghost.view}
        <header className="pip-head">
          <div>
            <h1>
              Desktop <em>routines</em>
            </h1>
            <p>
              Show Pip how you file things. Review the next batch before
              anything moves.
            </p>
          </div>
          <span className="pip-privacy">
            <LockKeyhole /> File contents stay on this device
          </span>
        </header>
        <div className="pip-layout">
          <div className="pip-main">
            <section className="pip-folder">
              <div className="pip-folder-icon">
                <FolderOpen />
              </div>
              <div className="pip-grow">
                <h2>{folder?.name || "Choose a working folder"}</h2>
                <p>
                  {stats
                    ? countLabel(stats.count, "eligible file") +
                      " · " +
                      countLabel(Object.keys(stats.types).length, "file type")
                    : "Start with a small folder in Chrome or Edge."}
                </p>
              </div>
              {folder && (
                <button
                  aria-label="Rescan folder"
                  disabled={locked}
                  onClick={() =>
                    act(async () => {
                      reset();
                      await read(folder);
                      log("Rescanned " + folder.name);
                    })
                  }
                >
                  <RefreshCw />
                </button>
              )}
              {embedded ? (
                <a href="/routines" target="_blank" rel="noreferrer">
                  Open in browser ↗
                </a>
              ) : (
                <button
                  className="pip-primary"
                  disabled={locked}
                  onClick={() => act(open)}
                >
                  {folder ? "Change folder" : "Choose folder"}
                  <ArrowRight />
                </button>
              )}
              {stats && (
                <div className="pip-types">
                  {Object.entries(stats.types)
                    .slice(0, 6)
                    .map(([ext, n]) => (
                      <span key={ext}>
                        {ext} · {n}
                      </span>
                    ))}
                  {!!stats.duplicates.length && (
                    <details>
                      <summary>
                        <Copy /> {stats.duplicates.length} sets of identical
                        files
                      </summary>
                      {stats.duplicates.map((group, i) => (
                        <p key={i}>{group.join(" · ")}</p>
                      ))}
                      <small>
                        For your review only. Pip won’t delete duplicates.
                      </small>
                    </details>
                  )}
                </div>
              )}
            </section>
            <section className="pip-card">
              <nav aria-label="Routine tools">
                {modes.map((label, i) => (
                  <button
                    key={label}
                    disabled={locked}
                    aria-pressed={mode === i}
                    onClick={() => {
                      if (mode !== i) {
                        reset();
                        tab(i);
                      }
                    }}
                  >
                    {i === 0 ? (
                      <CircleDot />
                    ) : i === 1 ? (
                      <Brain />
                    ) : (
                      <WandSparkles />
                    )}
                    {label}
                    {i === 1 && " (" + recipes.length + ")"}
                  </button>
                ))}
              </nav>
              {mode === 0 && (
                <>
                  <h2>
                    {recording
                      ? "Watching your folder"
                      : steps.length
                        ? "Review your examples"
                        : "Teach by example"}
                  </h2>
                  {!recording && !steps.length && (
                    <details className="pl-brain">
                      <summary>
                        <Sparkles /> Try Pip’s invoice routine
                      </summary>
                      <p>
                        Choose a folder with invoice-Jan.pdf and
                        invoice-Feb.pdf. Start recording and copy both into a
                        Finance subfolder. Keep their names and originals.
                        Finish recording and save.
                      </p>
                      <p>
                        Choose Suggest or Autopilot in My routines, start
                        watching, then add invoice-Mar.pdf to the original
                        folder. Watch Ghost Replay and check the copy in
                        Finance.
                      </p>
                    </details>
                  )}
                  {!steps.length && (
                    <div className="pip-guide">
                      {[
                        [
                          "Pick a folder",
                          "Choose the folder you want to organize.",
                        ],
                        [
                          "Show me once",
                          "Start recording. Move, rename or copy files inside it using File Explorer.",
                        ],
                        [
                          "Save the pattern",
                          "Save a routine to unlock Pip’s Brain, predictions and folder watching.",
                        ],
                      ].map(([a, b], i) => (
                        <div
                          key={a}
                          data-active={i === (recording ? 1 : folder ? 1 : 0)}
                        >
                          <b>{i + 1}</b>
                          <div>
                            <strong>{a}</strong>
                            <p>{b}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {recording && (
                    <div className="pip-live">
                      <b>
                        {countLabel(live?.steps.length || 0, "change")} detected
                      </b>
                      {live?.steps.map((s) => (
                        <p key={s.target}>
                          {actions[s.action]} · {s.source} → {s.target}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="pip-row">
                    <button
                      className="pip-primary"
                      disabled={busy || !folder}
                      onClick={() => act(teach)}
                    >
                      <CircleDot />
                      {recording ? "Finish recording" : "Start recording"}
                    </button>
                    {recording ? (
                      <button
                        disabled={busy}
                        onClick={() => {
                          baseline(undefined);
                          observe(undefined);
                          scan("");
                          log("Recording canceled");
                        }}
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        disabled={busy || steps.length >= 100}
                        onClick={() =>
                          edit([
                            ...steps,
                            { source: "", target: "", action: "move" },
                          ])
                        }
                      >
                        <Plus />
                        Add example
                      </button>
                    )}
                  </div>
                  {!!live?.skipped.length && (
                    <details>
                      <summary>
                        {live.skipped.length} paths excluded from recording
                      </summary>
                      <p>
                        Edits to contents, deletions, case-only renames and
                        ambiguous matches cannot be replayed.
                      </p>
                      {live.skipped.map((path) => (
                        <p key={path}>{path}</p>
                      ))}
                    </details>
                  )}
                  {!!steps.length && (
                    <fieldset disabled={busy}>
                      <label>
                        Routine name
                        <input
                          value={name}
                          maxLength={100}
                          placeholder="e.g. File monthly invoices"
                          onChange={(e) => title(e.target.value)}
                        />
                      </label>
                      {steps.map((s, i) => (
                        <div className="pip-edit" key={i}>
                          <select
                            aria-label="Action"
                            value={s.action}
                            onChange={(e) =>
                              edit(
                                steps.map((v, j) =>
                                  i === j
                                    ? {
                                        ...v,
                                        action: e.target
                                          .value as Step["action"],
                                      }
                                    : v,
                                ),
                              )
                            }
                          >
                            {Object.entries(actions).map(([id, label]) => (
                              <option key={id} value={id}>
                                {label}
                              </option>
                            ))}
                          </select>
                          {(["source", "target"] as const).map((k) => (
                            <input
                              key={k}
                              aria-label={k}
                              value={s[k]}
                              placeholder={
                                k === "source"
                                  ? "invoice-Jan.pdf"
                                  : "Finance/invoice-Jan.pdf"
                              }
                              onChange={(e) =>
                                edit(
                                  steps.map((v, j) =>
                                    i === j ? { ...v, [k]: e.target.value } : v,
                                  ),
                                )
                              }
                            />
                          ))}
                          <button
                            aria-label="Remove example"
                            onClick={() =>
                              edit(steps.filter((_, j) => j !== i))
                            }
                          >
                            <X />
                          </button>
                        </div>
                      ))}
                      <small>
                        Use relative paths with / inside the selected folder.
                        Keep the original filename stem for learning.
                      </small>
                      <button
                        className="pip-primary"
                        disabled={
                          !name.trim() ||
                          steps.some(
                            (s) => !s.source.trim() || !s.target.trim(),
                          )
                        }
                        onClick={() => act(save)}
                      >
                        Save routine
                      </button>
                    </fieldset>
                  )}
                </>
              )}
              {mode === 1 && (
                <>
                  <h2>Routine library</h2>
                  {!recipes.length ? (
                    <>
                      <p>Teach Pip one example to start your library.</p>
                      <button onClick={() => tab(0)}>
                        Teach Pip <ArrowRight />
                      </button>
                    </>
                  ) : (
                    <>
                      <select
                        aria-label="Saved routine"
                        disabled={locked}
                        value={selected}
                        onChange={(e) => {
                          reset();
                          select(e.target.value);
                        }}
                      >
                        <option value="">Choose a saved routine</option>
                        {recipes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                      {recipe && (
                        <>
                          <PipLab
                            key={recipe.id}
                            recipe={recipe}
                            confirmBatch={allowUndoLoss}
                            folder={folder}
                            busy={busy}
                            watching={watching}
                            watch={(v) => {
                              if (v) {
                                watchBatch.current = false;
                                reset();
                              }
                              watch(v);
                            }}
                            act={act}
                            execute={execute}
                            log={log}
                            update={async () => {
                              reset();
                              await refresh();
                              log("Memory updated");
                            }}
                          />
                          <details>
                            <summary>Manage routine</summary>
                            <div className="pip-row">
                              {!!recipe.feedback.length && (
                                <button
                                  disabled={locked}
                                  onClick={() => act(() => forget(false))}
                                >
                                  Reset corrections
                                </button>
                              )}
                              <button
                                disabled={locked}
                                onClick={() => act(() => forget(true))}
                              >
                                <Trash2 />
                                Delete routine
                              </button>
                            </div>
                          </details>
                          <p>
                            Plan from memory looks for similar names and
                            patterns. Exact replay checks only the paths in your
                            original examples.
                          </p>
                          <div className="pip-row">
                            <button
                              className="pip-primary"
                              disabled={!folder || locked}
                              onClick={() =>
                                act(() => planFiles("learned-plan"))
                              }
                            >
                              <Brain />
                              Plan from memory
                            </button>
                            <button
                              disabled={!folder || locked}
                              onClick={() => act(() => planFiles("preview"))}
                            >
                              Preview exact replay
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
              {mode === 2 && (
                <>
                  <h2>Organize the top level</h2>
                  <p>
                    Preview a one-time change. Files inside subfolders stay
                    where they are.
                  </p>
                  <div className="pip-box">
                    <strong>Group by file type</strong>
                    <p>Example.pdf → By type/pdf/Example.pdf</p>
                    <button
                      disabled={busy || !folder}
                      onClick={() => act(() => planFiles("sort"))}
                    >
                      <FolderSync />
                      Preview sort
                    </button>
                  </div>
                  <div className="pip-box">
                    <label>
                      Add a prefix
                      <input
                        maxLength={48}
                        disabled={busy}
                        value={prefix}
                        onChange={(e) => {
                          type(e.target.value);
                          reset();
                        }}
                      />
                    </label>
                    <p>Example.pdf → {prefix}_Example.pdf</p>
                    <button
                      disabled={busy || !folder || !prefix}
                      onClick={() => act(() => planFiles("prefix"))}
                    >
                      Preview rename
                    </button>
                  </div>
                </>
              )}
            </section>
            {error && (
              <div role="alert" className="pip-error">
                {error}
              </div>
            )}
            {message && (
              <div className="pip-live" role="status">
                {message}
              </div>
            )}
            {plan && (
              <section className="pip-card">
                <div className="pip-row">
                  <h2 className="pip-grow">Review changes</h2>
                  <strong>
                    {ready.length} ready · {plan.steps.length - ready.length}{" "}
                    blocked
                  </strong>
                </div>
                {!!plan.steps.length && (
                  <>
                    <input
                      type="search"
                      value={query}
                      placeholder="Filter by filename or destination"
                      onChange={(e) => filter(e.target.value)}
                    />
                    <div className="pip-row">
                      <button
                        onClick={() => choose(ready.map((s) => s.target))}
                      >
                        Select all ready
                      </button>
                      <button onClick={() => choose([])}>
                        Clear selection
                      </button>
                    </div>
                  </>
                )}
                {visible.map((s) => (
                  <div className="pip-box" key={s.source + "|" + s.target}>
                    <label className="pip-choice">
                      <input
                        type="checkbox"
                        disabled={busy || !!s.reason}
                        checked={chosen.includes(s.target)}
                        onChange={(e) =>
                          choose(
                            e.target.checked
                              ? [...chosen, s.target]
                              : chosen.filter((t) => t !== s.target),
                          )
                        }
                      />
                      {actions[s.action]} · {s.source} → {s.target}
                    </label>
                    {s.reason && (
                      <strong className="pip-block">{s.reason}</strong>
                    )}
                    {s.evidence && (
                      <>
                        <small>
                          {s.evidence} · {s.support} of {s.compared} follow this
                          rule · Based on {s.examples?.join(", ")}
                        </small>
                        {correction?.source === s.source ? (
                          <>
                            <input
                              aria-label="Correct destination"
                              value={correction.target}
                              onChange={(e) =>
                                correct({
                                  ...correction,
                                  target: e.target.value,
                                })
                              }
                            />
                            <div className="pip-row">
                              <button
                                disabled={busy || !correction.target.trim()}
                                onClick={() => act(remember)}
                              >
                                Save & replan
                              </button>
                              <button onClick={() => correct(undefined)}>
                                Cancel
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            disabled={busy}
                            onClick={() =>
                              correct({
                                source: s.source,
                                action: s.action,
                                target: s.target,
                              })
                            }
                          >
                            Correct & teach
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))}
                {!!plan.skipped?.length && (
                  <details>
                    <summary>
                      {countLabel(plan.skipped.length, "file")} left alone
                    </summary>
                    {plan.skipped.map((f) => (
                      <p key={f.path}>
                        {f.path} · {f.reason}
                      </p>
                    ))}
                  </details>
                )}
                {!!plan.steps.length && (
                  <button
                    className="pip-primary"
                    disabled={!chosen.length || busy || !!correction}
                    onClick={() => act(apply)}
                  >
                    <Check />
                    Approve & apply {chosen.length} selected
                  </button>
                )}
              </section>
            )}
            {!!done.length && (
              <section className="pip-card">
                <h2>Verified changes</h2>
                {done.map((s) => (
                  <p key={s.target}>
                    {s.source} → {s.target}
                  </p>
                ))}
                <p>
                  {watching
                    ? "Stop watching to replay or undo. All verified changes in one watch session are grouped together."
                    : "Undo is available until you leave, switch folders or apply another batch."}
                </p>
                <button
                  disabled={locked}
                  onClick={() =>
                    act(async () => {
                      await ghost.run(done);
                    })
                  }
                >
                  <History /> Ghost Replay · read only
                </button>
                <button disabled={locked} onClick={() => act(undo)}>
                  <Undo2 />
                  Undo last batch
                </button>
              </section>
            )}
          </div>
          <aside className="pip-side">
            <section className="pip-stage" data-pose={pose}>
              <div className="pip-row">
                <b>
                  <Sparkles /> Pip
                </b>
                <span>
                  {watching
                    ? "Watching"
                    : recording
                      ? "Recording"
                      : busy
                        ? "Working"
                        : pose === 2
                          ? "Verified"
                          : "Folder assistant"}
                </span>
              </div>
              <div className="pip-scene">
                <FileText />
                <i />
                <div className="pip-pet" key={pose} />
                <FileText />
              </div>
              <div className="pip-speech">
                {error
                  ? "I stopped so you can check the details."
                  : watching
                    ? "I’m looking for new files. Stop watching before switching folders."
                    : recording
                      ? "I’m comparing your folder every few seconds."
                      : busy
                        ? "I’m checking your files…"
                        : plan
                          ? "You decide which changes I can apply."
                          : done.length
                            ? "Your verified files are listed below."
                            : !folder
                              ? "Hi, I’m Pip! Pick a folder and I’ll learn where things belong."
                              : mode === 0
                                ? "Try moving invoice-Jan.pdf into Finance. Next time I’ll recognize invoice-Feb.pdf."
                                : mode === 1
                                  ? "Choose a routine. I’ll show the examples behind each match."
                                  : "Try a quick cleanup. I’ll preview everything first."}
              </div>
            </section>
            <section className="pip-card">
              <h2>
                <Activity /> Activity
              </h2>
              {progress && (
                <div className="pip-live" role="status">
                  {progress}
                </div>
              )}
              {activity.length ? (
                <ol data-lenis-prevent>
                  {activity.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ol>
              ) : (
                <p>Scans, corrections and verified changes will appear here.</p>
              )}
              <details>
                <summary>
                  <History /> How recording works
                </summary>
                <p>
                  Only while recording, Pip compares snapshots of the chosen
                  folder. The server receives relative paths and fingerprints.
                  Hidden and credential files are excluded. Each scan supports
                  up to 500 files, 32 MiB per file and 128 MiB total.
                </p>
              </details>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
