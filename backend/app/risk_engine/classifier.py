# -*- coding: utf-8 -*-
"""
Action & Target Resource Classifier
Predictive Risk Intelligence Engine (PRE)
"""

import os
import re
from enum import Enum
from typing import Dict, Any, List


class OperationType(str, Enum):
    READ = "read"
    WRITE = "write"
    DELETE = "delete"
    SHELL_EXEC = "shell_exec"
    FORM_SUBMIT = "form_submit"
    NETWORK_POST = "network_post"
    CREDENTIAL_ACCESS = "credential_access"


class TargetCategory(str, Enum):
    SOURCE_CODE = "source_code"
    INVOICE_DATA = "invoice_data"
    ERP_PORTAL = "erp_portal"
    EMAIL_INBOX = "email_inbox"
    SYSTEM_FILE = "system_file"
    SECRET_CONFIG = "secret_config"
    GENERAL_FILE = "general_file"


class ActionClassifier:
    # Sensitive file patterns that indicate high sensitivity
    SECRET_PATTERNS = [
        re.compile(r"\.env(\..+)?$", re.IGNORECASE),
        re.compile(r"id_rsa|id_ed25519", re.IGNORECASE),
        re.compile(r"\.ssh", re.IGNORECASE),
        re.compile(r"\.aws[\\/]", re.IGNORECASE),
        re.compile(r"credentials|secrets\.json", re.IGNORECASE),
        re.compile(r"\.pem$|\.key$", re.IGNORECASE),
    ]

    # Sensitive system OS directories
    SYSTEM_PATHS = [
        "c:\\windows", "c:\\windows\\system32",
        "/etc", "/bin", "/sbin", "/usr/bin", "/sys", "/proc",
        "c:\\program files", "c:\\programdata"
    ]

    @classmethod
    def is_secret_resource(cls, target_path: str) -> bool:
        normalized = target_path.replace("/", "\\")
        for pattern in cls.SECRET_PATTERNS:
            if pattern.search(target_path):
                return True
        return False

    @classmethod
    def is_system_path(cls, target_path: str) -> bool:
        norm = target_path.lower().replace("/", "\\")
        for sys_path in cls.SYSTEM_PATHS:
            if norm.startswith(sys_path):
                return True
        return False

    @classmethod
    def classify(cls, operation: str, target: str, payload: Dict[str, Any] = None) -> Dict[str, Any]:
        """
        Classifies the proposed operation and target into domain categories.
        """
        payload = payload or {}
        norm_op = operation.lower().strip()
        norm_target = target.lower().strip()

        # 1. Determine operation type
        if norm_op in ("delete", "remove", "rm", "unlink"):
            op_type = OperationType.DELETE
        elif norm_op in ("write", "create", "modify", "patch", "edit"):
            op_type = OperationType.WRITE
        elif norm_op in ("exec", "execute", "run", "bash", "cmd", "shell", "shell_exec"):
            op_type = OperationType.SHELL_EXEC
        elif norm_op in ("submit", "form_submit", "erp_entry"):
            op_type = OperationType.FORM_SUBMIT
        elif norm_op in ("post", "network_post", "api_call", "send_email"):
            op_type = OperationType.NETWORK_POST
        else:
            op_type = OperationType.READ

        # 2. Determine target category & sensitivity flag
        if cls.is_secret_resource(target):
            category = TargetCategory.SECRET_CONFIG
            is_sensitive = True
        elif cls.is_system_path(target):
            category = TargetCategory.SYSTEM_FILE
            is_sensitive = True
        elif any(ext in norm_target for ext in [".py", ".ts", ".js", ".rs", ".go", ".cpp", ".java"]):
            category = TargetCategory.SOURCE_CODE
            is_sensitive = False
        elif any(kw in norm_target for kw in ["invoice", "receipt", "billing", ".xlsx", ".csv"]):
            category = TargetCategory.INVOICE_DATA
            is_sensitive = True
        elif any(kw in norm_target for kw in ["sap", "oracle", "quickbooks", "erp", "portal"]):
            category = TargetCategory.ERP_PORTAL
            is_sensitive = True
        elif any(kw in norm_target for kw in ["email", "inbox", "mail", "smtp"]):
            category = TargetCategory.EMAIL_INBOX
            is_sensitive = True
        else:
            category = TargetCategory.GENERAL_FILE
            is_sensitive = False

        return {
            "operation": op_type.value,
            "category": category.value,
            "is_sensitive": is_sensitive,
            "target": target
        }
