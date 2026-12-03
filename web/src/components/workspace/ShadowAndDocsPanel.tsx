"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import toast from "react-hot-toast";
import { CheckCircle2, FileCode2, FileText, RotateCcw, Search, Upload } from "lucide-react";

export const ShadowAndDocsPanel: React.FC = () => {
  const [stagedFiles, setStagedFiles] = useState<any[]>([]);
  const [samplePath, setSamplePath] = useState("briefing_summary.md");
  const [sampleContent, setSampleContent] = useState(
    "# Executive Briefing\n- All multi-agent checks verified.\n- Zero policy violations.\n"
  );

  const [docTitle, setDocTitle] = useState("governance_notes.md");
  const [docContent, setDocContent] = useState(
    "All production deployments require Copy-on-Write diff review and human sign-off."
  );
  const [docQuery, setDocQuery] = useState("Copy-on-Write diff review");
  const [matches, setMatches] = useState<any[]>([]);

  const loadDiffs = async () => {
    try {
      const data = await apiFetch<any>("/api/v1/shadow/diffs");
      setStagedFiles(data.staged_files || []);
    } catch {
      setStagedFiles([]);
    }
  };

  useEffect(() => {
    loadDiffs();
  }, []);

  const handleStage = async () => {
    try {
      await apiFetch("/api/v1/shadow/stage", {
        method: "POST",
        body: JSON.stringify({ relative_path: samplePath, new_content: sampleContent }),
      });
      toast.success(`Staged ${samplePath} in Shadow Workspace`);
      loadDiffs();
    } catch (e: any) {
      toast.error(e?.message || "Failed to stage file");
    }
  };

  const handlePromote = async (relPath: string) => {
    try {
      await apiFetch("/api/v1/shadow/promote", {
        method: "POST",
        body: JSON.stringify({ relative_path: relPath }),
      });
      toast.success(`Promoted ${relPath} to live workspace!`);
      loadDiffs();
    } catch {
      toast.error("Promotion failed");
    }
  };

  const handleDiscard = async (relPath: string) => {
    try {
      await apiFetch("/api/v1/shadow/discard", {
        method: "POST",
        body: JSON.stringify({ relative_path: relPath }),
      });
      toast("Rolled back shadow change");
      loadDiffs();
    } catch {
      toast.error("Discard failed");
    }
  };

  const handleIngestDoc = async () => {
    try {
      await apiFetch("/api/v1/documents/ingest", {
        method: "POST",
        body: JSON.stringify({ title: docTitle, content: docContent, category: "research" }),
      });
      toast.success(`Indexed ${docTitle} into Semantic RAG`);
    } catch (e: any) {
      toast.error(e?.message || "Document blocked or failed");
    }
  };

  const handleQueryDocs = async () => {
    try {
      const res = await apiFetch<any>("/api/v1/documents/query", {
        method: "POST",
        body: JSON.stringify({ query: docQuery, top_k: 3 }),
      });
      setMatches(res.matches || []);
    } catch {
      toast.error("RAG query failed");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
      {/* Shadow Workspace Diff Viewer */}
      <div className="glass-card rounded-[28px] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#585066]">
            <FileCode2 className="w-4 h-4 text-purple-700" />
            <span>SHADOW WORKSPACE DIFF VIEWER (COW)</span>
          </div>
          <button
            onClick={handleStage}
            className="bg-[#1C1921] text-white px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer hover:bg-[#312B3B]"
          >
            Stage Sample Edit
          </button>
        </div>

        <div className="space-y-2">
          <input
            value={samplePath}
            onChange={(e) => setSamplePath(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl bg-white/80 border border-[#C7B5E2]/50 font-mono text-xs"
            placeholder="Relative file path..."
          />
          <textarea
            value={sampleContent}
            onChange={(e) => setSampleContent(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-[#C7B5E2]/50 font-mono text-xs"
          />
        </div>

        {stagedFiles.length === 0 ? (
          <div className="text-xs font-mono text-[#585066] py-4 text-center bg-white/50 rounded-2xl">
            No files currently staged in Shadow Overlay.
          </div>
        ) : (
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {stagedFiles.map((f) => (
              <div
                key={f.relative_path}
                className="bg-[#0F0C18] text-white rounded-2xl p-4 font-mono text-[11px] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-purple-300">{f.relative_path}</span>
                  <div className="flex gap-2">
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
                <pre className="whitespace-pre-wrap text-[10px] text-slate-300 bg-white/5 p-2.5 rounded-xl overflow-x-auto">
                  {f.diff}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Document Intelligence & RAG Query */}
      <div className="glass-card rounded-[28px] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#585066]">
            <FileText className="w-4 h-4 text-sky-700" />
            <span>DOCUMENT INTELLIGENCE &amp; SEMANTIC RAG</span>
          </div>
          <button
            onClick={handleIngestDoc}
            className="bg-[#1C1921] text-white px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#312B3B]"
          >
            <Upload className="w-3.5 h-3.5" /> Index Doc
          </button>
        </div>

        <div className="space-y-2">
          <input
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl bg-white/80 border border-[#C7B5E2]/50 font-mono text-xs"
            placeholder="Document title..."
          />
          <textarea
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 rounded-xl bg-white/80 border border-[#C7B5E2]/50 font-mono text-xs"
          />
        </div>

        <div className="flex gap-2">
          <input
            value={docQuery}
            onChange={(e) => setDocQuery(e.target.value)}
            className="flex-1 px-3 py-1.5 rounded-full bg-white/80 border border-[#C7B5E2]/50 font-mono text-xs"
            placeholder="Query semantic memory..."
          />
          <button
            onClick={handleQueryDocs}
            className="px-4 py-1.5 rounded-full bg-[#EBE4F7] text-[#1C1921] font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-white"
          >
            <Search className="w-3.5 h-3.5" /> Search
          </button>
        </div>

        {matches.length > 0 && (
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {matches.map((m, i) => (
              <div
                key={i}
                className="bg-white/80 border border-[#C7B5E2]/40 rounded-xl p-3 text-xs space-y-1"
              >
                <div className="flex justify-between font-mono font-bold text-[#1C1921]">
                  <span>{m.title}</span>
                  <span className="text-purple-700">Score: {m.similarity_score}</span>
                </div>
                <p className="text-[#585066] text-[11px]">{m.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
