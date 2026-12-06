/* HUNTR Coucou Desktop Notch — Mochi Squircle Mascot + WAV Sounds + Web/Desktop Approval Sync */

const BACKEND_CANDIDATES = ["http://127.0.0.1:8010"];
let activeBackend = BACKEND_CANDIDATES[0];

// Coucou Mochi exact colors (from coucou/windows/src/mochi/engine.ts)
const MOCHI_STATES = {
  idle: { color: [0.902, 0.914, 0.933], tint: 0.0, eye: "pill", bounce: false, badge: null },
  working: { color: [0.231, 0.62, 1.0], tint: 0.35, eye: "pill", bounce: false, badge: "dots" },
  approval: { color: [0.961, 0.647, 0.141], tint: 0.36, eye: "wide", bounce: true, badge: "bang" },
  question: { color: [0.133, 0.827, 0.933], tint: 0.35, eye: "pill", bounce: false, badge: "question" },
  finished: { color: [0.204, 0.831, 0.6], tint: 0.25, eye: "happy", bounce: false, badge: "dot" },
  error: { color: [0.957, 0.314, 0.369], tint: 0.42, eye: "flat", bounce: false, badge: "dot" },
};

const BASE_TOP = [0.929, 0.929, 0.937];
const BASE_BOT = [0.769, 0.773, 0.792];

let currentState = "idle";
let isExpanded = false;
let userCollapsed = false;
let soundEnabled = true;
let lookX = 0;
let lookY = 0;
let isBlinking = false;
let pokeUntil = 0;
let pendingApproval = null;
let pendingCount = 0;
let activeWf = null;
let lastAlertKey = "";
let isDeciding = false;

// Coucou WAV Sound Engine (plays real copied .wav files from assets/sounds/)
const audioCache = {};
function playSound(name) {
  if (!soundEnabled) return;
  try {
    let audio = audioCache[name];
    if (!audio) {
      audio = new Audio(`assets/sounds/${name}.wav`);
      audioCache[name] = audio;
    }
    const clone = audio.cloneNode();
    clone.volume = 0.22;
    clone.play().catch(() => {});
  } catch {
    // Ignore autoplay blocks
  }
}

function mixRgb(a, b, t) {
  return [
    Math.round((a[0] + (b[0] - a[0]) * t) * 255),
    Math.round((a[1] + (b[1] - a[1]) * t) * 255),
    Math.round((a[2] + (b[2] - a[2]) * t) * 255),
  ];
}

