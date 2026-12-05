const ROUTE_TITLES = {
  hud: "COMPANION HUB",
  "/dashboard": "EXECUTIVE DASHBOARD",
  "/workflows": "AGENT WORKFLOW STUDIO",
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
  const backendUrl = (backendInput?.value || "http://127.0.0.1:8000").replace(/\/+$/, "");
  const badge = document.getElementById("backendStatusPill");
  let aw = null;

  try {
    const bridgeHealth = await callNative("check_backend_health", { backendUrl });
    if (bridgeHealth?.online) {
      badge.textContent = "BACKEND ONLINE :8000";
      badge.className = "status-badge status-ok";
      aw = bridgeHealth.active_workflow || null;
    }
  } catch {
    try {
      const res = await fetch(`${backendUrl}/api/v1/health`);
      if (res.ok) {
        badge.textContent = "BACKEND ONLINE :8000";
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
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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

async function previewWorkspaceFile(rel) {
  const diagHeader = document.getElementById("diagHeader");
  const diagBox = document.getElementById("diagBox");
  if (diagHeader) diagHeader.textContent = `PREVIEW: ${rel}`;
  try {
    const res = await callNative("read_project_file", { relativePath: rel });
    if (diagBox) diagBox.textContent = res.content || "(empty file)";
  } catch (err) {
    if (diagBox) diagBox.textContent = `[BLOCKED / ERROR] ${String(err)}`;
  }
}

async function handlePickFolder() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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
    if (diagHeader) {
      diagHeader.textContent = `SCAN RESULT: ${res.error_count} ERRORS · ${res.warning_count} WARNINGS (${res.scanned_files} FILES)`;
    }
    const lines = [
      `Project: ${res.project?.name} (${res.root_path})`,
      `Scanned: ${res.scanned_files} file(s) | Errors: ${res.error_count} | Warnings: ${res.warning_count}`,
      "",
    ];
    (res.diagnostics || []).forEach((d) => {
      lines.push(`[${d.severity.toUpperCase()}][${d.tool}] ${d.file}:${d.line}:${d.col} -> ${d.message}`);
      if (d.snippet) lines.push(`   ${d.snippet}`);
    });
    if ((res.diagnostics || []).length === 0) {
      lines.push("Zero syntax, JSON, or credential errors detected.");
    }
    (res.compiler_checks || []).forEach((c) => {
      lines.push("");
      lines.push(`[COMPILER: ${c.tool}] ok=${c.ok} rc=${c.returncode}`);
      if (c.summary) lines.push(c.summary);
    });
    if (diagBox) diagBox.textContent = lines.join("\n");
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
    const testOk = pa.test_passed ? "TESTING PASSED" : "CHECK WARNINGS";
    diffTitle.textContent = `SHADOW DIFF READY (${res.target_file || pa.target}) · ${testOk} · RISK: ${pa.risk_level || "MEDIUM"} (${pa.risk_score ?? "--"}/100)`;
    diffPre.textContent = pa.diff || res.staged?.diff || "Staged cleanly in Shadow overlay.";
    if (diagBox) {
      diagBox.textContent = `CodingAgent fixed ${res.target_file || pa.target} inside CoW Shadow Overlay.\nReal folder untouched until approved below or via Live Camera (Thumbs Up)!`;
    }
    return;
  }

  clarifyBox.style.display = "none";
  diffBox.style.display = "none";
  if (res.status === "explained") {
    const diagHeader = document.getElementById("diagHeader");
    if (diagHeader) diagHeader.textContent = `EXPLANATION: ${res.target_file || "WORKSPACE"}`;
    if (diagBox) diagBox.textContent = res.explanation || "No details available.";
    return;
  }
  if (diagBox) {
    diagBox.textContent = JSON.stringify(res, null, 2);
  }
}

async function handleRunAiFix() {
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
  const goal = (document.getElementById("inputFixPrompt")?.value || "").trim();
  const targetFile = (document.getElementById("inputTargetFile")?.value || "").trim();
  const requireClarification = Boolean(document.getElementById("chkClarifyFirst")?.checked);
  const diagBox = document.getElementById("diagBox");
  if (!goal) {
    if (diagBox) diagBox.textContent = "Enter a coding/fix prompt above first.";
    return;
  }
  if (diagBox) diagBox.textContent = "Running CodingAgent + TestingAgent in Shadow Workspace...";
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
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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
  const backendUrl = (document.getElementById("inputBackendUrl")?.value || "http://127.0.0.1:8000").trim();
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
