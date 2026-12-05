"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HoverSidebar } from "@/components/layout/HoverSidebar";
import {
  AgentUniverse3D,
  BlastRadiusData,
  UNIVERSE_AGENTS,
} from "@/components/universe/AgentUniverse3D";
import { apiFetch } from "@/lib/api";
import { useOrrerySocket } from "@/lib/socket";
import toast from "react-hot-toast";
import {
  Activity,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Pause,
  Play,
  Radar,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
  Table2,
  Waves,
} from "lucide-react";

interface ReplayFrame {
  id: string;
  timestamp: string;
  eventType: string;
  from: number;
  to: number;
  message: string;
  agentState?: string;
}

function mapRoleToIdx(role?: string): number {
  const r = String(role || "").toLowerCase();
  if (r.includes("plan")) return 1;
  if (r.includes("research")) return 2;
  if (r.includes("cod") || r.includes("work") || r.includes("shadow")) return 3;
  if (r.includes("test")) return 4;
  if (r.includes("secur") || r.includes("risk") || r.includes("shield") || r.includes("approval")) {
    return 5;
  }
  if (r.includes("exec") || r.includes("shell") || r.includes("browser")) return 6;
  if (r.includes("verif") || r.includes("valid") || r.includes("eval") || r.includes("audit")) {
    return 7;
  }
  return 0;
}

