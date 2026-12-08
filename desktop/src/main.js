const ROUTE_TITLES = {
  hud: "COMPANION HUB",
  "/dashboard": "EXECUTIVE DASHBOARD",
  "/workflows": "AGENT WORKFLOW STUDIO",
  "/github": "GITHUB WORKSPACE",
  "/github/verified-fix": "VERIFIED FIXES",
  "/meeting-prep": "MEETING PREPARATION",
  "/routines": "DESKTOP ROUTINES",
  "/universe": "3D AGENT UNIVERSE",
  "/approvals": "LIVE CAMERA & RISK GATE",
  "/audit": "AUDIT LEDGER & SECTION 14 EVALS",
  "/settings": "GOVERNANCE & PAIRING",
};

async function callNative(cmd, args = {}) {
  const tauriInvoke = window.__TAURI__?.core?.invoke;
  if (tauriInvoke) {
    return await tauriInvoke(cmd, args);
  }
  const pyApi = window.pywebview?.api;
  if (pyApi && typeof pyApi[cmd] === "function") {
    return await pyApi[cmd](args);
  }
  throw new Error("Running outside Desktop WebView runtime");
}

function switchDesktopRoute(route) {
  const hudView = document.getElementById("hudView");
  const frame = document.getElementById("consoleFrame");
  const badge = document.getElementById("activeScreenBadge");

  document.querySelectorAll(".nav-btn[data-route]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-route") === route);
  });

  if (badge) {
    badge.textContent = ROUTE_TITLES[route] || route.toUpperCase();
  }

  if (route === "hud") {
    frame.classList.remove("active");
    hudView.classList.remove("hidden");
    return;
  }

  const suffix = route.startsWith("/") ? route : `/${route}`;
  const targetUrl = `http://127.0.0.1:3000${suffix}?desktop=1`;
  if (frame.getAttribute("src") !== targetUrl) {
    frame.setAttribute("src", targetUrl);
  }
  hudView.classList.add("hidden");
  frame.classList.add("active");
}

// Expose globally so Python tray menu can invoke window.switchDesktopRoute(...)
window.switchDesktopRoute = switchDesktopRoute;

function renderCompanionStatus(st) {
  const pill = document.getElementById("pairStatePill");
  const topPill = document.getElementById("topPairPill");
  const fp = document.getElementById("fingerprintText");
  const box = document.getElementById("pairDetailsBox");

  if (fp) fp.textContent = st.fingerprint || "ed25519:pending";
  if (st.paired) {
    if (pill) {
      pill.textContent = `PAIRED (${st.device_id})`;
      pill.className = "status-badge status-ok";
    }
    if (topPill) {
      topPill.textContent = `PAIRED · ${st.device_id}`;
      topPill.className = "status-badge status-ok";
    }
    if (box) {
      box.textContent = JSON.stringify(
        {
          status: "CONNECTED (OUTBOUND ONLY)",
          device_id: st.device_id,
          device_name: st.device_name,
          fingerprint: st.fingerprint,
          workspace_root: st.workspace_root,
        },
        null,
        2
      );
    }
  } else {
    if (pill) {
      pill.textContent = "UNPAIRED DEVICE";
      pill.className = "status-badge status-warn";
    }
    if (topPill) {
      topPill.textContent = "UNPAIRED DEVICE";
      topPill.className = "status-badge status-warn";
    }
    if (box) {
      box.textContent = `Device Key Ready: ${st.fingerprint}\nWorkspace Root: ${st.workspace_root}\nClick "1-Click Auto-Pair" or enter a 6-digit code.`;
    }
  }
}

