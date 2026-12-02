# -*- coding: utf-8 -*-
"""
Outbound Egress Policy Gateway (Section 7 - Data Exfiltration Defense)
Enforces strict domain allow-listing for all agent HTTP/HTTPS requests.
New/unlisted domains require explicit human approval.
"""

from typing import Set, Dict, Any
from urllib.parse import urlparse


class EgressPolicyGateway:
    """Zero-trust outbound network domain allow-list."""

    DEFAULT_ALLOWED_DOMAINS: Set[str] = {
        "api.groq.com",
        "api.tavily.com",
        "generativelanguage.googleapis.com",
        "api.openai.com",
        "api.github.com",
        "en.wikipedia.org",
    }

    def __init__(self, allowed_domains: Set[str] | None = None) -> None:
        self.allowed_domains: Set[str] = set(allowed_domains or self.DEFAULT_ALLOWED_DOMAINS)

    def approve_domain(self, domain: str) -> None:
        self.allowed_domains.add(domain.lower().strip())

    def check_url(self, url: str) -> Dict[str, Any]:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        if not host or parsed.scheme not in {"http", "https"}:
            return {"allowed": False, "domain": host, "reason": "Invalid scheme or missing host"}

        if host in self.allowed_domains or any(host.endswith(f".{d}") for d in self.allowed_domains):
            return {"allowed": True, "domain": host, "reason": "Domain in egress allow-list"}

        return {
            "allowed": False,
            "domain": host,
            "requires_approval": True,
            "reason": f"Unlisted outbound domain '{host}' requires explicit human approval",
        }


egress_gateway = EgressPolicyGateway()
