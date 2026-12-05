"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { useOrrerySocket } from "@/lib/socket";
import { FolderGit2, Plus, UserCheck, X } from "lucide-react";

export interface ProjectItem {
  id: string;
  name: string;
  root_path: string;
  repo_url?: string | null;
  policy_profile: string;
}

interface ProjectSelectorProps {
  onProjectChange?: (project: ProjectItem | null) => void;
}

export const ProjectSelector: React.FC<ProjectSelectorProps> = ({ onProjectChange }) => {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRoot, setNewRoot] = useState("./sandbox");
  const [creating, setCreating] = useState(false);
  const [isDesktopEmbed, setIsDesktopEmbed] = useState(false);
  const { events } = useOrrerySocket();

  useEffect(() => {
    setIsDesktopEmbed(
      typeof window !== "undefined" &&
        (window.self !== window.top || window.location.search.includes("desktop=1"))
    );
  }, []);

  const loadContext = useCallback(async () => {
    try {
      const [res, activeRes] = await Promise.all([
        apiFetch<{ projects: ProjectItem[]; active_project_id?: string }>("/api/v1/projects"),
        apiFetch<{ active_project?: ProjectItem }>("/api/v1/projects/active").catch(() => ({
          active_project: undefined,
        })),
      ]);
      const list = res.projects || [];
      setProjects(list);
      const serverActiveId = activeRes?.active_project?.id || res.active_project_id;
      const saved =
        typeof window !== "undefined" ? localStorage.getItem("huntr_active_project_id") : null;
      const chosen =
        list.find((p) => p.id === serverActiveId) ||
        list.find((p) => p.id === saved) ||
        list[0] ||
        null;
      if (chosen) {
        setSelectedId(chosen.id);
        if (typeof window !== "undefined") {
          localStorage.setItem("huntr_active_project_id", chosen.id);
        }
        onProjectChange?.(chosen);
      }
    } catch {
      // Offline fallback
    }

    try {
      const me = await apiFetch<{ authenticated: boolean; user?: { email?: string } }>(
        "/api/v1/auth/me"
      );
      if (me?.authenticated && me.user?.email) {
        setUserEmail(me.user.email);
      }
    } catch {
      setUserEmail(null);
    }
  }, [onProjectChange]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  useEffect(() => {
    if (events.length === 0) return;
    const latest = events[0];
    const innerEvent =
      latest.event === "system.event_feed" ? latest.payload?.event_type : latest.event;
    if (innerEvent === "project.activated") {
      loadContext();
    }
  }, [events, loadContext]);

  const handleSelect = (id: string) => {
    setSelectedId(id);
    if (typeof window !== "undefined") {
      localStorage.setItem("huntr_active_project_id", id);
    }
    const proj = projects.find((p) => p.id === id) || null;
    onProjectChange?.(proj);
    apiFetch(`/api/v1/projects/${id}/activate`, { method: "POST" }).catch(() => {});
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      toast.error("Enter a project name");
      return;
    }
    setCreating(true);
    try {
      const created = await apiFetch<ProjectItem>("/api/v1/projects", {
        method: "POST",
        body: JSON.stringify({
          name: newName.trim(),
          root_path: newRoot.trim() || "./sandbox",
        }),
      });
      setProjects((prev) => [created, ...prev]);
      handleSelect(created.id);
      setNewName("");
      setShowCreate(false);
      toast.success(`Project "${created.name}" registered`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to register project");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="glass-pill px-3 py-1.5 rounded-full flex items-center gap-2 text-xs">
        <FolderGit2 className="w-3.5 h-3.5 text-purple-700 shrink-0" />
        <select
          value={selectedId}
          onChange={(e) => handleSelect(e.target.value)}
          className="bg-transparent font-medium text-[#1C1921] focus:outline-none cursor-pointer max-w-[180px]"
          aria-label="Active Workspace Project"
        >
          {projects.length === 0 ? (
            <option value="">Sandbox Workspace</option>
          ) : (
            projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.root_path})
              </option>
            ))
          )}
        </select>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="p-0.5 rounded-full hover:bg-white text-[#585066] hover:text-[#1C1921] cursor-pointer"
          title="Register New Project Workspace"
        >
          {showCreate ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
        </button>
      </div>

      {userEmail ? (
        <span className="glass-pill px-3 py-1.5 rounded-full text-[11px] font-mono text-[#1C1921] flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
          {userEmail}
        </span>
      ) : isDesktopEmbed ? (
        <span className="glass-pill px-3 py-1.5 rounded-full text-[11px] font-mono text-[#1C1921] flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-[#583996]" />
          Desktop Operator
        </span>
      ) : (
        <Link
          href="/login"
          className="glass-pill px-3 py-1.5 rounded-full text-[11px] font-mono font-semibold text-[#585066] hover:text-[#1C1921]"
        >
          Sign In
        </Link>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="w-full sm:w-auto flex flex-wrap items-center gap-2 bg-white/95 border border-[#C7B5E2] rounded-2xl px-3 py-2 shadow-md"
        >
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Project name"
            className="px-2.5 py-1 rounded-xl border border-[#C7B5E2]/60 text-xs w-36 focus:outline-none"
          />
          <input
            value={newRoot}
            onChange={(e) => setNewRoot(e.target.value)}
            placeholder="./sandbox/my-repo"
            className="px-2.5 py-1 rounded-xl border border-[#C7B5E2]/60 text-xs font-mono w-36 focus:outline-none"
          />
          <button
            type="submit"
            disabled={creating}
            className="bg-[#1C1921] text-white px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {creating ? "Saving..." : "Add Project"}
          </button>
        </form>
      )}
    </div>
  );
};
