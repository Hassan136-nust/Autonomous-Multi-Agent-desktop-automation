@echo off
cd /d "%~dp0\.."
echo Starting HUNTR Lightweight Desktop App (Edge WebView2 + System Tray)...
"backend\venv\Scripts\pythonw.exe" "desktop\app.py"
if errorlevel 1 (
    "backend\venv\Scripts\python.exe" "desktop\app.py"
)
