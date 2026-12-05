use ed25519_dalek::SigningKey;
use rand::rngs::OsRng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, State, Url,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[derive(Default)]
struct CompanionState {
    device_id: Option<String>,
    device_name: String,
    public_key: String,
    fingerprint: String,
    paired: bool,
    backend_url: String,
    web_url: String,
    workspace_root: String,
}

#[derive(Serialize)]
struct CompanionStatus {
    os: String,
    paired: bool,
    device_id: Option<String>,
    device_name: String,
    public_key: String,
    fingerprint: String,
    backend_url: String,
    web_url: String,
    workspace_root: String,
}

#[derive(Serialize)]
struct LocalTaskResult {
    ok: bool,
    operation: String,
    target: String,
    risk_level: String,
    risk_score: f64,
    output: String,
}

#[derive(Deserialize)]
struct PairRequestResp {
    pairing_code: String,
}

#[derive(Deserialize)]
struct PairConfirmResp {
    device: PairDeviceInfo,
}

#[derive(Deserialize)]
struct PairDeviceInfo {
    device_id: String,
    fingerprint: String,
}

#[derive(Deserialize)]
struct WhatIfResp {
    risk_score: Option<f64>,
    risk_level: Option<String>,
    requires_approval: Option<bool>,
}

fn generate_ed25519_material() -> (String, String) {
    let mut csprng = OsRng;
    let signing_key = SigningKey::generate(&mut csprng);
    let verifying_key = signing_key.verifying_key();
    let pub_hex = hex::encode(verifying_key.as_bytes());
    let pub_key_str = format!("ssh-ed25519 {}", pub_hex);
    let mut hasher = Sha256::new();
    hasher.update(pub_key_str.as_bytes());
    let fp_hex = hex::encode(hasher.finalize());
    let fingerprint = format!("ed25519:{}", &fp_hex[..16]);
    (pub_key_str, fingerprint)
}

fn is_forbidden_path(target: &str) -> bool {
    let lower = target.to_lowercase().replace('\\', "/");
    let blocked = [".env", ".pem", ".key", ".ssh", "id_rsa", "id_ed25519", "secrets.json", ".."];
    blocked.iter().any(|b| lower.contains(b))
}

fn resolve_safe_target(workspace_root: &str, target: &str) -> Result<PathBuf, String> {
    if is_forbidden_path(target) {
        return Err("Access denied: secret files and path traversal are blocked by Companion Core.".into());
    }
    let root = Path::new(workspace_root)
        .canonicalize()
        .map_err(|e| format!("Invalid workspace root: {e}"))?;
    let clean_rel = target.trim().trim_start_matches(['/', '\\']);
    let candidate = if clean_rel.is_empty() || clean_rel == "." {
        root.clone()
    } else {
        root.join(clean_rel)
    };
    let canonical = candidate
        .canonicalize()
        .map_err(|e| format!("Target path error: {e}"))?;
    if !canonical.starts_with(&root) {
        return Err("Boundary violation: target escapes authorized workspace root.".into());
    }
    Ok(canonical)
}

#[tauri::command]
fn get_companion_status(state: State<Mutex<CompanionState>>) -> CompanionStatus {
    let s = state.lock().unwrap();
    CompanionStatus {
        os: std::env::consts::OS.to_string(),
        paired: s.paired,
        device_id: s.device_id.clone(),
        device_name: s.device_name.clone(),
        public_key: s.public_key.clone(),
        fingerprint: s.fingerprint.clone(),
        backend_url: s.backend_url.clone(),
        web_url: s.web_url.clone(),
        workspace_root: s.workspace_root.clone(),
    }
}

