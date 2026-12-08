"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";

type Preview = { source: string; target: string; moved: boolean; revision: string; risk_level: string };

export function FileOrganizationDemo() {
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function reviewOrApprove() {
    setBusy(true);
    setError("");
    try {
      const result = preview
        ? await apiFetch<Preview>("/api/v1/file-demo/approve", {
            method: "POST", body: JSON.stringify({ revision: preview.revision }),
          })
        : await apiFetch<Preview>("/api/v1/file-demo");
      setPreview(result);
    } catch {
      setPreview(undefined);
      setError("Could not load the current file location. Sign in and review again.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="rounded-2xl border border-purple-200 bg-white p-4 space-y-2">
    <h3 className="font-semibold">Organize a sample file</h3>
    <p className="text-sm">Move meeting notes from the sample inbox into Documents. You can undo the move.</p>
    {preview && <p aria-live="polite" className="text-sm">
      Current location: <code>{preview.source}</code><br/>
      Proposed destination: <code>{preview.target}</code> · Risk: {preview.risk_level}
    </p>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy} onClick={reviewOrApprove} className="rounded-full bg-purple-800 px-4 py-2 text-sm text-white">
      {busy ? "Checking file…" : !preview ? "Preview move" : preview.moved ? "Approve undo" : "Approve move"}
    </button>
  </section>;
}