async function refreshHealthAndStatus() {
  const backendInput = document.getElementById("inputBackendUrl");
  const backendUrl = (backendInput?.value || "http://127.0.0.1:8010").replace(/\/+$/, "");
  const badge = document.getElementById("backendStatusPill");
  let aw = null;

  try {
    const bridgeHealth = await callNative("check_backend_health", { backendUrl });
    if (bridgeHealth?.online) {
      badge.textContent = "BACKEND ONLINE :8010";
      badge.className = "status-badge status-ok";
      aw = bridgeHealth.active_workflow || null;
    }
  } catch {
    try {
      const res = await fetch(`${backendUrl}/api/v1/health`);
      if (res.ok) {
        badge.textContent = "BACKEND ONLINE :8010";
        badge.className = "status-badge status-ok";
      } else {
        badge.textContent = `BACKEND HTTP ${res.status}`;
        badge.className = "status-badge status-warn";
      }
      const wfRes = await fetch(`${backendUrl}/api/v1/workflows/active`);
      if (wfRes.ok) {
        aw = (await wfRes.json())?.active_workflow || null;
      }
    } catch {
      badge.textContent = "BACKEND OFFLINE";
      badge.className = "status-badge status-err";
    }
  }

  try {
    const st = await callNative("get_companion_status");
    renderCompanionStatus(st);
  } catch {
    // Non-desktop preview
  }

  // Live Cross-App Sync with Web Console / Floating Camera Gate
  if (aw && aw.workflow_id && aw.workflow_id === activeFixWorkflowId) {
    if (aw.status === "completed" && document.getElementById("diffGateBox")?.style.display !== "none") {
      document.getElementById("diffGateBox").style.display = "none";
      const promoted = aw.artifacts?.promoted_files || [];
      const diagBox = document.getElementById("diagBox");
      if (diagBox) {
        diagBox.textContent = `[LIVE SYNC · APPROVED VIA CAMERA / WEB]\nPromoted ${promoted.length} file(s): ${promoted.join(", ")}`;
      }
      if (activeProjectId) {
        handleScanErrors(false);
      }
    }
  }
}

async function runAutoPair() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  try {
    const st = await callNative("request_and_auto_pair", {
      backendUrl,
      deviceName: "HUNTR-Desktop-Workstation",
    });
    renderCompanionStatus(st);
  } catch (err) {
    const box = document.getElementById("pairDetailsBox");
    if (box) box.textContent = `Pairing failed: ${String(err)}`;
  }
}

async function runLocalTask(operation, target) {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  const box = document.getElementById("localTaskBox");
  box.textContent = `Evaluating '${operation}' on '${target}' via Policy Gateway...`;
  try {
    const res = await callNative("run_local_companion_task", {
      backendUrl,
      operation,
      target,
    });
    box.textContent = `[ALLOWED · ${res.risk_level} (${res.risk_score}/100)]\n\n${res.output}`;
  } catch (err) {
    box.textContent = `[BLOCKED BY COMPANION SECURITY]\n${String(err)}`;
  }
}

async function handleKillSwitch() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  switchDesktopRoute("hud");
  const box = document.getElementById("localTaskBox");
  try {
    const msg = await callNative("trigger_kill_switch", { backendUrl });
    if (box) box.textContent = `[TIER-3 KILL SWITCH]\n${msg}`;
  } catch (err) {
    if (box) box.textContent = `Kill Switch error: ${String(err)}`;
  }
}

let activeProjectId = null;

function renderOpenedProject(proj, files = []) {
  const topProj = document.getElementById("activeProjectPill");
  const pathInput = document.getElementById("inputFolderPath");
  const treeHeader = document.getElementById("fileTreeHeader");
  const treeList = document.getElementById("fileTreeList");

  if (proj) {
    activeProjectId = proj.id;
    if (topProj) topProj.textContent = `${proj.name} (${files.length} files)`;
    if (pathInput && proj.root_path) pathInput.value = proj.root_path;
  }

  if (treeHeader) {
    treeHeader.textContent = `WORKSPACE FILES (${files.length})`;
  }
  if (treeList) {
    treeList.innerHTML = "";
    if (files.length === 0) {
      treeList.textContent = "No readable non-secret files found in this folder.";
      return;
    }
    files.slice(0, 80).forEach((rel) => {
      const item = document.createElement("button");
      item.type = "button";
      item.textContent = rel;
      item.style.cssText =
        "text-align:left;border:none;background:rgba(235,227,247,0.55);padding:5px 9px;border-radius:9px;cursor:pointer;font-family:inherit;font-size:11px;color:#1C1921;";
      item.addEventListener("click", () => previewWorkspaceFile(rel));
      treeList.appendChild(item);
    });
  }
}