function drawMochi(canvas, size) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const cfg = MOCHI_STATES[currentState] || MOCHI_STATES.idle;
  const now = performance.now();
  const isPoked = now < pokeUntil;
  const bounceY = cfg.bounce ? Math.sin(now * 0.008) * (size * 0.04) : Math.sin(now * 0.0025) * (size * 0.015);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = canvas.width;
  const pad = s * 0.14;
  const bw = s - pad * 2;
  const bh = s - pad * 2;
  const r = bw * 0.34;
  const x = pad;
  const y = pad + bounceY;

  // Body gradient (BASE_TOP -> BASE_BOT blended with state color)
  const topC = mixRgb(BASE_TOP, cfg.color, cfg.tint);
  const botC = mixRgb(BASE_BOT, cfg.color, cfg.tint * 0.9);
  const grad = ctx.createLinearGradient(x, y, x, y + bh);
  grad.addColorStop(0, `rgb(${topC[0]}, ${topC[1]}, ${topC[2]})`);
  grad.addColorStop(1, `rgb(${botC[0]}, ${botC[1]}, ${botC[2]})`);

  // Soft 3D drop glow & rim highlight
  ctx.save();
  if (cfg.tint > 0) {
    ctx.shadowColor = `rgba(${Math.round(cfg.color[0]*255)}, ${Math.round(cfg.color[1]*255)}, ${Math.round(cfg.color[2]*255)}, 0.45)`;
    ctx.shadowBlur = s * 0.12;
  }
  ctx.beginPath();
  ctx.roundRect(x, y, bw, bh, r);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Top-left specular highlight
  const spec = ctx.createRadialGradient(x + bw * 0.3, y + bh * 0.22, 0, x + bw * 0.3, y + bh * 0.22, bw * 0.55);
  spec.addColorStop(0, "rgba(255,255,255,0.55)");
  spec.addColorStop(1, "rgba(255,255,255,0)");
  ctx.beginPath();
  ctx.roundRect(x, y, bw, bh, r);
  ctx.fillStyle = spec;
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = Math.max(1, s * 0.02);
  ctx.stroke();

  // Soft rosy cheeks
  ctx.fillStyle = "rgba(244, 114, 182, 0.25)";
  const cheekY = y + bh * 0.59 + lookY * (bh * 0.04);
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.ellipse(x + bw * 0.5 + side * bw * 0.26, cheekY, bw * 0.075, bw * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Corner status badge (Coucou ! / ? / dot) on main canvas
  if (cfg.badge && s >= 90) {
    const bx = x + bw - s * 0.02;
    const by = y + bh - s * 0.02;
    const br = s * 0.11;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${Math.round(cfg.color[0]*255)}, ${Math.round(cfg.color[1]*255)}, ${Math.round(cfg.color[2]*255)})`;
    ctx.fill();
    ctx.strokeStyle = "#000";
    ctx.lineWidth = s * 0.025;
    ctx.stroke();
    if (cfg.badge === "bang" || cfg.badge === "question") {
      ctx.fillStyle = "#000";
      ctx.font = `900 ${Math.round(s * 0.13)}px system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(cfg.badge === "bang" ? "!" : "?", bx, by + 1);
    }
  }

  // Eyes (Coucou INK rgb(26,20,18))
  ctx.fillStyle = "rgb(26,20,18)";
  ctx.strokeStyle = "rgb(26,20,18)";
  const cx = x + bw * 0.5 + lookX * (bw * 0.08);
  const cy = y + bh * 0.46 + lookY * (bh * 0.06);
  const eyeSp = bw * 0.18;
  const ew = bw * 0.12;
  const eh = isBlinking ? bw * 0.025 : cfg.eye === "wide" ? bw * 0.19 : bw * 0.15;

  const eyeType = isPoked ? "line" : cfg.eye;

  [-1, 1].forEach((side) => {
    const ex = cx + side * eyeSp;
    if (eyeType === "happy") {
      ctx.lineWidth = Math.max(2, s * 0.045);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, cy + eh * 0.2, ew * 0.7, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (eyeType === "flat" || eyeType === "line") {
      ctx.lineWidth = Math.max(2, s * 0.045);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - ew * 0.7, cy);
      ctx.lineTo(ex + ew * 0.7, cy);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(ex - ew * 0.5, cy - eh * 0.5, ew, eh, ew * 0.5);
      ctx.fill();
    }
  });
}

function animationLoop() {
  drawMochi(document.getElementById("mochi-mini"), 56);
  drawMochi(document.getElementById("mochi-canvas"), 128);
  requestAnimationFrame(animationLoop);
}
requestAnimationFrame(animationLoop);

// Blink & mouse tracking
setInterval(() => {
  isBlinking = true;
  setTimeout(() => { isBlinking = false; }, 130);
}, 3600);

window.addEventListener("mousemove", (e) => {
  lookX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
  lookY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
});

async function setExpanded(nextExpanded, playSfx = true) {
  if (isExpanded === nextExpanded) return;
  isExpanded = nextExpanded;
  const island = document.getElementById("island");
  const compactBar = document.getElementById("compact-bar");
  const expandedBody = document.getElementById("expanded-body");

  if (nextExpanded) {
    island.classList.add("expanded");
    compactBar.classList.add("hidden");
    expandedBody.classList.remove("hidden");
    if (playSfx) playSound("open");
  } else {
    island.classList.remove("expanded");
    expandedBody.classList.add("hidden");
    compactBar.classList.remove("hidden");
    if (playSfx) playSound("close");
  }

  if (window.pywebview?.api?.resize_notch) {
    try {
      await window.pywebview.api.resize_notch({ expanded: nextExpanded });
    } catch {
      // Ignore if called in plain browser
    }
  }
}

async function fetchJson(path, options) {
  for (const base of [activeBackend, ...BACKEND_CANDIDATES.filter((b) => b !== activeBackend)]) {
    try {
      const res = await fetch(`${base}${path}`, options);
      if (res.ok) {
        activeBackend = base;
        return await res.json();
      }
    } catch {
      // Try next backend port
    }
  }
  return null;
}

