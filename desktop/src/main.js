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

  try {
    const res = await fetch(`${backendUrl}/api/v1/health`);
    if (res.ok) {
      badge.textContent = "BACKEND ONLINE :8000";
      badge.className = "status-badge status-ok";
    } else {
      badge.textContent = `BACKEND HTTP ${res.status}`;
      badge.className = "status-badge status-warn";
    }
  } catch {
    badge.textContent = "BACKEND OFFLINE";
    badge.className = "status-badge status-err";
  }

  try {
    const st = await callNative("get_companion_status");
    renderCompanionStatus(st);
  } catch {
    // Non-desktop preview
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