export default function UniversePage() {
  const [workflowId, setWorkflowId] = useState<string | undefined>(undefined);
  const [recentWorkflows, setRecentWorkflows] = useState<Array<{ id: string; goal: string }>>([]);
  const [goal, setGoal] = useState("");
  const [launching, setLaunching] = useState(false);

  const [selectedAgentIdx, setSelectedAgentIdx] = useState<number>(0);
  const [activeAgentIdx, setActiveAgentIdx] = useState<number>(0);
  const [latestEventType, setLatestEventType] = useState<string>("agent.initialized");
  const [activeHandoff, setActiveHandoff] = useState<{
    from: number;
    to: number;
    message: string;
  } | null>(null);

  const [blastRadius, setBlastRadius] = useState<BlastRadiusData | null>(null);
  const [showBlastRadius, setShowBlastRadius] = useState<boolean>(true);
  const [selectedBlastNode, setSelectedBlastNode] = useState<
    BlastRadiusData["nodes"][0] | null
  >(null);

  // Accessibility & Performance controls
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [showTableMirror, setShowTableMirror] = useState<boolean>(false);

  // Replay Theater state
  const [auditFrames, setAuditFrames] = useState<ReplayFrame[]>([]);
  const [replayIdx, setReplayIdx] = useState<number>(0);
  const [isReplaying, setIsReplaying] = useState<boolean>(false);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2>(1);

  const { connected, events } = useOrrerySocket(workflowId);
  const pendingEventRef = useRef<any | null>(null);
  const lastProcessedIdRef = useRef<string>("");

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setReducedMotion(true);
      }
    }
  }, []);

  const loadEnvironmentData = useCallback(async (targetWfId?: string) => {
    try {
      const effectiveWfId = targetWfId || workflowId;
      const [br, ledger, wfs, wfEventsRes] = await Promise.all([
        apiFetch<BlastRadiusData>("/api/v1/governance/blast-radius/active"),
        apiFetch<{ total_records: number; chain: any[] }>("/api/v1/audit/ledger"),
        apiFetch<{ workflows: Array<{ id: string; goal: string }> }>("/api/v1/workflows").catch(
          () => ({ workflows: [] })
        ),
        effectiveWfId
          ? apiFetch<{ events: any[] }>(`/api/v1/workflows/${effectiveWfId}/events`).catch(
              () => ({ events: [] })
            )
          : Promise.resolve({ events: [] }),
      ]);
      setBlastRadius(br);
      setRecentWorkflows(wfs.workflows || []);

      const wfEvents = wfEventsRes.events || [];
      const sourceList = wfEvents.length > 0 ? wfEvents : (ledger.chain || []).slice(-40);

      const frames: ReplayFrame[] = sourceList.map((entry: any, i: number) => {
        const payload = entry.payload || {};
        const evType = entry.event_type || "system.event";
        const toIdx = mapRoleToIdx(
          payload.recipient || payload.agent || entry.agent_id || entry.actor || evType
        );
        const fromIdx = mapRoleToIdx(payload.sender || (evType.includes("risk") ? "planner" : "supervisor"));
        const desc = payload.message || payload.task || payload.target || entry.actor || entry.agent_id || "";
        return {
          id: entry.id || entry.hash?.slice(0, 8) || `ev-${i}`,
          timestamp: entry.timestamp || "",
          eventType: evType,
          from: fromIdx === toIdx ? 0 : fromIdx,
          to: toIdx,
          message: desc ? `${evType} · ${String(desc).slice(0, 64)}` : evType,
          agentState: evType,
        };
      });
      setAuditFrames(frames);
      if (frames.length > 0) {
        setReplayIdx(frames.length - 1);
      }
    } catch {
      // Backend might be offline
    }
  }, [workflowId]);

  useEffect(() => {
    loadEnvironmentData();
  }, [loadEnvironmentData]);

  // Queue latest live Socket.IO event for 10 Hz throttled 3D frame flush (Section 10.3)
  useEffect(() => {
    if (events.length === 0 || isReplaying) return;
    pendingEventRef.current = events[0];
  }, [events, isReplaying]);

  useEffect(() => {
    const flushTimer = setInterval(() => {
      if (isReplaying || !pendingEventRef.current) return;
      const latest = pendingEventRef.current;
      const key = `${latest.timestamp}-${latest.event}`;
      if (key === lastProcessedIdRef.current) return;
      lastProcessedIdRef.current = key;
      pendingEventRef.current = null;

      const innerEvent =
        latest.event === "system.event_feed"
          ? latest.payload?.event_type || latest.payload?.event
          : latest.event;
      const payload =
        latest.event === "system.event_feed"
          ? latest.payload?.payload
          : latest.payload?.payload || latest.payload;

      if (!innerEvent) return;
      setLatestEventType(innerEvent);

      if ((innerEvent === "agent.handoff" || innerEvent === "message.sent") && payload) {
        const from = mapRoleToIdx(payload.sender);
        const to = mapRoleToIdx(payload.recipient || payload.agent);
        const msg = String(payload.message || "Communicating...");
        setActiveAgentIdx(to);
        setActiveHandoff({ from, to, message: msg });
        setAuditFrames((prev) => [
          ...prev.slice(-39),
          {
            id: `live-${Date.now()}`,
            timestamp: latest.timestamp,
            eventType: innerEvent,
            from,
            to,
            message: `${UNIVERSE_AGENTS[from]?.label} -> ${UNIVERSE_AGENTS[to]?.label}: ${msg}`,
          },
        ]);
      } else if (innerEvent === "approval.requested" || innerEvent === "risk.scored") {
        setActiveAgentIdx(5);
        setActiveHandoff({
          from: 3,
          to: 5,
          message:
            innerEvent === "approval.requested"
              ? "Risk Gate Triggered: Human Approval Required"
              : `Risk Scored (${payload?.risk_level || "EVALUATED"})`,
        });
        loadEnvironmentData();
      } else if (
        innerEvent === "task.assigned" ||
        innerEvent === "agent.working" ||
        innerEvent === "task.completed" ||
        innerEvent === "agent.failed"
      ) {
        const targetIdx = mapRoleToIdx(payload?.agent);
        setActiveAgentIdx(targetIdx);
        setActiveHandoff({
          from: 0,
          to: targetIdx,
          message: `${innerEvent}: ${payload?.task || UNIVERSE_AGENTS[targetIdx]?.label}`,
        });
      } else if (innerEvent === "workflow.completed") {
        setActiveAgentIdx(7);
        loadEnvironmentData();
      }
    }, 100); // 10 Hz deterministic frame batching
    return () => clearInterval(flushTimer);
  }, [isReplaying, loadEnvironmentData]);

  // Replay Theater Playback Timer (1x / 2x speed)
  useEffect(() => {
    if (!isReplaying || auditFrames.length === 0) return;
    const timer = setInterval(() => {
      setReplayIdx((prev) => {
        const next = prev + 1;
        if (next >= auditFrames.length) {
          setIsReplaying(false);
          return prev;
        }
        return next;
      });
    }, replaySpeed === 2 ? 550 : 1100);
    return () => clearInterval(timer);
  }, [isReplaying, auditFrames.length, replaySpeed]);

  // Sync 3D viewport state when scrubbing Replay Theater
  useEffect(() => {
    if (!isReplaying && replayIdx === auditFrames.length - 1) return;
    const frame = auditFrames[replayIdx];
    if (frame) {
      setActiveAgentIdx(frame.to);
      setLatestEventType(frame.eventType);
      setActiveHandoff({
        from: frame.from,
        to: frame.to,
        message: frame.message,
      });
    }
  }, [replayIdx, auditFrames, isReplaying]);

  const handleExportReport = () => {
    const lines = [
      `# Agent Universe Workflow Run Report`,
      `Generated: ${new Date().toISOString()}`,
      `Workflow ID: ${workflowId || "global-audit-stream"}`,
      `Total Recorded Frames: ${auditFrames.length}`,
      blastRadius
        ? `Blast Radius Target: ${blastRadius.target} (${blastRadius.risk_level}, score ${blastRadius.risk_score}/100)`
        : "",
      "",
      "## Chronological Event Timeline",
      ...auditFrames.map(
        (f, idx) =>
          `${idx + 1}. \`${f.timestamp || "LIVE"}\` **${f.eventType}** (${
            UNIVERSE_AGENTS[f.from]?.label || "Supervisor"
          } -> ${UNIVERSE_AGENTS[f.to]?.label || "Supervisor"}): ${f.message}`
      ),
    ].filter(Boolean);
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orrery-run-report-${workflowId ? workflowId.slice(0, 8) : "latest"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Markdown Run Report");
  };

  const handleLaunchInUniverse = async () => {
    if (!goal.trim()) {
      toast.error("Enter a goal to observe inside the 3D Universe");
      return;
    }
    setIsReplaying(false);
    setLaunching(true);
    setActiveAgentIdx(1);
    setActiveHandoff({ from: 0, to: 1, message: "Decomposing objective in 3D space" });
    try {
      const wf = await apiFetch<any>("/api/v1/workflows", {
        method: "POST",
        body: JSON.stringify({ mode: "chief_of_staff", goal: goal.trim() }),
      });
      setWorkflowId(wf.workflow_id);
      await apiFetch<any>(`/api/v1/workflows/${wf.workflow_id}/run-react`, {
        method: "POST",
      });
      toast.success("3D Swarm execution finished — check Replay Theater below");
      await loadEnvironmentData();
    } catch (err: any) {
      toast.error(err?.message || "Failed to execute workflow");
    } finally {
      setLaunching(false);
    }
  };

  const selectedAgent = UNIVERSE_AGENTS[selectedAgentIdx] || UNIVERSE_AGENTS[0];
  const currentReplayFrame = useMemo(
    () => auditFrames[replayIdx] || null,
    [auditFrames, replayIdx]
  );

  return (
    <div className="min-h-screen bg-[#F5F2FA] pl-24 pr-6 py-6">
      <HoverSidebar />

      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="tag-pill px-3 py-1 rounded-full text-[10px] font-mono font-semibold text-[#585066]">
              WEBGL THREE.JS · BLAST RADIUS · REPLAY THEATER
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1921] mt-2">
              Interactive 3D Agent Universe
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setReducedMotion((v) => !v)}
              aria-pressed={reducedMotion}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                reducedMotion
                  ? "bg-amber-950 text-amber-100"
                  : "glass-pill text-[#585066] hover:bg-white"
              }`}
              title="Toggle static accessible indicators without 3D motion"
            >
              <Waves className="w-3.5 h-3.5" />
              {reducedMotion ? "Reduced Motion: ON" : "Motion: Full"}
            </button>
            <button
              onClick={() => setShowTableMirror((v) => !v)}
              aria-pressed={showTableMirror}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                showTableMirror
                  ? "bg-[#583996] text-white"
                  : "glass-pill text-[#585066] hover:bg-white"
              }`}
              title="Keyboard-accessible tabular mirror of 3D agent topology"
            >
              <Table2 className="w-3.5 h-3.5" />
              Table Mirror
            </button>
            <button
              onClick={() => setShowBlastRadius((v) => !v)}
              className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all ${
                showBlastRadius
                  ? "bg-[#1C1921] text-white"
                  : "glass-pill text-[#585066] hover:bg-white"
              }`}
            >
              {showBlastRadius ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              3D Blast Radius
            </button>
            <button
              onClick={() => loadEnvironmentData()}
              className="glass-pill px-4 py-2 rounded-full text-xs font-semibold text-[#585066] hover:text-[#1C1921] flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync State
            </button>
            <span
              className={`glass-pill px-3.5 py-2 rounded-full font-mono text-[11px] font-bold flex items-center gap-2 ${
                connected ? "text-emerald-700" : "text-[#585066]"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connected ? "bg-emerald-500 animate-ping" : "bg-slate-400"
                }`}
              />
              {connected ? "SOCKET STREAM LIVE" : "OFFLINE"}
            </span>
          </div>
        </header>

        {/* Quick Launch inside 3D Universe */}
        <div className="glass-card rounded-[24px] p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Run a live prompt directly in 3D space (e.g. Check RAG deletion policy & run AST check on ls -la)..."
            className="flex-1 rounded-full bg-white/90 border border-[#C7B5E2]/60 px-4 py-2 text-xs text-[#1C1921] focus:outline-none focus:ring-2 focus:ring-purple-400"
          />
          <button
            onClick={handleLaunchInUniverse}
            disabled={launching}
            className="bg-[#1C1921] text-white px-5 py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#312B3B] disabled:opacity-50 cursor-pointer shrink-0"
          >
            {launching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {launching ? "Streaming 3D Swarm..." : "Execute in 3D"}
          </button>
        </div>

        {/* Main 3D Viewport + Side Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 relative rounded-[28px] bg-[#0D0A18] p-2 shadow-2xl border border-white/15">
            <AgentUniverse3D
              activeAgentIdx={activeAgentIdx}
              activeHandoff={activeHandoff}
              latestEventType={latestEventType}
              reducedMotion={reducedMotion}
              blastRadius={blastRadius}
              showBlastRadius={showBlastRadius}
              selectedAgentIdx={selectedAgentIdx}
              onSelectAgent={setSelectedAgentIdx}
              onSelectBlastNode={setSelectedBlastNode}
            />

            {/* Floating HUD Badges */}
            <div className="pointer-events-none absolute top-5 left-5 right-5 flex flex-wrap items-center justify-between gap-2">
              <div className="px-3.5 py-1.5 rounded-full bg-[#161224]/85 border border-white/15 backdrop-blur-md text-[11px] font-mono text-purple-200 flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                {activeHandoff ? activeHandoff.message : "Orbit: Drag · Zoom: Scroll · Focus: Double-click"}
              </div>
              {blastRadius && (
                <div className="px-3.5 py-1.5 rounded-full bg-[#161224]/85 border border-white/15 backdrop-blur-md text-[11px] font-mono text-white flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: blastRadius.primary_color }}
                  />
                  BLAST RADIUS: {blastRadius.risk_level} ({blastRadius.risk_score}/100)
                </div>
              )}
            </div>
          </div>

          {/* Right Inspector: Agent / Blast Radius Details */}
          <div className="lg:col-span-4 glass-card rounded-[28px] p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {selectedBlastNode ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-[#585066]">
                      BLAST RADIUS NODE
                    </span>
                    <button
                      onClick={() => setSelectedBlastNode(null)}
                      className="text-[11px] font-semibold text-purple-700 cursor-pointer"
                    >
                      Back to Agent
                    </button>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-[#C7B5E2]/50 space-y-1.5">
                    <div className="text-sm font-bold text-[#1C1921]">
                      {selectedBlastNode.name}
                    </div>
                    <div className="text-xs font-mono text-[#585066]">
                      Type: {selectedBlastNode.type} · Risk: {selectedBlastNode.risk_score.toFixed(1)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-[10px] font-mono font-bold text-[#585066]">
                    3D NODE INSPECTOR (CLICK ANY AVATAR)
                  </div>
                  <div className="p-4 rounded-2xl bg-white/85 border border-[#C7B5E2]/50 flex items-center gap-3.5">
                    <div
                      className="w-14 h-14 rounded-full overflow-hidden bg-white shrink-0 border-2"
                      style={{ borderColor: selectedAgent.color }}
                    >
                      <img
                        src={selectedAgent.avatar}
                        alt={selectedAgent.label}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#1C1921]">
                        {selectedAgent.label}
                      </div>
                      <p className="text-xs text-[#585066] mt-0.5 leading-relaxed">
                        {selectedAgent.role}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Agent Node Selector */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono font-bold text-[#585066]">
                  AGENTS IN ORBIT ({UNIVERSE_AGENTS.length})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {UNIVERSE_AGENTS.map((ag, idx) => (
                    <button
                      key={ag.id}
                      onClick={() => {
                        setSelectedAgentIdx(idx);
                        setSelectedBlastNode(null);
                      }}
                      className={`px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
                        selectedAgentIdx === idx
                          ? "bg-[#1C1921] text-white"
                          : "bg-white/75 text-[#1C1921] hover:bg-white"
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: ag.color }}
                      />
                      <span className="truncate">{ag.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Blast Radius Summary */}
              {blastRadius && (
                <div className="p-4 rounded-2xl bg-[#F5F2FA] border border-[#C7B5E2]/45 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-[#583996] flex items-center gap-1.5">
                      <Radar className="w-3.5 h-3.5" />
                      3D BLAST RADIUS VOLUME
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#1C1921]">
                      r = {blastRadius.volumetric_radius}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#1C1921] truncate">
                    Target: {blastRadius.target}
                  </div>
                  <div className="text-[11px] text-[#585066]">
                    {blastRadius.total_impacted_nodes} spatial dependency node(s) mapped.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Accessible Keyboard & Screen-Reader Table Mirror (Section 10.3) */}
        {showTableMirror && (
          <div className="glass-card rounded-[26px] p-5 space-y-3" role="region" aria-label="Accessible Agent Swarm Table Mirror">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold text-[#583996]">
                KEYBOARD & SCREEN-READER AGENT MATRIX ({UNIVERSE_AGENTS.length} NODES)
              </span>
              <span className="text-[11px] font-mono text-[#585066]">
                Latest Signal: {latestEventType}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-[#C7B5E2]/50 text-[#585066]">
                    <th className="py-2 pr-3">Agent Node</th>
                    <th className="py-2 pr-3">State</th>
                    <th className="py-2 pr-3">Orbit Coords (x, y, z)</th>
                    <th className="py-2 pr-3">Responsibility</th>
                  </tr>
                </thead>
                <tbody>
                  {UNIVERSE_AGENTS.map((ag, idx) => {
                    const isAct = activeAgentIdx === idx;
                    const isSel = selectedAgentIdx === idx;
                    return (
                      <tr
                        key={ag.id}
                        tabIndex={0}
                        onClick={() => setSelectedAgentIdx(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedAgentIdx(idx);
                          }
                        }}
                        className={`border-b border-[#C7B5E2]/25 cursor-pointer transition-colors ${
                          isSel ? "bg-purple-100/80" : "hover:bg-white/60"
                        }`}
                      >
                        <td className="py-2 pr-3 font-bold text-[#1C1921] flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full inline-block"
                            style={{ backgroundColor: ag.color }}
                          />
                          {ag.label}
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isAct
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {isAct ? latestEventType.toUpperCase() : "STANDBY"}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-[#585066]">
                          ({ag.position.join(", ")})
                        </td>
                        <td className="py-2 pr-3 font-sans text-[#352F40]">{ag.role}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Replay Theater (Timeline Scrubber from Real Audit Ledger) */}
        <div className="glass-card rounded-[26px] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono font-bold text-[#583996]">
                REPLAY THEATER · EVENT LOG & AUDIT SCRUBBER
              </span>
              {recentWorkflows.length > 0 && (
                <select
                  aria-label="Filter replay by workflow"
                  value={workflowId || ""}
                  onChange={(e) => {
                    const id = e.target.value || undefined;
                    setWorkflowId(id);
                    loadEnvironmentData(id);
                  }}
                  className="ml-3 rounded-full bg-white/90 border border-[#C7B5E2]/60 px-3 py-1 text-[11px] font-mono text-[#1C1921]"
                >
                  <option value="">Global Audit Stream</option>
                  {recentWorkflows.slice(0, 12).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.id.slice(0, 8)} · {w.goal.slice(0, 32)}
                    </option>
                  ))}
                </select>
              )}
              <div className="text-xs font-medium text-[#1C1921] mt-0.5">
                {currentReplayFrame
                  ? `[${currentReplayFrame.timestamp.slice(11, 19) || "LIVE"}] ${currentReplayFrame.message}`
                  : "No recorded audit events yet — execute a workflow to populate Replay Theater."}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setIsReplaying(false);
                  setReplayIdx(0);
                }}
                disabled={auditFrames.length === 0}
                className="glass-pill p-2 rounded-full text-[#1C1921] disabled:opacity-40 cursor-pointer"
                title="Rewind to start"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setIsReplaying(false);
                  setReplayIdx((i) => Math.max(0, i - 1));
                }}
                disabled={auditFrames.length === 0 || replayIdx <= 0}
                className="glass-pill p-2 rounded-full text-[#1C1921] disabled:opacity-40 cursor-pointer"
                title="Previous event"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setReplaySpeed((s) => (s === 1 ? 2 : 1))}
                className="glass-pill px-3 py-1.5 rounded-full font-mono text-[11px] font-bold text-[#1C1921] cursor-pointer"
                title="Playback Speed"
              >
                {replaySpeed}x
              </button>
              <button
                onClick={() => {
                  if (replayIdx >= auditFrames.length - 1) setReplayIdx(0);
                  setIsReplaying((v) => !v);
                }}
                disabled={auditFrames.length === 0}
                className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                {isReplaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isReplaying ? "Pause" : "Play Replay"}
              </button>
              <button
                onClick={handleExportReport}
                disabled={auditFrames.length === 0}
                className="glass-pill px-3 py-2 rounded-full text-xs font-semibold text-[#1C1921] flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                title="Download Markdown Run Report"
              >
                <Download className="w-3.5 h-3.5" />
                Report (.md)
              </button>
              <button
                onClick={() => {
                  setIsReplaying(false);
                  setReplayIdx((i) => Math.min(Math.max(0, auditFrames.length - 1), i + 1));
                }}
                disabled={auditFrames.length === 0 || replayIdx >= auditFrames.length - 1}
                className="glass-pill p-2 rounded-full text-[#1C1921] disabled:opacity-40 cursor-pointer"
                title="Next event"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-[#585066] w-16">
              {auditFrames.length > 0 ? `${replayIdx + 1} / ${auditFrames.length}` : "0 / 0"}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, auditFrames.length - 1)}
              value={replayIdx}
              disabled={auditFrames.length === 0}
              onChange={(e) => {
                setIsReplaying(false);
                setReplayIdx(Number(e.target.value));
              }}
              className="flex-1 accent-purple-600 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