function updateNotchUI() {
  const viewCard = document.getElementById("view-card");
  const compactTitle = document.getElementById("compact-title");
  const syncDot = document.getElementById("sync-dot");
  const whoDot = document.getElementById("who-dot");
  const whoName = document.getElementById("who-name");
  const whoSub = document.getElementById("who-sub");
  const riskBadge = document.getElementById("risk-badge");
  const cardCode = document.getElementById("card-code");
  const approvalActions = document.getElementById("approval-actions");
  const questionActions = document.getElementById("question-actions");

  viewCard.classList.remove("amber", "cyan");

  if (pendingApproval) {
    currentState = "approval";
    viewCard.classList.add("amber");
    compactTitle.textContent = pendingCount > 1
      ? `needs permission (${pendingCount})`
      : "needs permission";
    syncDot.className = "dot-approval";
    whoDot.style.background = "#f5a524";
    whoName.textContent = pendingApproval.kind === "email_draft" ? "Email Triage" : "HUNTR Agent";
    whoSub.textContent = "needs permission";
    riskBadge.textContent = pendingApproval.riskScore
      ? `${pendingApproval.riskLevel} · ${pendingApproval.riskScore}${pendingCount > 1 ? ` (1/${pendingCount})` : ""}`
      : pendingApproval.riskLevel;
    riskBadge.classList.remove("hidden");
    cardCode.textContent = `${pendingApproval.title} — ${pendingApproval.target}`;
    approvalActions.classList.remove("hidden");
    questionActions.classList.add("hidden");
  } else if (activeWf?.status === "awaiting_input") {
    currentState = "question";
    viewCard.classList.add("cyan");
    compactTitle.textContent = "question";
    syncDot.className = "dot-working";
    whoDot.style.background = "#22d3ee";
    whoName.textContent = "HUNTR Agent";
    whoSub.textContent = "asks";
    riskBadge.classList.add("hidden");
    cardCode.textContent = activeWf.clarifying_prompt || activeWf.goal || "Agent needs input";
    approvalActions.classList.add("hidden");
    questionActions.classList.remove("hidden");
  } else if (activeWf?.status === "executing" || activeWf?.status === "planning") {
    currentState = "working";
    compactTitle.textContent = "working";
    syncDot.className = "dot-working";
    whoDot.style.background = "#3b9eff";
    whoName.textContent = "HUNTR Agent";
    whoSub.textContent = activeWf.status;
    riskBadge.classList.add("hidden");
    cardCode.textContent = activeWf.goal || "Executing workflow...";
    approvalActions.classList.add("hidden");
    questionActions.classList.add("hidden");
  } else if (activeWf?.status === "completed") {
    currentState = "finished";
    compactTitle.textContent = "coucou";
    syncDot.className = "dot-idle";
    whoDot.style.background = "#22c55e";
    whoName.textContent = "HUNTR Agent";
    whoSub.textContent = "finished";
    riskBadge.classList.add("hidden");
    cardCode.textContent = activeWf.goal || "Workflow completed";
    approvalActions.classList.add("hidden");
    questionActions.classList.add("hidden");
  } else {
    currentState = "idle";
    compactTitle.textContent = "coucou";
    syncDot.className = "dot-idle";
    whoDot.style.background = "#6b7079";
    whoName.textContent = "HUNTR Agent";
    whoSub.textContent = "idle · watching Web & Desktop";
    riskBadge.classList.add("hidden");
    cardCode.textContent = `Synced with ${activeBackend} — no pending approvals.`;
    approvalActions.classList.add("hidden");
    questionActions.classList.add("hidden");
  }
}

