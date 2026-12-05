# -*- coding: utf-8 -*-
"""
Server Startup Script: Launches FastAPI + Socket.IO Server
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import os
import sys

# Ensure backend root is always in python path regardless of where it is run from
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)
os.chdir(BASE_DIR)

import uvicorn
from app.config import settings

if __name__ == "__main__":
    print("=" * 70)
    print(f"🚀 Starting {settings.APP_NAME}")
    print(f"📡 API Gateway Listening on: http://{settings.HOST}:{settings.PORT}")
    print(f"📖 Interactive Swagger Docs: http://localhost:{settings.PORT}/docs")
    print(f"🌐 WebSocket / Socket.IO Feed: ws://localhost:{settings.PORT}/socket.io")
    print("=" * 70)

    uvicorn.run(
        "app.main:asgi_app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
        reload_excludes=[
            ".shadow_overlay/*",
            "**/.shadow_overlay/*",
            ".shadow_backups/*",
            "**/.shadow_backups/*",
            "shadow_workspaces/*",
            "sandbox/*",
            "tests/*",
        ],
        log_level="info"
    )
