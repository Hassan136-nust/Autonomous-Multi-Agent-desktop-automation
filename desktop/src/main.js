async function callTauri(cmd, args = {}) {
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
    const st = await callTauri("get_companion_status");
    renderCompanionStatus(st);
  } catch {
    // Non-Tauri browser preview fallback
  }
}

function renderCompanionStatus(st) {
  const pill = document.getElementById("pairStatePill");
  const fp = document.getElementById("fingerprintText");
  const box = document.getElementById("pairDetailsBox");

  fp.textContent = st.fingerprint || "ed25519:pending";
  if (st.paired) {
    pill.textContent = `PAIRED (${st.device_id})`;
    pill.className = "status-badge status-ok";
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
  } else {
    pill.textContent = "UNPAIRED DEVICE";
    pill.className = "status-badge status-warn";
    box.textContent = `Device Key Ready: ${st.fingerprint}\nWorkspace Root: ${st.workspace_root}\nClick "1-Click Auto-Pair" or paste 6-digit code from /settings.`;
  }
}

async function openRoute(route) {
  try {
    await callTauri("navigate_web_route", { route });
  } catch {
    const url = route === "hud" ? "index.html" : `http://127.0.0.1:3000${route}`;
    window.location.href = url;
  }
}

async function runLocalTask(operation, target) {
  const backendUrl = document.getElementById("inputBackendUrl").value.trim();
  const box = document.getElementById("localTaskBox");
  box.textContent = `Evaluating '${operation}' on '${target}' via Policy Gateway...`;
  try {
    const res = await callTauri("run_local_companion_task", {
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
  const backendUrl = document.getElementById("inputBackendUrl").value.trim();
  const box = document.getElementById("localTaskBox");
  try {
    const msg = await callTauri("trigger_kill_switch", { backendUrl });
    box.textContent = `[TIER-3 KILL SWITCH]\n${msg}`;
  } catch (err) {
    box.textContent = `Kill Switch error: ${String(err)}`;
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  refreshHealthAndStatus();
  window.addEventListener("pywebviewready", refreshHealthAndStatus);
  setInterval(refreshHealthAndStatus, 5000);

  document.querySelectorAll("[data-route]").forEach((el) => {
    el.addEventListener("click", () => {
      const r = el.getAttribute("data-route");
      if (r) openRoute(r);
    });
  });

  document.getElementById("btnOpenDashboard")?.addEventListener("click", () => openRoute("/dashboard"));
  document.getElementById("btnOpenCamera")?.addEventListener("click", () => openRoute("/approvals"));
  document.getElementById("btnKillHeader")?.addEventListener("click", handleKillSwitch);
  document.getElementById("btnKillSidebar")?.addEventListener("click", handleKillSwitch);

  document.getElementById("btnAutoPair")?.addEventListener("click", async () => {
    const backendUrl = document.getElementById("inputBackendUrl").value.trim();
    try {
      const st = await callTauri("request_and_auto_pair", {
        backendUrl,
        deviceName: "HUNTR-Tauri2-Workstation",
      });
      renderCompanionStatus(st);
    } catch (err) {
      document.getElementById("pairDetailsBox").textContent = `Pairing failed: ${String(err)}`;
    }
  });

  document.getElementById("btnManualPair")?.addEventListener("click", async () => {
    const backendUrl = document.getElementById("inputBackendUrl").value.trim();
    const pairingCode = document.getElementById("inputPairCode").value.trim();
    if (!pairingCode) return;
    try {
      const st = await callTauri("pair_companion_device", { backendUrl, pairingCode });
      renderCompanionStatus(st);
    } catch (err) {
      document.getElementById("pairDetailsBox").textContent = `Pairing failed: ${String(err)}`;
    }
  });

  document.getElementById("btnLocalList")?.addEventListener("click", () => runLocalTask("list_dir", "."));
  document.getElementById("btnLocalGit")?.addEventListener("click", () => runLocalTask("git_status", "repo"));
  document.getElementById("btnLocalOpen")?.addEventListener("click", () => runLocalTask("open_workspace", "."));
  document.getElementById("btnTestBlockEnv")?.addEventListener("click", () => runLocalTask("list_dir", "backend/.env"));

  const listen = window.__TAURI__?.event?.listen || null;
  if (listen) {
    listen("kill-switch-triggered", (event) => {
      const box = document.getElementById("localTaskBox");
      if (box) box.textContent = `[GLOBAL HOTKEY Ctrl+Shift+K]\n${event.payload}`;
    });
  }
});