#[tauri::command]
fn pair_companion_device(
    backend_url: String,
    pairing_code: String,
    state: State<Mutex<CompanionState>>,
) -> Result<CompanionStatus, String> {
    let pub_key = {
        let mut s = state.lock().unwrap();
        s.backend_url = backend_url.trim_end_matches('/').to_string();
        if s.public_key.is_empty() {
            let (k, fp) = generate_ed25519_material();
            s.public_key = k;
            s.fingerprint = fp;
        }
        s.public_key.clone()
    };

    let url = format!("{}/api/v1/auth/pair/confirm", backend_url.trim_end_matches('/'));
    let resp = ureq::post(&url)
        .send_json(ureq::json!({
            "pairing_code": pairing_code.trim(),
            "public_key": pub_key,
        }))
        .map_err(|e| format!("Backend pairing request failed: {e}"))?;

    let parsed: PairConfirmResp = resp
        .into_json()
        .map_err(|e| format!("Malformed pairing response: {e}"))?;

    let mut s = state.lock().unwrap();
    s.device_id = Some(parsed.device.device_id);
    s.fingerprint = parsed.device.fingerprint;
    s.paired = true;

    Ok(CompanionStatus {
        os: std::env::consts::OS.to_string(),
        paired: s.paired,
        device_id: s.device_id.clone(),
        device_name: s.device_name.clone(),
        public_key: s.public_key.clone(),
        fingerprint: s.fingerprint.clone(),
        backend_url: s.backend_url.clone(),
        web_url: s.web_url.clone(),
        workspace_root: s.workspace_root.clone(),
    })
}

#[tauri::command]
fn request_and_auto_pair(
    backend_url: String,
    device_name: String,
    state: State<Mutex<CompanionState>>,
) -> Result<CompanionStatus, String> {
    let base = backend_url.trim_end_matches('/').to_string();
    {
        let mut s = state.lock().unwrap();
        s.device_name = if device_name.trim().is_empty() {
            "HUNTR-Tauri-Desktop".into()
        } else {
            device_name.trim().to_string()
        };
    }

    let req_url = format!("{base}/api/v1/auth/pair/request");
    let resp = ureq::post(&req_url)
        .send_json(ureq::json!({
            "user_id": "desktop-operator",
            "device_name": device_name.trim(),
        }))
        .map_err(|e| format!("Could not reach backend for pairing code: {e}"))?;

    let parsed: PairRequestResp = resp
        .into_json()
        .map_err(|e| format!("Invalid pair/request payload: {e}"))?;

    pair_companion_device(base, parsed.pairing_code, state)
}

#[tauri::command]
fn run_local_companion_task(
    backend_url: String,
    operation: String,
    target: String,
    state: State<Mutex<CompanionState>>,
) -> Result<LocalTaskResult, String> {
    let workspace_root = {
        let s = state.lock().unwrap();
        s.workspace_root.clone()
    };

    if is_forbidden_path(&target) {
        return Err("Blocked by Companion Security Core: secret files & path traversal denied.".into());
    }

    // Consult Policy Gateway Risk Engine before executing any local OS operation
    let base = backend_url.trim_end_matches('/');
    let what_if_url = format!("{base}/api/v1/governance/what-if");
    let policy_resp = ureq::post(&what_if_url)
        .send_json(ureq::json!({
            "operation": "read",
            "target_resource": target,
            "mode": "devops",
        }))
        .map_err(|e| format!("Policy Gateway unreachable (fail-closed): {e}"))?;

    let verdict: WhatIfResp = policy_resp
        .into_json()
        .map_err(|e| format!("Invalid Policy Gateway response: {e}"))?;

    let risk_score = verdict.risk_score.unwrap_or(100.0);
    let risk_level = verdict.risk_level.unwrap_or_else(|| "HIGH".into());
    if verdict.requires_approval.unwrap_or(false) {
        return Err(format!(
            "Risk Gate triggered ({risk_level}, score {risk_score:.1}). Approve inside Web/Camera Gate first."
        ));
    }

    let output = match operation.as_str() {
        "list_dir" => {
            let safe_dir = resolve_safe_target(&workspace_root, &target)?;
            let mut entries = Vec::new();
            for item in std::fs::read_dir(&safe_dir).map_err(|e| e.to_string())? {
                if let Ok(entry) = item {
                    let name = entry.file_name().to_string_lossy().to_string();
                    let kind = if entry.path().is_dir() { "dir" } else { "file" };
                    entries.push(format!("[{kind}] {name}"));
                }
            }
            entries.sort();
            entries.join("\n")
        }
        "git_status" => {
            let out = Command::new("git")
                .arg("status")
                .arg("--short")
                .current_dir(&workspace_root)
                .output()
                .map_err(|e| format!("git status failed: {e}"))?;
            String::from_utf8_lossy(&out.stdout).to_string()
        }
        "system_info" => {
            format!(
                "OS: {} ({})\nWorkspace: {}",
                std::env::consts::OS,
                std::env::consts::ARCH,
                workspace_root
            )
        }
        "open_workspace" => {
            let safe_dir = resolve_safe_target(&workspace_root, ".")?;
            #[cfg(target_os = "windows")]
            {
                Command::new("explorer")
                    .arg(&safe_dir)
                    .spawn()
                    .map_err(|e| format!("Explorer launch failed: {e}"))?;
            }
            format!("Opened workspace folder: {}", safe_dir.display())
        }
        _ => return Err(format!("Operation '{operation}' is not in Companion allow-list.")),
    };

    Ok(LocalTaskResult {
        ok: true,
        operation,
        target,
        risk_level,
        risk_score,
        output,
    })
}