function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

let liveStreamTimer = null;

function highlightActiveTreeFile(targetRel) {
  const treeList = document.getElementById("fileTreeList");
  if (!treeList) return;
  Array.from(treeList.querySelectorAll("button")).forEach((btn) => {
    const isMatch = btn.textContent === targetRel;
    btn.style.background = isMatch ? "#1C1921" : "rgba(235,227,247,0.55)";
    btn.style.color = isMatch ? "#FFFFFF" : "#1C1921";
    if (isMatch) btn.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
}

function formatDiffLineHtml(line) {
  const escaped = escHtml(line);
  if (line.startsWith("+") && !line.startsWith("+++")) {
    return `<div style="background:rgba(16,185,129,0.18);color:#86EFAC;padding:1px 6px;border-left:3px solid #10B981;">${escaped}</div>`;
  }
  if (line.startsWith("-") && !line.startsWith("---")) {
    return `<div style="background:rgba(244,63,94,0.18);color:#FDA4AF;padding:1px 6px;border-left:3px solid #F43F5E;">${escaped}</div>`;
  }
  if (line.startsWith("@@")) {
    return `<div style="color:#C4B5FD;font-weight:700;padding:2px 6px;">${escaped}</div>`;
  }
  return `<div style="color:#CBD5E1;padding:1px 6px;">${escaped}</div>`;
}

function streamLiveFileChanges(targetFile, diffText, proposedText, stageText) {
  if (liveStreamTimer) {
    clearInterval(liveStreamTimer);
    liveStreamTimer = null;
  }
  highlightActiveTreeFile(targetFile);

  const diagHeader = document.getElementById("diagHeader");
  const diagBox = document.getElementById("diagBox");
  if (diagHeader) diagHeader.textContent = `LIVE AI EDITOR: ${targetFile}`;
  if (!diagBox) return;

  const lines = (diffText && diffText !== "No textual differences" ? diffText : proposedText || "").split("\n");
  diagBox.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span class="tag-pill" style="background:#EBE4F7;color:#583996;">${escHtml(targetFile)}</span>
        <span id="liveStreamBadge" class="status-badge status-warn">STREAMING AI EDITS...</span>
      </div>
      <div id="liveCodeStreamPre" style="background:#161224;border-radius:12px;padding:10px;font-family:ui-monospace,Menlo,monospace;font-size:11px;line-height:1.45;overflow-x:auto;max-height:185px;overflow-y:auto;"></div>
    </div>
  `;

  const pre = document.getElementById("liveCodeStreamPre");
  const badge = document.getElementById("liveStreamBadge");
  let idx = 0;

  const step = () => {
    if (!pre) return;
    const chunkEnd = Math.min(lines.length, idx + 2);
    for (let i = idx; i < chunkEnd; i++) {
      pre.insertAdjacentHTML("beforeend", formatDiffLineHtml(lines[i]));
    }
    pre.scrollTop = pre.scrollHeight;
    idx = chunkEnd;
    if (idx >= lines.length) {
      clearInterval(liveStreamTimer);
      liveStreamTimer = null;
      if (badge) {
        badge.textContent = stageText || "STAGED IN SHADOW · READY FOR APPROVAL";
        badge.className = "status-badge status-ok";
      }
    }
  };
  step();
  if (lines.length > 2) {
    liveStreamTimer = setInterval(step, 40);
  }
}

function renderFormattedCodePreview(title, content) {
  const diagHeader = document.getElementById("diagHeader");
  const diagBox = document.getElementById("diagBox");
  const lines = String(content || "").split("\n").length;
  if (diagHeader) diagHeader.textContent = `FILE PREVIEW: ${title} (${lines} LINES)`;
  if (!diagBox) return;
  diagBox.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <span class="tag-pill">${escHtml(title)}</span>
      <span style="font-size:10.5px;color:#585066;">${lines} lines</span>
    </div>
    <pre style="margin:0;background:#161224;color:#E2E8F0;padding:12px;border-radius:12px;overflow-x:auto;font-size:11px;line-height:1.5;">${escHtml(content || "(empty file)")}</pre>
  `;
}

function renderFormattedExplanation(res) {
  const diagHeader = document.getElementById("diagHeader");
  const diagBox = document.getElementById("diagBox");
  const file = res.target_file || "Workspace File";
  const lineCount = res.line_count ? `${res.line_count} lines` : "";
  if (diagHeader) diagHeader.textContent = `EXPLANATION: ${file}`;
  if (!diagBox) return;

  const classesHtml = (res.classes || [])
    .map((c) => {
      const methods = (c.methods || []).map((m) => `<span class="tag-pill" style="background:#fff;">.${escHtml(m)}()</span>`).join(" ");
      return `<div style="margin-top:4px;"><span class="tag-pill" style="background:#1C1921;color:#fff;">class ${escHtml(c.name)}</span> ${methods}</div>`;
    })
    .join("");

  const funcsHtml = (res.functions || [])
    .map((fn) => `<span class="tag-pill" style="background:#fff;">def ${escHtml(fn)}()</span>`)
    .join(" ");

  const previewText = res.source_preview || res.explanation || "";
  diagBox.innerHTML = `
    <div style="font-family:'Inter','Segoe UI',sans-serif;display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;">
        <span class="tag-pill" style="background:#EBE4F7;color:#583996;">${escHtml(file)}</span>
        ${lineCount ? `<span class="status-badge status-ok">${escHtml(lineCount)}</span>` : ""}
      </div>
      <div style="background:#F5F2FA;border:1px solid rgba(199,181,226,0.65);border-radius:12px;padding:10px 12px;font-size:12px;line-height:1.55;color:#1C1921;">
        ${escHtml(res.summary || res.explanation || "")}
      </div>
      ${classesHtml ? `<div><div class="section-label" style="margin-bottom:4px;">Classes &amp; Methods</div>${classesHtml}</div>` : ""}
      ${funcsHtml ? `<div><div class="section-label" style="margin-bottom:4px;">Functions</div><div style="display:flex;flex-wrap:wrap;gap:4px;">${funcsHtml}</div></div>` : ""}
      ${previewText ? `<pre style="margin:0;background:#161224;color:#E2E8F0;padding:12px;border-radius:12px;overflow-x:auto;font-family:ui-monospace,Menlo,monospace;font-size:11px;line-height:1.5;">${escHtml(previewText)}</pre>` : ""}
    </div>
  `;
}

function renderFormattedDiagnostics(res) {
  const diagHeader = document.getElementById("diagHeader");
  const diagBox = document.getElementById("diagBox");
  if (diagHeader) {
    diagHeader.textContent = `SCAN RESULT: ${res.error_count} ERRORS · ${res.warning_count} WARNINGS (${res.scanned_files} FILES)`;
  }
  if (!diagBox) return;

  const diagCards = (res.diagnostics || [])
    .map((d) => {
      const isErr = d.severity === "error";
      const badgeCls = isErr ? "status-err" : "status-warn";
      return `
        <div style="background:#fff;border:1px solid rgba(199,181,226,0.6);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="status-badge ${badgeCls}">${escHtml(d.severity.toUpperCase())} · ${escHtml(d.tool)}</span>
            <span style="font-size:11px;font-weight:700;color:#583996;">${escHtml(d.file)}:${d.line}:${d.col}</span>
          </div>
          <div style="font-family:'Inter','Segoe UI',sans-serif;font-size:12px;color:#1C1921;">${escHtml(d.message)}</div>
          ${d.snippet ? `<pre style="margin:0;background:#161224;color:#F8FAFC;padding:6px 8px;border-radius:8px;overflow-x:auto;font-size:10.5px;">${escHtml(d.snippet)}</pre>` : ""}
        </div>
      `;
    })
    .join("");

  const compCards = (res.compiler_checks || [])
    .map((c) => `
      <div style="background:#F8FAFC;border:1px solid rgba(199,181,226,0.5);border-radius:10px;padding:8px;font-size:11px;">
        <strong>${escHtml(c.tool)}</strong> · <span class="status-badge ${c.ok ? "status-ok" : "status-err"}">${c.ok ? "PASSED" : "FAILED"} (rc=${c.returncode})</span>
        ${c.summary ? `<pre style="margin-top:6px;white-space:pre-wrap;font-size:10.5px;">${escHtml(c.summary)}</pre>` : ""}
      </div>
    `)
    .join("");

  diagBox.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
        <span class="tag-pill">${escHtml(res.project?.name || "Workspace")}</span>
        <span class="status-badge ${res.error_count === 0 ? "status-ok" : "status-err"}">${res.error_count} Errors</span>
        <span class="status-badge status-warn">${res.warning_count} Warnings</span>
        <span class="tag-pill">${res.scanned_files} Files Scanned</span>
      </div>
      ${diagCards || `<div class="status-badge status-ok" style="width:fit-content;">Zero syntax, JSON, or credential errors detected.</div>`}
      ${compCards}
    </div>
  `;
}

async function previewWorkspaceFile(rel) {
  try {
    const res = await callNative("read_project_file", { relativePath: rel });
    renderFormattedCodePreview(rel, res.content || "");
  } catch (err) {
    const diagBox = document.getElementById("diagBox");
    if (diagBox) diagBox.innerHTML = `<span class="status-badge status-err">BLOCKED / ERROR</span><div style="margin-top:6px;">${escHtml(String(err))}</div>`;
  }
}

async function handlePickFolder() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  const diagBox = document.getElementById("diagBox");
  try {
    const res = await callNative("pick_and_open_project", { backendUrl });
    if (res && !res.cancelled) {
      renderOpenedProject(res.project, res.files || []);
      if (diagBox) {
        diagBox.textContent = `Opened project "${res.project.name}" at ${res.workspace_root} and synced to Backend & Web Console.`;
      }
      // Refresh iframe if open on a workspace screen
      const frame = document.getElementById("consoleFrame");
      if (frame && frame.classList.contains("active")) {
        frame.setAttribute("src", frame.getAttribute("src"));
      }
    }
  } catch (err) {
    if (diagBox) diagBox.textContent = `Open folder failed: ${String(err)}`;
  }
}

async function handleLoadPath() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  const folderPath = (document.getElementById("inputFolderPath")?.value || "").trim();
  const diagBox = document.getElementById("diagBox");
  if (!folderPath) return;
  try {
    const res = await callNative("open_project_by_path", { backendUrl, folderPath });
    renderOpenedProject(res.project, res.files || []);
    if (diagBox) {
      diagBox.textContent = `Opened "${res.project.name}" (${(res.files || []).length} safe files indexed).`;
    }
  } catch (err) {
    if (diagBox) diagBox.textContent = `[BLOCKED / INVALID PATH]\n${String(err)}`;
  }
}

async function handleScanErrors(runCompilers) {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  const diagHeader = document.getElementById("diagHeader");
  const diagBox = document.getElementById("diagBox");
  if (diagHeader) diagHeader.textContent = runCompilers ? "SCANNING AST + PYTEST / TSC..." : "SCANNING CODE ERRORS...";
  if (diagBox) diagBox.textContent = "Running deterministic error checks...";
  try {
    const res = await callNative("scan_project_errors", {
      backendUrl,
      projectId: activeProjectId,
      runCompilers,
    });
    renderFormattedDiagnostics(res);
  } catch (err) {
    if (diagBox) diagBox.textContent = `Scan failed: ${String(err)}`;
  }
}

let activeFixWorkflowId = null;
let selectedClarifyFile = null;

function renderFixState(res) {
  const clarifyBox = document.getElementById("clarifyBox");
  const clarifyQ = document.getElementById("clarifyQuestion");
  const clarifyChips = document.getElementById("clarifyChips");
  const diffBox = document.getElementById("diffGateBox");
  const diffTitle = document.getElementById("diffGateTitle");
  const diffPre = document.getElementById("diffGatePre");
  const diagBox = document.getElementById("diagBox");

  if (!res) return;
  if (res.workflow_id) activeFixWorkflowId = res.workflow_id;

  if (res.status === "awaiting_input") {
    clarifyBox.style.display = "block";
    diffBox.style.display = "none";
    const cp = res.clarifying_prompt || {};
    clarifyQ.textContent = cp.question || "Agent requests clarification:";
    clarifyChips.innerHTML = "";
    selectedClarifyFile = null;
    (cp.candidate_files || []).forEach((fname) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.textContent = fname;
      chip.className = "btn btn-glass";
      chip.style.padding = "4px 10px";
      chip.style.fontSize = "10.5px";
      chip.addEventListener("click", () => {
        selectedClarifyFile = fname;
        document.getElementById("inputClarifyAnswer").value = `Fix ${fname}`;
      });
      clarifyChips.appendChild(chip);
    });
    if (diagBox) {
      diagBox.textContent = `Workflow ${res.workflow_id.slice(0, 8)} paused for user clarification.`;
    }
    return;
  }

  if (res.status === "awaiting_approval") {
    clarifyBox.style.display = "none";
    diffBox.style.display = "block";
    const pa = res.pending_approval || {};
    const targetFile = res.target_file || pa.target || "workspace_file";
    const diffStr = pa.diff || res.staged?.diff || "Staged cleanly in Shadow overlay.";
    const testOk = pa.test_passed ? "TESTING PASSED" : "CHECK WARNINGS";
    diffTitle.textContent = `SHADOW DIFF READY (${targetFile}) · ${testOk} · RISK: ${pa.risk_level || "MEDIUM"} (${pa.risk_score ?? "--"}/100)`;
    diffPre.innerHTML = diffStr.split("\n").map(formatDiffLineHtml).join("");
    streamLiveFileChanges(
      targetFile,
      diffStr,
      res.proposed_content || "",
      "SHADOW PATCH READY · APPROVE BELOW OR VIA CAMERA"
    );
    return;
  }

  clarifyBox.style.display = "none";
  diffBox.style.display = "none";
  if (res.status === "explained") {
    renderFormattedExplanation(res);
    return;
  }
  if (diagBox) {
    diagBox.innerHTML = `<div class="status-badge status-ok">${escHtml(String(res.status || "DONE").toUpperCase())}</div><div style="margin-top:6px;">${escHtml(res.message || res.summary || "Action completed.")}</div>`;
  }
}

async function handleRunAiFix() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  const goal = (document.getElementById("inputFixPrompt")?.value || "").trim();
  const targetFile = (document.getElementById("inputTargetFile")?.value || "").trim();
  const requireClarification = Boolean(document.getElementById("chkClarifyFirst")?.checked);
  const diagBox = document.getElementById("diagBox");
  if (!goal) {
    if (diagBox) diagBox.textContent = "Enter a coding/fix prompt above first.";
    return;
  }
  // Open matching file immediately in real time while AI inspects & patches
  const candidateBtns = Array.from(document.querySelectorAll("#fileTreeList button"));
  const normalizedGoal = goal.replace(/\\/g, "/");
  const matchedBtn = candidateBtns.find((b) => {
    const rel = b.textContent || "";
    return (targetFile && rel === targetFile) || normalizedGoal.includes(rel) || normalizedGoal.includes(rel.split("/").pop());
  });
  if (matchedBtn) {
    highlightActiveTreeFile(matchedBtn.textContent);
    await previewWorkspaceFile(matchedBtn.textContent);
    const diagHeader = document.getElementById("diagHeader");
    if (diagHeader) diagHeader.textContent = `AI INSPECTING LIVE: ${matchedBtn.textContent}`;
  } else if (diagBox) {
    diagBox.innerHTML = `<div class="status-badge status-warn">AI INSPECTING WORKSPACE IN REAL TIME...</div>`;
  }
  try {
    const res = await callNative("run_workspace_fix_prompt", {
      backendUrl,
      projectId: activeProjectId,
      goal,
      targetFile: targetFile || null,
      requireClarification,
    });
    renderFixState(res);
  } catch (err) {
    if (diagBox) diagBox.textContent = `AI Fix error: ${String(err)}`;
  }
}

async function handleSendClarify() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  const answer = (document.getElementById("inputClarifyAnswer")?.value || "").trim();
  if (!activeFixWorkflowId || !answer) return;
  try {
    const res = await callNative("submit_workflow_input", {
      backendUrl,
      workflowId: activeFixWorkflowId,
      answer,
      selectedFile: selectedClarifyFile,
    });
    renderFixState(res);
  } catch (err) {
    document.getElementById("diagBox").textContent = `Clarification error: ${String(err)}`;
  }
}

async function handleDiffDecision(decision) {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8010").trim();
  const diagBox = document.getElementById("diagBox");
  if (!activeFixWorkflowId) return;
  try {
    const res = await callNative("decide_shadow_diff", {
      backendUrl,
      workflowId: activeFixWorkflowId,
      decision,
    });
    document.getElementById("diffGateBox").style.display = "none";
    if (diagBox) {
      diagBox.textContent = `[${decision.toUpperCase()}]\n${res.message || JSON.stringify(res)}`;
    }
    if (decision === "approved" && activeProjectId) {
      await handleScanErrors(false);
    }
  } catch (err) {
    if (diagBox) diagBox.textContent = `Decision error: ${String(err)}`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  refreshHealthAndStatus();
  window.addEventListener("pywebviewready", refreshHealthAndStatus);
  setInterval(refreshHealthAndStatus, 5000);

  document.querySelectorAll("[data-route]").forEach((el) => {
    el.addEventListener("click", () => {
      const r = el.getAttribute("data-route");
      if (r) switchDesktopRoute(r);
    });
  });

  document.getElementById("btnKillHeader")?.addEventListener("click", handleKillSwitch);
  document.getElementById("btnKillSidebar")?.addEventListener("click", handleKillSwitch);
  document.getElementById("btnAutoPair")?.addEventListener("click", runAutoPair);
  document.getElementById("btnQuickPairTop")?.addEventListener("click", runAutoPair);
  document.getElementById("btnPickFolder")?.addEventListener("click", handlePickFolder);
  document.getElementById("btnOpenFolderTop")?.addEventListener("click", handlePickFolder);
  document.getElementById("btnLoadPath")?.addEventListener("click", handleLoadPath);
  document.getElementById("btnScanStatic")?.addEventListener("click", () => handleScanErrors(false));
  document.getElementById("btnScanCompilers")?.addEventListener("click", () => handleScanErrors(true));
  document.getElementById("btnRunAiFix")?.addEventListener("click", handleRunAiFix);
  document.getElementById("btnSendClarify")?.addEventListener("click", handleSendClarify);
  document.getElementById("btnApproveDiff")?.addEventListener("click", () => handleDiffDecision("approved"));
  document.getElementById("btnRejectDiff")?.addEventListener("click", () => handleDiffDecision("rejected"));

  document.getElementById("btnManualPair")?.addEventListener("click", async () => {
    const backendUrl = document.getElementById("inputBackendUrl").value.trim();
    const pairingCode = document.getElementById("inputPairCode").value.trim();
    if (!pairingCode) return;
    try {
      const st = await callNative("pair_companion_device", { backendUrl, pairingCode });
      renderCompanionStatus(st);
    } catch (err) {
      document.getElementById("pairDetailsBox").textContent = `Pairing failed: ${String(err)}`;
    }
  });

  document.getElementById("btnLocalList")?.addEventListener("click", () => runLocalTask("list_dir", "."));
  document.getElementById("btnLocalGit")?.addEventListener("click", () => runLocalTask("git_status", "repo"));
  document.getElementById("btnLocalOpen")?.addEventListener("click", () => runLocalTask("open_workspace", "."));
  document.getElementById("btnTestBlockEnv")?.addEventListener("click", () => runLocalTask("list_dir", "backend/.env"));
});
