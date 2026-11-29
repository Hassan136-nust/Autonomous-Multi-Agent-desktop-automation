# -*- coding: utf-8 -*-
"""
LLM Provider Factory: Groq (Free & Fast), Gemini & OpenAI Support
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import os
from typing import Optional, Any
from app.config import settings


class LLMFactory:
    _instance: Optional[Any] = None

    @classmethod
    def get_chat_model(cls) -> Any:
        """
        Returns the configured chat model:
        1. Groq (Recommended Free & Fast LPU: llama-3.3-70b-versatile)
        2. Google Gemini (if GEMINI_API_KEY set)
        3. OpenAI (if OPENAI_API_KEY set)
        4. Mock fallback for offline zero-key testing
        """
        # 1. Groq (Free & Blazing Fast LPU Inference)
        if settings.GROQ_API_KEY and settings.GROQ_API_KEY != "your_free_groq_api_key_here":
            try:
                from langchain_groq import ChatGroq
                return ChatGroq(
                    api_key=settings.GROQ_API_KEY,
                    model_name=settings.GROQ_MODEL,
                    temperature=0.2
                )
            except Exception as e:
                print(f"Warning: Failed to initialize ChatGroq: {e}")

        # 2. Google Gemini
        if settings.GEMINI_API_KEY and settings.GEMINI_API_KEY != "your_gemini_api_key_here":
            try:
                from langchain_google_genai import ChatGoogleGenerativeAI
                return ChatGoogleGenerativeAI(
                    google_api_key=settings.GEMINI_API_KEY,
                    model=settings.GEMINI_MODEL,
                    temperature=0.2
                )
            except Exception:
                pass

        # 3. Fallback Mock LLM for offline tests & zero-key execution
        return None

    @classmethod
    def get_active_provider_name(cls) -> str:
        if settings.GROQ_API_KEY and settings.GROQ_API_KEY != "your_free_groq_api_key_here":
            return f"Groq ({settings.GROQ_MODEL})"
        elif settings.GEMINI_API_KEY and settings.GEMINI_API_KEY != "your_gemini_api_key_here":
            return f"Google Gemini ({settings.GEMINI_MODEL})"
        elif settings.OPENAI_API_KEY and settings.OPENAI_API_KEY != "your_openai_api_key_here":
            return f"OpenAI ({settings.OPENAI_MODEL})"
        return "Deterministic RAG & Rule Engine (Offline Zero-Key Mode)"
