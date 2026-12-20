import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { useHuntrSocket } from "@/lib/socket";

type Run = {
  id: string;
  workflow_id?: string;
  goal: string;
  status: string;
  project_id?: string;
  pending_approval?: { description: string; risk_score?: number };
  artifacts?: { react_output?: { output?: string; error?: string } };
};
type FileChange = { relative_path: string; diff: string };
type Entry = {
  id: string;
  workflow_id: string;
  timestamp: string;
  sequence_no: number;
  agent_id: string;
  event_type: string;
  payload: Record<string, unknown>;
};
type Snapshot = { run: Run; files: FileChange[] | null; events: Entry[] };

function role(value: unknown) {
  const r = String(value || "").toLowerCase();
  if (/plan/.test(r)) return 1;
  if (/research|search/.test(r)) return 2;
  if (/cod|worker|shadow|file\./.test(r)) return 3;
  if (/test|valid/.test(r)) return 4;
  if (/secur|approval|risk|shield/.test(r)) return 5;
  if (/exec|browser|shell/.test(r)) return 6;
  if (/verif|eval|audit/.test(r)) return 7;
  return 0;
}
export function frame(e: Entry) {
  const p = e.payload || {};
  const type = e.event_type;
  const to = role(
    p.recipient ||
      (/approval|risk/.test(type)
        ? type
        : p.agent || (e.agent_id !== "system" && e.agent_id) || type),
  );
  const from = p.sender ? role(p.sender) : to;
  return {
    id: e.id,
    time: e.timestamp,
    type,
    from,
    to,
    title: type.replace(/[._]/g, " "),
    message: String(
      p.message ||
        p.description ||
        p.task ||
        p.target ||
        p.file ||
        p.reason ||
        p.goal ||
        "",
    ),
    score: typeof p.risk_score === "number" ? p.risk_score : undefined,
  };
}
const api = "/api/v1/workflows";
export function useMission() {
  const [runs, list] = useState<Run[]>([]);
  const [id, choose] = useState("");
  const [version, bump] = useState(0);
  const [snapshot, save] = useState<Snapshot>();
  const [error, fail] = useState("");
  const [listError, listFail] = useState(false);
  const [loading, wait] = useState(false);
  const [launching, launch] = useState(false);
  const [runError, runFail] = useState("");
  const { events, connected } = useHuntrSocket(id || undefined);
  const refresh = () => bump((v) => v + 1);
  useEffect(() => {
    let stale = false;
    Promise.all([
      apiFetch<{ workflows: Run[] }>(api),
      apiFetch<{ workflows: Run[] }>(api + "/history"),
    ])
      .then(([active, history]) => {
        if (stale) return;
        const all = new Map<string, Run>();
        for (const r of [...active.workflows, ...history.workflows]) {
          const key = r.id || r.workflow_id;
          if (key) all.set(key, { ...r, id: key });
        }
        listFail(false);
        list([...all.values()]);
        choose(
          (prev) =>
            prev ||
            [...all.values()].find((r) => r.status === "awaiting_approval")
              ?.id ||
            all.keys().next().value ||
            "",
        );
      })
      .catch(() => {
        if (!stale) listFail(true);
      });
    return () => {
      stale = true;
    };
  }, [version]);
  useEffect(() => {
    if (!id) return;
    let stale = false;
    const controller = new AbortController();
    const options = { signal: controller.signal, cache: "no-store" as const };
    const url = api + "/" + encodeURIComponent(id);
    wait(true);
    fail("");
    async function load() {
      try {
        const [run, log] = await Promise.all([
          apiFetch<Run>(url, options),
          apiFetch<{ events: Entry[] }>(url + "/events", options),
        ]);
        const params = new URLSearchParams({ workflow_id: id });
        if (run.project_id) params.set("project_id", run.project_id);
        const changes = await apiFetch<{ staged_files: FileChange[] }>(
          "/api/v1/shadow/diffs?" + params,
          options,
        ).catch(() => null);
        if (!stale)
          save({
            run: { ...run, id },
            events: log.events,
            files: changes?.staged_files ?? null,
          });
      } catch {
        if (!stale) fail("Could not load this run. Refresh to try again.");
      } finally {
        if (!stale) wait(false);
      }
    }
    void load();
    return () => {
      stale = true;
      controller.abort();
    };
  }, [id, version]);
  const data = snapshot?.run.id === id ? snapshot : undefined;
  const merged = new Map<string, Entry>();
  for (const e of [
    ...(data?.events || []),
    ...events.map((x) => x.payload as Entry),
  ]) {
    if (id && e?.workflow_id === id && e.event_type && e.id)
      merged.set(e.id, e);
  }
  const frames = [...merged.values()]
    .sort(
      (a, b) =>
        a.sequence_no - b.sequence_no || a.timestamp.localeCompare(b.timestamp),
    )
    .map(frame);
  const latest = frames.at(-1)?.id;
  useEffect(() => {
    if (!id || !latest) return;
    const timer = setTimeout(refresh, 900);
    return () => clearTimeout(timer);
  }, [id, latest]);
  async function start(goal: string) {
    if (!goal.trim() || launching) return;
    launch(true);
    runFail("");
    try {
      const created = await apiFetch<Run>(api, {
        method: "POST",
        body: JSON.stringify({ goal: goal.trim(), mode: "chief_of_staff" }),
      });
      const key = created.workflow_id!;
      list((prev) => [
        { ...created, id: key },
        ...prev.filter((r) => r.id !== key),
      ]);
      choose(key);
      const result = await apiFetch<{ error?: string }>(
        api + "/" + key + "/run-react",
        { method: "POST" },
      );
      if (result.error) runFail(result.error);
    } catch {
      runFail(
        "Could not finish this task. Check the connection and refresh the run before retrying.",
      );
    } finally {
      launch(false);
      refresh();
    }
  }
  return {
    id,
    runs,
    frames,
    connected,
    loading,
    launching,
    start,
    refresh,
    data,
    error:
      error ||
      runError ||
      (listError ? "Run history is unavailable. Try refreshing." : ""),
    select: (key: string) => {
      runFail("");
      choose(key);
    },
  };
}
