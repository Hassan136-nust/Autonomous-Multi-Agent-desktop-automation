"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
} from "lucide-react";

interface ReplayFrame {
  id: string;
  timestamp: string;
  eventType: string;
  from: number;
  to: number;
  message: string;
}

function mapRoleToIdx(role?: string): number {
  const r = String(role || "").toLowerCase();
  if (r.includes("plan")) return 1;
  if (r.includes("research")) return 2;
  if (r.includes("work") || r.includes("exec") || r.includes("shadow")) return 3;
  if (r.includes("valid") || r.includes("eval")) return 4;
  if (r.includes("secur") || r.includes("risk") || r.includes("shield") || r.includes("approval")) {
    return 5;
  }
  return 0;
}

export default function UniversePage() {
  const [workflowId, setWorkflowId] = useState<string | undefined>(undefined);
  const [goal, setGoal] = useState("");
  const [launching, setLaunching] = useState(false);

  const [selectedAgentIdx, setSelectedAgentIdx] = useState<number>(0);
  const [activeAgentIdx, setActiveAgentIdx] = useState<number>(0);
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

  // Replay Theater state
  const [auditFrames, setAuditFrames] = useState<ReplayFrame[]>([]);
  const [replayIdx, setReplayIdx] = useState<number>(0);
  const [isReplaying, setIsReplaying] = useState<boolean>(false);

  const { connected, events } = useOrrerySocket(workflowId);

  const loadEnvironmentData = useCallback(async () => {
    try {
      const [br, ledger] = await Promise.all([
        apiFetch<BlastRadiusData>("/api/v1/governance/blast-radius/active"),
        apiFetch<{ total_records: number; chain: any[] }>("/api/v1/audit/ledger"),
      ]);
      setBlastRadius(br);

      const frames: ReplayFrame[] = (ledger.chain || [])
        .slice(-30)
        .map((entry: any, i: number) => {
          const toIdx = mapRoleToIdx(entry.actor || entry.event_type);
          const fromIdx = entry.event_type?.includes("shadow")
            ? 3
            : entry.event_type?.includes("eval")
            ? 4
            : 0;
          return {
            id: entry.hash?.slice(0, 8) || `ev-${i}`,
            timestamp: entry.timestamp || "",
            eventType: entry.event_type || "system.event",
            from: fromIdx === toIdx ? 0 : fromIdx,
            to: toIdx,
            message: `${entry.event_type} (${entry.actor})`,
          };
        });
      setAuditFrames(frames);
      if (frames.length > 0) {
        setReplayIdx(frames.length - 1);
      }
    } catch {
      // Backend might be offline
    }
  }, []);

  useEffect(() => {
    loadEnvironmentData();
  }, [loadEnvironmentData]);

  // Stream live Socket.IO handoffs directly into the 3D Agent Universe
  useEffect(() => {
    if (events.length === 0 || isReplaying) return;
    const latest = events[0];
    const innerEvent =
      latest.event === "system.event_feed" ? latest.payload?.event : latest.event;
    const payload =
      latest.event === "system.event_feed"
        ? latest.payload?.payload
        : latest.payload?.payload || latest.payload;

    if (innerEvent === "agent.handoff" && payload) {
      const from = mapRoleToIdx(payload.sender);
      const to = mapRoleToIdx(payload.recipient);
      const msg = String(payload.message || "Communicating...");
      setActiveAgentIdx(to);
      setActiveHandoff({ from, to, message: msg });
      setAuditFrames((prev) => [
        ...prev.slice(-29),
        {
          id: `live-${Date.now()}`,
          timestamp: latest.timestamp,
          eventType: "agent.handoff",
          from,
          to,
          message: `${UNIVERSE_AGENTS[from]?.label} -> ${UNIVERSE_AGENTS[to]?.label}: ${msg}`,
        },
      ]);
    } else if (innerEvent === "approval.requested") {
      setActiveAgentIdx(5);
      setActiveHandoff({
        from: 4,
        to: 5,
        message: "Risk Gate Triggered: Human Approval Required",
      });
      loadEnvironmentData();
    } else if (innerEvent === "workflow.completed") {
      setActiveAgentIdx(0);
      loadEnvironmentData();
    }
  }, [events, isReplaying, loadEnvironmentData]);

  // Replay Theater Playback Timer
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
    }, 1100);
    return () => clearInterval(timer);
  }, [isReplaying, auditFrames.length]);

  // Sync 3D viewport state when scrubbing Replay Theater
  useEffect(() => {
    if (!isReplaying && replayIdx === auditFrames.length - 1) return;
    const frame = auditFrames[replayIdx];
    if (frame) {
      setActiveAgentIdx(frame.to);
      setActiveHandoff({
        from: frame.from,
        to: frame.to,
        message: frame.message,
      });
    }
  }, [replayIdx, auditFrames, isReplaying]);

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
              onClick={loadEnvironmentData}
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

        {/* Replay Theater (Timeline Scrubber from Real Audit Ledger) */}
        <div className="glass-card rounded-[26px] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono font-bold text-[#583996]">
                REPLAY THEATER · AUDIT EVENT SCRUBBER
              </span>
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
