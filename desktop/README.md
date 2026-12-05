# HUNTR Lightweight Desktop Companion App

Theme-matched Windows native desktop wrapper (**#F5F2FA** lavender glassmorphism, **#1C1921** dark plum ink, **#583996** accent) aligned with PDF Sections 9, 12.1, 21.9 & 21.10.

## 1. Instant Lightweight Launch (~8 MB, Zero Compiler Required)
Double-click [`Launch_HUNTR_Desktop.bat`](./Launch_HUNTR_Desktop.bat) or run:

```powershell
.\backend\venv\Scripts\python.exe desktop\app.py
```

Uses Windows **Edge WebView2 (`pywebview`)** + **System Tray (`pystray`)** + real **`cryptography` Ed25519** outbound device pairing, with zero open listening ports on your machine and one-click access to:
- **Companion HUD** (1-Click Ed25519 Auto-Pair, Workspace Bridge, `.env` Denial Proof)
- **Live Camera & Risk Gate (`/approvals`)** (21-landmark MediaPipe gesture webcam)
- **3D Agent Universe (`/universe`)** (8 glowing robot orbs + Replay Theater)
- **Audit & Section 14 Evals (`/audit`)**

## 2. Optional Native Rust Tauri 2 Binary (`desktop/src-tauri/`)
When Visual Studio C++ Build Tools (`link.exe`) and ~4 GB free disk space are available:

```powershell
cd desktop
npm install
npm run build
```