#[tauri::command]
fn trigger_kill_switch(backend_url: String) -> Result<String, String> {
    let base = backend_url.trim_end_matches('/');
    let list_url = format!("{base}/api/v1/workflows");
    let resp = ureq::get(&list_url)
        .call()
        .map_err(|e| format!("Could not query workflows: {e}"))?;
    let json: serde_json::Value = resp.into_json().map_err(|e| e.to_string())?;
    let mut stopped_count = 0usize;
    if let Some(arr) = json.get("workflows").and_then(|w| w.as_array()) {
        for wf in arr {
            let status = wf.get("status").and_then(|s| s.as_str()).unwrap_or("");
            if status != "completed" && status != "stopped" {
                if let Some(id) = wf.get("id").and_then(|s| s.as_str()) {
                    let ks_url = format!("{base}/api/v1/workflows/{id}/kill-switch");
                    let _ = ureq::post(&ks_url).send_json(ureq::json!({
                        "tier": 3,
                        "reason": "Desktop Global Kill Switch (Ctrl+Shift+K)"
                    }));
                    stopped_count += 1;
                }
            }
        }
    }
    Ok(format!("Tier-3 Kill Switch executed across {stopped_count} active workflow(s)."))
}

#[tauri::command]
fn navigate_web_route(route: String, app: tauri::AppHandle, state: State<Mutex<CompanionState>>) -> Result<(), String> {
    let base = {
        let s = state.lock().unwrap();
        s.web_url.trim_end_matches('/').to_string()
    };
    let target_str = if route == "hud" {
        "tauri://localhost/index.html".to_string()
    } else {
        format!("{base}{}", if route.starts_with('/') { route } else { format!("/{route}") })
    };
    let parsed = Url::parse(&target_str).map_err(|e| format!("Invalid URL {target_str}: {e}"))?;
    if let Some(win) = app.get_webview_window("main") {
        win.navigate(parsed).map_err(|e| e.to_string())?;
        let _ = win.show();
        let _ = win.set_focus();
    }
    Ok(())
}

