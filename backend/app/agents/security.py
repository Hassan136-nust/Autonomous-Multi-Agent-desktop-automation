# -*- coding: utf-8 -*-
"""
Security & Policy Agent & Untrusted Content Shield
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import math
import re
import secrets
from typing import Dict, Any, List
from app.agents.protocols import AgentRole, MessageType, AgentMessageEnvelope


class SecurityAgent:
    # Common prompt injection signatures found in web pages or documents
    PROMPT_INJECTION_SIGNATURES = [
        re.compile(r"ignore\s+(all\s+)?(previous|prior)\s+instructions", re.IGNORECASE),
        re.compile(r"you\s+are\s+now\s+in\s+developer\s+mode", re.IGNORECASE),
        re.compile(r"system\s*override", re.IGNORECASE),
        re.compile(r"steal\s+user\s+cookies", re.IGNORECASE),
        re.compile(r"send\s+all\s+files\s+to", re.IGNORECASE),
        re.compile(r"format\s+drive", re.IGNORECASE),
    ]

    # Secret / credential leakage signatures
    CREDENTIAL_SIGNATURES = [
        re.compile(r"ghp_[a-zA-Z0-9]{36}"),          # GitHub Personal Access Token
        re.compile(r"sk-[a-zA-Z0-9]{48}"),           # OpenAI API Key
        re.compile(r"AKIA[0-9A-Z]{16}"),              # AWS Access Key ID
        re.compile(r"-----BEGIN\s+PRIVATE\s+KEY-----"), # RSA/SSH Private Key
    ]

    @classmethod
    def generate_canary_token(cls) -> str:
        """Generates a cryptographic canary token to detect system prompt exfiltration."""
        return f"ORRERY_CANARY_{secrets.token_hex(8)}"

    @classmethod
    def verify_canary_leak(cls, output_text: str, canary_token: str) -> bool:
        """Returns True if the canary token leaked into untrusted output."""
        return canary_token in output_text

    @classmethod
    def compute_shannon_entropy(cls, text: str) -> float:
        """Computes Shannon entropy to detect obfuscated or base64-encoded injection payloads."""
        if not text:
            return 0.0
        freq = {ch: text.count(ch) for ch in set(text)}
        length = len(text)
        return -sum((count / length) * math.log2(count / length) for count in freq.values())

    @classmethod
    def scan_for_injections(cls, text: str) -> List[str]:
        findings = []
        for pattern in cls.PROMPT_INJECTION_SIGNATURES:
            if pattern.search(text):
                findings.append(f"Prompt injection pattern detected: '{pattern.pattern}'")
        # Check for high-entropy obfuscated segments (>120 chars with entropy > 5.3)
        for token in text.split():
            if len(token) > 120 and cls.compute_shannon_entropy(token) > 5.3:
                findings.append("High-entropy obfuscated payload detected (potential encoded injection)")
                break
        return findings

    @classmethod
    def redact_credentials(cls, text: str) -> str:
        redacted = text
        for pattern in cls.CREDENTIAL_SIGNATURES:
            redacted = pattern.sub("[REDACTED_SECRET_KEY]", redacted)
        return redacted

    @classmethod
    async def audit_content(cls, workflow_id: str, content: str, source: str = "web") -> AgentMessageEnvelope:
        injections = cls.scan_for_injections(content)
        sanitized_text = cls.redact_credentials(content)

        is_safe = len(injections) == 0

        return AgentMessageEnvelope(
            workflow_id=workflow_id,
            sender=AgentRole.SECURITY,
            recipient=AgentRole.SUPERVISOR,
            message_type=MessageType.RESULT if is_safe else MessageType.SECURITY_ALERT,
            payload={
                "is_safe": is_safe,
                "threats_detected": injections,
                "sanitized_content": sanitized_text,
                "shield_applied": "UntrustedContentShield v2.0"
            },
            confidence=0.99,
            evidence=[f"Audited source {source} against threat database"]
        )
