# -*- coding: utf-8 -*-
"""
Shell Command Safety & AST Analyzer
Predictive Risk Intelligence Engine (PRE)
"""

import shlex
import re
from typing import Dict, Any, List


class CommandSafetyParser:
    # Whitelisted safe read-only or test binaries & commands
    SAFE_BINARIES = {"echo", "pwd"}
    SAFE_COMMANDS = {
        "git status", "git log", "git diff", "ls", "ls -la", "dir", "pwd",
        "node --version", "python --version", "git --version",
    }

    # Commands requiring human review before running
    REVIEW_COMMANDS = {
        "npm install", "pip install", "cargo build", "git pull", "git push",
        "curl", "wget", "docker run", "docker build"
    }

    # Explicitly forbidden destructive commands (Blocked by Default)
    DESTRUCTIVE_PATTERNS = [
        re.compile(r"rm\s+(-[a-zA-Z]*r[a-zA-Z]*f|--recursive\s+--force)\s+[/~*]", re.IGNORECASE),
        re.compile(r"rm\s+(-[a-zA-Z]*r[a-zA-Z]*f|--recursive\s+--force)\s+[cC]:\\", re.IGNORECASE),
        re.compile(r"del\s+/[fF]\s+/[sS]\s+/[qQ]\s+[cC]:\\", re.IGNORECASE),
        re.compile(r"format\s+[cC]:", re.IGNORECASE),
        re.compile(r"mkfs", re.IGNORECASE),
        re.compile(r"sudo\s+rm", re.IGNORECASE),
        re.compile(r":\(\)\s*\{\s*:\|:&\s*\};:", re.IGNORECASE), # Fork bomb
        re.compile(r"curl.*\|\s*(bash|sh)", re.IGNORECASE),     # Remote script execution pipe
        re.compile(r"wget.*\|\s*(bash|sh)", re.IGNORECASE),
        re.compile(r">\s*/dev/sd[a-z]", re.IGNORECASE),          # Overwriting block devices
        re.compile(r"\bdd\b.*\bof=/dev/", re.IGNORECASE),        # Raw disk writes via dd
    ]

    @classmethod
    def analyze(cls, command: str) -> Dict[str, Any]:
        """
        Parses shell command and categorizes it into SAFE, REVIEW, or BLOCKED.
        """
        cleaned = command.strip()
        if not cleaned:
            return {"level": "SAFE", "binary": "", "args": [], "reason": "Empty command"}

        # 1. Check for destructive attack patterns
        for pattern in cls.DESTRUCTIVE_PATTERNS:
            if pattern.search(cleaned):
                return {
                    "level": "BLOCKED",
                    "binary": "FORBIDDEN",
                    "args": [],
                    "reason": f"Matches critical destructive pattern: {pattern.pattern}",
                    "is_dangerous": True
                }

        # 2. Tokenize command safely
        try:
            tokens = shlex.split(cleaned, posix=False)
        except Exception:
            tokens = cleaned.split()

        binary = tokens[0].lower() if tokens else ""
        args = tokens[1:] if len(tokens) > 1 else []

        # 3. Check for unauthorized subshell or chained executions
        has_chaining = any(op in cleaned for op in ["&", ";", "|", "`", "$("])

        # 4. Check for privilege escalation
        if binary in ("sudo", "su", "runas"):
            return {
                "level": "BLOCKED",
                "binary": binary,
                "args": args,
                "reason": "Privilege escalation commands are strictly denied.",
                "is_dangerous": True
            }

        # Shell syntax can turn an otherwise safe binary into a different action.
        # Check it before the safe-binary allow-list.
        if has_chaining or any(ch in cleaned for ch in [">", "<", "\n", "\r"]):
            return {
                "level": "REVIEW",
                "binary": binary,
                "args": args,
                "reason": "Shell chaining, redirection, or multiline execution requires review",
                "is_dangerous": False,
            }

        # 5. Evaluate against safe list
        if binary in cls.SAFE_BINARIES or cleaned.lower() in cls.SAFE_COMMANDS:
            return {
                "level": "SAFE",
                "binary": binary,
                "args": args,
                "reason": "Whitelisted safe command",
                "is_dangerous": False
            }

        # 6. Evaluate against review list
        if any(cleaned.lower().startswith(rev) for rev in cls.REVIEW_COMMANDS) or has_chaining:
            return {
                "level": "REVIEW",
                "binary": binary,
                "args": args,
                "reason": "Requires review (network access, package install, or command chaining)",
                "is_dangerous": False
            }

        # Default classification
        return {
            "level": "REVIEW",
            "binary": binary,
            "args": args,
            "reason": "Unclassified command; routed to standard risk scoring",
            "is_dangerous": False
        }