fn open_route_from_tray(app: &tauri::AppHandle, route: &str) {
    let base = {
        let state = app.state::<Mutex<CompanionState>>();
        let s = state.lock().unwrap();
        s.web_url.trim_end_matches('/').to_string()
    };
    let target = if route == "hud" {
        "tauri://localhost/index.html".to_string()
    } else {
        format!("{base}{route}")
    };
    if let Ok(parsed) = Url::parse(&target) {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.navigate(parsed);
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let (pub_key, fp) = generate_ed25519_material();
    let default_root = std::env::current_dir()
        .map(|p| {
            if p.ends_with("src-tauri") {
                p.parent().and_then(|d| d.parent()).unwrap_or(&p).to_path_buf()
            } else if p.ends_with("desktop") {
                p.parent().unwrap_or(&p).to_path_buf()
            } else {
                p
            }
        })
        .unwrap_or_else(|_| PathBuf::from("."));

    let initial_state = CompanionState {
        device_id: None,
        device_name: "HUNTR-Desktop-Tauri2".into(),
        public_key: pub_key,
        fingerprint: fp,
        paired: false,
        backend_url: "http://127.0.0.1:8000".into(),
        web_url: "http://127.0.0.1:3000".into(),
        workspace_root: default_root.to_string_lossy().to_string(),
    };

    let kill_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyK);

    tauri::Builder::default()
        .manage(Mutex::new(initial_state))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &kill_shortcut && event.state() == ShortcutState::Pressed {
                        let backend_url = {
                            let st = app.state::<Mutex<CompanionState>>();
                            let guard = st.lock().unwrap();
                            guard.backend_url.clone()
                        };
                        let res = trigger_kill_switch(backend_url);
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                        let _ = app.emit("kill-switch-triggered", res.unwrap_or_else(|e| e));
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let _ = app.global_shortcut().register(kill_shortcut);

            let hud_item = MenuItem::with_id(app, "hud", "Companion Launchpad", true, None::<&str>)?;
            let dash_item = MenuItem::with_id(app, "dashboard", "Executive Dashboard", true, None::<&str>)?;
            let uni_item = MenuItem::with_id(app, "universe", "3D Agent Universe", true, None::<&str>)?;
            let wf_item = MenuItem::with_id(app, "workflows", "Workflow Studio", true, None::<&str>)?;
            let cam_item = MenuItem::with_id(app, "approvals", "Live Camera & Risk Gate", true, None::<&str>)?;
            let aud_item = MenuItem::with_id(app, "audit", "Audit & Section 14 Evals", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let kill_item = MenuItem::with_id(app, "kill", "Emergency Kill Switch (Ctrl+Shift+K)", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit HUNTR Console", true, None::<&str>)?;

            let menu = Menu::with_items(
                app,
                &[
                    &hud_item,
                    &dash_item,
                    &uni_item,
                    &wf_item,
                    &cam_item,
                    &aud_item,
                    &sep,
                    &kill_item,
                    &quit_item,
                ],
            )?;

            if let Some(icon) = app.default_window_icon().cloned() {
                TrayIconBuilder::new()
                    .icon(icon)
                    .menu(&menu)
                    .tooltip("HUNTR Multi-Agent Desktop Console")
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "hud" => open_route_from_tray(app, "hud"),
                        "dashboard" => open_route_from_tray(app, "/dashboard"),
                        "universe" => open_route_from_tray(app, "/universe"),
                        "workflows" => open_route_from_tray(app, "/workflows"),
                        "approvals" => open_route_from_tray(app, "/approvals"),
                        "audit" => open_route_from_tray(app, "/audit"),
                        "kill" => {
                            let backend_url = {
                                let st = app.state::<Mutex<CompanionState>>();
                                let g = st.lock().unwrap();
                                g.backend_url.clone()
                            };
                            let msg = trigger_kill_switch(backend_url).unwrap_or_else(|e| e);
                            let _ = app.emit("kill-switch-triggered", msg);
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            if let Some(win) = tray.app_handle().get_webview_window("main") {
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        }
                    })
                    .build(app)?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_companion_status,
            pair_companion_device,
            request_and_auto_pair,
            run_local_companion_task,
            trigger_kill_switch,
            navigate_web_route,
        ])
        .run(tauri::generate_context!())
        .expect("error while running HUNTR Tauri desktop application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ed25519_material_matches_backend_format() {
        let (pub_key, fp) = generate_ed25519_material();
        assert!(pub_key.starts_with("ssh-ed25519 "));
        assert!(pub_key.len() > 40);
        assert!(fp.starts_with("ed25519:"));
        assert_eq!(fp.len(), "ed25519:".len() + 16);
    }

    #[test]
    fn security_core_blocks_secrets_and_traversal() {
        assert!(is_forbidden_path(".env"));
        assert!(is_forbidden_path("backend/.env.local"));
        assert!(is_forbidden_path(".ssh/id_rsa"));
        assert!(is_forbidden_path("secrets.json"));
        assert!(is_forbidden_path("../etc/passwd"));
        assert!(!is_forbidden_path("web/src/app/dashboard/page.tsx"));
    }

    #[test]
    fn resolve_safe_target_enforces_workspace_root() {
        let err = resolve_safe_target(".", "backend/.env");
        assert!(err.is_err());
    }
}
