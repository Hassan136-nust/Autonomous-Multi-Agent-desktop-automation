# -*- coding: utf-8 -*-
"""
Playwright Browser Automation Driver
Provides headless/headed browser navigation, DOM text extraction, and screenshot capture
for autonomous web tasks with SSRF/scheme validation.
"""

import os
from typing import Dict, Any, Optional
from urllib.parse import urlparse


class BrowserDriver:
    """Async Playwright browser automation driver with graceful fallback if Playwright is not installed."""

    ALLOWED_SCHEMES = {"http", "https"}

    @classmethod
    def validate_url(cls, url: str) -> None:
        parsed = urlparse(url)
        if parsed.scheme not in cls.ALLOWED_SCHEMES:
            raise ValueError(f"Blocked URL scheme '{parsed.scheme}'. Only http/https allowed.")
        if parsed.hostname in {"localhost", "127.0.0.1", "0.0.0.0", "169.254.169.254"}:
            raise ValueError(f"Blocked internal/metadata host: {parsed.hostname}")

    @classmethod
    async def fetch_page(cls, url: str, screenshot_path: Optional[str] = None) -> Dict[str, Any]:
        cls.validate_url(url)
        try:
            from playwright.async_api import async_playwright
        except ImportError:
            return {
                "status": "unavailable",
                "url": url,
                "reason": "Playwright package not installed; install with `pip install playwright && playwright install chromium`.",
            }

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            try:
                page = await browser.new_page()
                await page.goto(url, wait_until="domcontentloaded", timeout=15000)
                title = await page.title()
                text_content = await page.inner_text("body")
                if screenshot_path:
                    os.makedirs(os.path.dirname(screenshot_path), exist_ok=True)
                    await page.screenshot(path=screenshot_path, full_page=False)
                return {
                    "status": "success",
                    "url": url,
                    "title": title,
                    "text_excerpt": text_content[:2000],
                    "screenshot_path": screenshot_path,
                }
            finally:
                await browser.close()
