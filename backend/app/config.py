# -*- coding: utf-8 -*-
"""
Application Configuration and Environment Settings
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import os
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field


class Settings(BaseSettings):
    # Application Info
    APP_NAME: str = "Orbii"
    APP_VERSION: str = "2.0.0"
    APP_ENV: str = "development"
    DEBUG: bool = True
    PORT: int = 8000
    HOST: str = "0.0.0.0"

    # Security & Tokens
    SECRET_KEY: str = "dev_secret_key_change_in_production_super_secure_32chars_min!"
    ALGORITHM: str = "HS256"
    BROWSER_SESSION_DAYS: int = Field(default=365, ge=1, le=400)
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./data/chief_of_staff.db"

    # Redis Broker (Optional, falls back to in-memory)
    REDIS_URL: str = "redis://localhost:6379/0"

    # AI Model Providers & Keys
    GROQ_API_KEY: str = Field(default="", description="Groq API Key (Free, fast LPU inference)")
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GEMINI_API_KEY: str = Field(default="", description="Google Gemini API Key")
    GEMINI_MODEL: str = "gemini-1.5-pro-latest"
    OPENAI_API_KEY: str = Field(default="", description="OpenAI API Key")
    OPENAI_MODEL: str = "gpt-4o"
    ANTHROPIC_API_KEY: str = Field(default="", description="Anthropic API Key")
    TAVILY_API_KEY: str = Field(default="", description="Tavily Web Search API Key")

    # Execution & Sandboxing Safety
    ALLOWED_WORKSPACE_ROOTS: str = "C:\\D Data\\HCI\\sandbox,C:\\D Data\\HCI\\workspace"
    ENABLE_TOUCHLESS_GESTURES: bool = True
    DWELL_TIME_SECONDS: float = 1.5

    # Email Triage Automation (loaded from .env, never hardcoded)
    SMTP_HOST: str = ""
    SMTP_PORT: int = 465
    SMTP_SECURE: bool = True
    SMTP_EMAIL: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM: str = ""
    IMAP_HOST: str = ""
    IMAP_PORT: int = 993
    IMAP_EMAIL: str = ""
    IMAP_PASS: str = ""
    GITHUB_CLIENT_ID: str = ""
    GITHUB_CLIENT_SECRET: str = ""
    GITHUB_TOKEN_KEY: str = ""
    GITHUB_CALLBACK_URL: str = "http://localhost:8000/api/v1/github/callback"
    GITHUB_WEB_URL: str = "http://localhost:3000/github"
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = ""

    # Risk Engine Formula Weights (w1 to w5 sum to 1.0)
    WEIGHT_SEVERITY: float = 0.30
    WEIGHT_IRREVERSIBILITY: float = 0.25
    WEIGHT_SCOPE: float = 0.20
    WEIGHT_SENSITIVITY: float = 0.15
    WEIGHT_UNCERTAINTY: float = 0.10

    # Risk Level Thresholds
    THRESHOLD_LOW_MAX: float = 24.0
    THRESHOLD_MEDIUM_MAX: float = 49.0
    THRESHOLD_HIGH_MAX: float = 74.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    @property
    def allowed_roots_list(self) -> List[str]:
        return [r.strip() for r in self.ALLOWED_WORKSPACE_ROOTS.split(",") if r.strip()]


settings = Settings()
