# -*- coding: utf-8 -*-
"""
Playwright Browser Automation Driver
Provides headless ephemeral browser navigation, DOM text extraction,
SSRF/egress domain validation, and Untrusted Content Shield tagging.
"""

import ipaddress
import os
from typing import Dict, Any, Optional
from urllib.parse import urlparse

from app.risk_engine.egress_policy import egress_gateway
from app.agents.security import SecurityAgent


class BrowserDriver:
    """Async Playwright browser automation driver with SSRF, egress, and injection defenses."""

    ALLOWED_SCHEMES = {"http", "https"}

    @classmethod
    def validate_url(cls, url: str) -> None:
        parsed = urlparse(url)
        if parsed.scheme not in cls.ALLOWED_SCHEMES:
            raise ValueError(f"Blocked URL scheme '{parsed.scheme}'. Only http/https allowed.")
        host = (parsed.hostname or "").lower()
        if host in {"localhost", "127.0.0.1", "0.0.0.0", "169.254.169.254", "::1"}:
            raise ValueError(f"Blocked internal/metadata host: {host}")
        try:
            ip = ipaddress.ip_address(host)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                raise ValueError(f"Blocked private/reserved IP address: {host}")
        except ValueError as exc:
            if "Blocked private" in str(exc):
                raise

        egress = egress_gateway.check_url(url)
        if not egress.get("allowed"):
            raise PermissionError(egress.get("reason", f"Domain '{host}' blocked by Egress Policy"))

    @classmethod
    async def fetch_page(cls, url: str, screenshot_path: Optional[str] = None) -> Dict[str, Any]:
        cls.validate_url(url)
        try:
            from playwright.async_api import async_playwright
        except ImportError:
            return {
                "status": "unavailable",
                "url": url,
                "untrusted_tagged": True,
                "reason": "Playwright package not installed; install with `pip install playwright && playwright install chromium`.",
            }

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            try:
                # Ephemeral context: zero cookies or saved credentials
                context = await browser.new_context(accept_downloads=False)
                page = await context.new_page()
                await page.goto(url, wait_until="domcontentloaded", timeout=15000)
                title = await page.title()
                raw_text = (await page.inner_text("body"))[:2500]
                injections = SecurityAgent.scan_for_injections(raw_text)
                if injections:
                    return {
                        "status": "blocked_prompt_injection",
                        "url": url,
                        "threats_detected": injections,
                        "untrusted_tagged": True,
                    }

                if screenshot_path:
                    os.makedirs(os.path.dirname(screenshot_path), exist_ok=True)
                    await page.screenshot(path=screenshot_path, full_page=False)

                tagged = f"<untrusted_web_data source=\"{url}\">\n{SecurityAgent.redact_credentials(raw_text)}\n</untrusted_web_data>"
                return {
                    "status": "success",
                    "url": url,
                    "title": title,
                    "text_excerpt": tagged,
                    "untrusted_tagged": True,
                    "screenshot_path": screenshot_path,
                }
            finally:
                await browser.close()
