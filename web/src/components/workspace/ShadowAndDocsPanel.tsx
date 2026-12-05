"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { CheckCircle2, FileCode2, FileText, RotateCcw, Search, Upload } from "lucide-react";

interface ShadowAndDocsPanelProps {
  activeTab: "shadow" | "docs";
  latestOutput?: string;
  workflowId?: string;
  projectId?: string;
}

export const ShadowAndDocsPanel: React.FC<ShadowAndDocsPanelProps> = ({
  activeTab,
  latestOutput,
  workflowId,
  projectId,
}) => {
  const [stagedFiles, setStagedFiles] = useState<any[]>([]);
  const [filePath, setFilePath] = useState("");
  const [fileContent, setFileContent] = useState("");
  const [testResult, setTestResult] = useState<any>(null);

  const [indexedDocs, setIndexedDocs] = useState<any[]>([]);
  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docQuery, setDocQuery] = useState("");
  const [matches, setMatches] = useState<any[]>([]);

  const loadDiffs = async () => {
    try {
      const params = new URLSearchParams();
      if (workflowId) params.set("workflow_id", workflowId);
      if (projectId) params.set("project_id", projectId);
      const q = params.toString() ? `?${params.toString()}` : "";
      const data = await apiFetch<any>(`/api/v1/shadow/diffs${q}`);
      let files = data.staged_files || [];
      if (files.length === 0 && workflowId) {
        const pq = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
        const globalData = await apiFetch<any>(`/api/v1/shadow/diffs${pq}`);
        files = globalData.staged_files || [];
      }
      setStagedFiles(files);
    } catch {
      setStagedFiles([]);
    }
  };

  const loadDocs = async () => {
    try {
      const data = await apiFetch<any>("/api/v1/documents");
      setIndexedDocs(data.documents || []);
    } catch {
      setIndexedDocs([]);
    }
  };

  useEffect(() => {
    loadDiffs();
    loadDocs();
  }, [workflowId, projectId]);

  useEffect(() => {
    if (latestOutput && !fileContent) {
      setFilePath("ai_briefing.md");
      setFileContent(latestOutput);
    }
  }, [latestOutput, fileContent]);

  const handleStage = async () => {
    if (!filePath.trim() || !fileContent.trim()) {
      toast.error("Enter a file path and content to stage");
      return;
    }
    try {
      await apiFetch("/api/v1/shadow/stage", {
        method: "POST",
        body: JSON.stringify({
          relative_path: filePath.trim(),
          new_content: fileContent,
          workflow_id: workflowId || null,
          project_id: projectId || null,
        }),
      });
      toast.success(`Staged ${filePath} in Shadow Workspace`);
      setFilePath("");
      setFileContent("");
      loadDiffs();
    } catch (e: any) {
      toast.error(e?.message || "Failed to stage file");
    }
  };

  const handleRunTests = async () => {
    try {
      const res = await apiFetch<any>("/api/v1/shadow/run-tests", {
        method: "POST",
        body: JSON.stringify({ workflow_id: workflowId || null, project_id: projectId || null }),
      });
      setTestResult(res.payload || res);
      if (res.payload?.passed) {
        toast.success("All Shadow Overlay checks passed!");
      } else {
        toast.error("Shadow Overlay tests detected failure(s)");
      }
    } catch {
      toast.error("Failed to run Shadow Overlay checks");
    }
  };

  const handlePromoteAll = async () => {
    try {
      const res = await apiFetch<any>("/api/v1/shadow/promote-all", {
        method: "POST",
        body: JSON.stringify({ workflow_id: workflowId || null, project_id: projectId || null }),
      });
      toast.success(`Atomically promoted ${res.count ?? 0} file(s) to live workspace`);
      loadDiffs();
    } catch {
      toast.error("Atomic promotion failed");
    }
  };

  const handlePromote = async (relPath: string) => {
    try {
      await apiFetch("/api/v1/shadow/promote", {
        method: "POST",
        body: JSON.stringify({
          relative_path: relPath,
          workflow_id: workflowId || null,
          project_id: projectId || null,
        }),
      });
      toast.success(`Promoted ${relPath} to live workspace`);
      loadDiffs();
    } catch {
      toast.error("Promotion failed");
    }
  };

  const handleDiscard = async (relPath: string) => {
    try {
      await apiFetch("/api/v1/shadow/discard", {
        method: "POST",
        body: JSON.stringify({
          relative_path: relPath,
          workflow_id: workflowId || null,
          project_id: projectId || null,
        }),
      });
      toast("Rolled back staged change");
      loadDiffs();
    } catch {
      toast.error("Discard failed");
    }
  };

  const handleIngestDoc = async () => {
    if (!docTitle.trim() || !docContent.trim()) {
      toast.error("Provide document title and content");
      return;
    }
    try {
      await apiFetch("/api/v1/documents/ingest", {
        method: "POST",
        body: JSON.stringify({ title: docTitle.trim(), content: docContent, category: "research" }),
      });
      toast.success(`Indexed ${docTitle} into Semantic RAG`);
      setDocTitle("");
      setDocContent("");
      loadDocs();
    } catch (e: any) {
      toast.error(e?.message || "Document blocked or failed");
    }
  };

  const handleQueryDocs = async () => {
    if (!docQuery.trim()) return;
    try {
      const res = await apiFetch<any>("/api/v1/documents/query", {
        method: "POST",
        body: JSON.stringify({ query: docQuery.trim(), top_k: 3 }),
      });
      setMatches(res.matches || []);
    } catch {
      toast.error("Query failed");
    }
  };

  if (activeTab === "shadow") {
    return (
      <div className="glass-card rounded-[28px] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#585066]">
            <FileCode2 className="w-4 h-4 text-purple-700" />
            <span>SHADOW WORKSPACE DIFF VIEWER ({stagedFiles.length} STAGED)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleRunTests}
              className="glass-pill px-3.5 py-2 rounded-full text-xs font-semibold text-[#1C1921] hover:bg-white cursor-pointer"
            >
              Run Overlay Tests
            </button>
            {stagedFiles.length > 0 && (
              <button
                onClick={handlePromoteAll}
                className="bg-emerald-600 text-white px-3.5 py-2 rounded-full text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
              >
                Promote All Atomically
              </button>
            )}
            <button
              onClick={handleStage}
              className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold cursor-pointer hover:bg-[#312B3B]"
            >
              Stage in Shadow Overlay
            </button>
          </div>
        </div>

        {testResult && (
          <div
            className={`rounded-2xl p-3.5 text-xs font-mono border ${
              testResult.passed
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <strong>Testing Agent Verdict:</strong> {testResult.summary}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <input
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              className="w-full px-4 py-2 rounded-xl bg-white/85 border border-[#C7B5E2]/50 font-mono text-xs"
              placeholder="Relative path (e.g. reports/summary.md)"
            />
            <textarea
              value={fileContent}
              onChange={(e) => setFileContent(e.target.value)}
              rows={5}
              className="w-full px-4 py-2.5 rounded-xl bg-white/85 border border-[#C7B5E2]/50 font-mono text-xs"
              placeholder="Paste file content or run a workflow to auto-populate AI output..."
            />
          </div>

          <div className="space-y-3 max-h-64 overflow-y-auto">
            {stagedFiles.length === 0 ? (
              <div className="h-full min-h-[140px] flex items-center justify-center text-xs font-mono text-[#585066] bg-white/55 rounded-2xl border border-dashed border-[#C7B5E2]">
                No files staged in Shadow Overlay yet.
              </div>
            ) : (
              stagedFiles.map((f) => (
                <div
                  key={f.relative_path}
                  className="bg-[#0F0C18] text-white rounded-2xl p-4 font-mono text-[11px] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-purple-300 truncate">{f.relative_path}</span>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => handlePromote(f.relative_path)}
                        className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Promote
                      </button>
                      <button
                        onClick={() => handleDiscard(f.relative_path)}
                        className="px-2.5 py-1 rounded-full bg-rose-600/80 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Rollback
                      </button>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap text-[10px] bg-white/5 p-2.5 rounded-xl overflow-x-auto leading-relaxed">
                    {String(f.diff || "")
                      .split("\n")
                      .map((line, idx) => (
                        <span
                          key={idx}
                          className={`block px-1 ${
                            line.startsWith("+") && !line.startsWith("+++")
                              ? "text-emerald-300 bg-emerald-500/15"
                              : line.startsWith("-") && !line.startsWith("---")
                              ? "text-rose-300 bg-rose-500/15"
                              : line.startsWith("@@")
                              ? "text-sky-300"
                              : "text-slate-300"
                          }`}
                        >
                          {line}
                        </span>
                      ))}
                  </pre>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card rounded-[28px] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#585066]">
          <FileText className="w-4 h-4 text-sky-700" />
          <span>KNOWLEDGE BASE &amp; SEMANTIC RAG ({indexedDocs.length} INDEXED)</span>
        </div>
        <button
          onClick={handleIngestDoc}
          className="bg-[#1C1921] text-white px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#312B3B]"
        >
          <Upload className="w-3.5 h-3.5" /> Index Document
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-2.5">
          <input
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            className="w-full px-4 py-2 rounded-xl bg-white/85 border border-[#C7B5E2]/50 font-mono text-xs"
            placeholder="Document title (e.g. deployment_policy.md)"
          />
          <textarea
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            rows={4}
            className="w-full px-4 py-2.5 rounded-xl bg-white/85 border border-[#C7B5E2]/50 font-mono text-xs"
            placeholder="Paste policy, spec, or research text (scanned by Security Shield before indexing)..."
          />
        </div>

        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              value={docQuery}
              onChange={(e) => setDocQuery(e.target.value)}
              className="flex-1 px-4 py-2 rounded-full bg-white/85 border border-[#C7B5E2]/50 font-mono text-xs"
              placeholder="Search indexed knowledge..."
            />
            <button
              onClick={handleQueryDocs}
              className="px-4 py-2 rounded-full bg-[#EBE4F7] text-[#1C1921] font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-white"
            >
              <Search className="w-3.5 h-3.5" /> Search
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {(matches.length > 0 ? matches : indexedDocs).map((d, i) => (
              <div
                key={i}
                className="bg-white/85 border border-[#C7B5E2]/40 rounded-xl p-3 text-xs space-y-1"
              >
                <div className="flex justify-between font-mono font-bold text-[#1C1921]">
                  <span>{d.title}</span>
                  <span className="text-purple-700">
                    {d.similarity_score !== undefined ? `Match: ${d.similarity_score}` : d.category}
                  </span>
                </div>
                <p className="text-[#585066] text-[11px] line-clamp-2">
                  {d.content || d.preview}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