async function pollBackend() {
  if (isDeciding) return;
  const [wfData, appData, mailData] = await Promise.all([
    fetchJson("/api/v1/workflows/active"),
    fetchJson("/api/v1/approvals/pending"),
    fetchJson("/api/v1/email-triage/status"),
  ]);
  if (isDeciding) return;

  activeWf = wfData?.active_workflow || null;
  const wfApprovals = Array.isArray(appData?.approvals) ? appData.approvals : [];
  const mailRun = mailData?.latest_run || null;
  const pendingDrafts = Array.isArray(mailRun?.drafts)
    ? mailRun.drafts.filter((d) => d.status === "awaiting_approval")
    : [];
  pendingCount = wfApprovals.length + pendingDrafts.length;

  if (wfApprovals.length > 0) {
    const first = wfApprovals[0];
    const pa = first.pending_action || {};
    pendingApproval = {
      kind: "workflow",
      id: first.workflow_id,
      title: pa.description || first.goal || "Action awaiting approval",
      target: pa.target || "workspace",
      riskLevel: pa.risk_level || "HIGH",
      riskScore: pa.risk_score,
    };
    const key = `wf:${pendingApproval.id}:${pendingApproval.title}`;
    if (lastAlertKey !== key) {
      lastAlertKey = key;
      userCollapsed = false;
      playSound("approval");
      await setExpanded(true, false);
    }
  } else if (pendingDrafts.length > 0 && mailRun) {
    const d = pendingDrafts[0];
    pendingApproval = {
      kind: "email_draft",
      id: d.draft_id,
      runId: mailRun.run_id,
      title: `Reply to ${d.recipient_name}: ${d.subject}`,
      target: d.to_email,
      riskLevel: d.risk_level || "HIGH",
      riskScore: d.risk_score,
    };
    const key = `draft:${pendingApproval.id}`;
    if (lastAlertKey !== key) {
      lastAlertKey = key;
      userCollapsed = false;
      playSound("approval");
      await setExpanded(true, false);
    }
  } else {
    pendingApproval = null;
    if (activeWf?.status === "awaiting_input") {
      const qKey = `q:${activeWf.workflow_id}:${activeWf.clarifying_prompt || ""}`;
      if (lastAlertKey !== qKey) {
        lastAlertKey = qKey;
        userCollapsed = false;
        playSound("question");
        await setExpanded(true, false);
      }
    } else {
      lastAlertKey = "";
    }
  }

  updateNotchUI();
}

async function handleDecision(decision) {
  if (!pendingApproval || isDeciding) return;
  isDeciding = true;
  const allowBtn = document.getElementById("allow-btn");
  const denyBtn = document.getElementById("deny-btn");
  allowBtn.disabled = true;
  denyBtn.disabled = true;
    if (decision === "approved") allowBtn.querySelector("span").textContent = "Allowing...";
  else denyBtn.querySelector("span").textContent = "Denying...";

  try {
    let result = null;
    if (pendingApproval.kind === "workflow") {
      result = await fetchJson(`/api/v1/approvals/${pendingApproval.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason: `Desktop Coucou Notch ${decision}` }),
      });
    } else if (pendingApproval.runId) {
      result = await fetchJson(
        `/api/v1/email-triage/runs/${pendingApproval.runId}/drafts/${pendingApproval.id}/decide`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            use_real_smtp: decision === "approved",
            reason: `Desktop Coucou Notch ${decision}`,
          }),
        }
      );
    }

    if (result !== null) {
      playSound(decision === "approved" ? "approve" : "error");
      pendingApproval = null;
      lastAlertKey = "";
      await setExpanded(false, false);
    } else {
      playSound("error");
    }
  } finally {
    isDeciding = false;
    allowBtn.disabled = false;
    denyBtn.disabled = false;
    allowBtn.querySelector("span").textContent = "Allow";
    denyBtn.querySelector("span").textContent = "Deny";
    await pollBackend();
  }
}

// Wire UI events
document.getElementById("compact-bar").addEventListener("click", () => {
  userCollapsed = false;
  setExpanded(true, true);
});

document.getElementById("collapse-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  userCollapsed = true;
  setExpanded(false, true);
});

document.getElementById("mute-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  soundEnabled = !soundEnabled;
  e.currentTarget.textContent = soundEnabled ? "🔊" : "🔇";
  if (soundEnabled) playSound("blip");
});

document.getElementById("open-console-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  playSound("blip");
  window.pywebview?.api?.navigate_web_route?.({ route: "/approvals" });
});

document.querySelector(".bot-stage").addEventListener("click", () => {
  pokeUntil = performance.now() + 900;
  playSound("slap");
});

document.getElementById("allow-btn").addEventListener("click", () => handleDecision("approved"));
document.getElementById("deny-btn").addEventListener("click", () => handleDecision("rejected"));

window.addEventListener("keydown", (e) => {
  if (!pendingApproval || isDeciding) return;
  if (e.key === "y" || e.key === "Y") handleDecision("approved");
  if (e.key === "n" || e.key === "N") handleDecision("rejected");
});

document.getElementById("question-send-btn").addEventListener("click", async () => {
  const input = document.getElementById("question-input");
  const answer = input.value.trim();
  if (!activeWf?.workflow_id || !answer) return;
  await fetchJson(`/api/v1/workflows/${activeWf.workflow_id}/provide-input`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answer }),
  });
  input.value = "";
  playSound("send");
  await setExpanded(false, false);
  await pollBackend();
});

playSound("greet");
pollBackend();
setInterval(pollBackend, 2500);
