# -*- coding: utf-8 -*-
"""
Deterministic 5-Factor Risk Evaluator
Predictive Risk Intelligence Engine (PRE)
"""

from typing import Dict, Any
from app.config import settings
from app.risk_engine.classifier import ActionClassifier, OperationType, TargetCategory


class RiskEvaluator:
    @classmethod
    def evaluate(
        cls,
        operation: str,
        target_resource: str,
        payload_preview: Dict[str, Any] = None,
        context: Dict[str, Any] = None
    ) -> Dict[str, Any]:
        """
        Calculates the transparent, deterministic risk score using the formula:
        Risk = 100 * (0.30*Sev + 0.25*Irrev + 0.20*Scope + 0.15*Sens + 0.10*Uncert)
        """
        payload_preview = payload_preview or {}
        context = context or {}

        classification = ActionClassifier.classify(operation, target_resource, payload_preview)
        op = classification["operation"]
        cat = classification["category"]
        is_sensitive = classification["is_sensitive"]

        # 1. Severity [0.0 to 1.0] - Worst plausible operational damage
        if op == OperationType.DELETE:
            severity = 0.90 if is_sensitive else 0.70
        elif op == OperationType.SHELL_EXEC:
            severity = 0.85 if is_sensitive else 0.40
        elif op == OperationType.FORM_SUBMIT:
            severity = 0.80 if cat in (TargetCategory.ERP_PORTAL, TargetCategory.INVOICE_DATA) else 0.50
        elif op == OperationType.NETWORK_POST:
            severity = 0.75 if cat == TargetCategory.EMAIL_INBOX else 0.45
        elif op == OperationType.WRITE:
            severity = 0.60 if is_sensitive else 0.30
        else:
            severity = 0.05  # Read-only

        # 2. Irreversibility [0.0 to 1.0] - Ability to rollback from checkpoint
        if op == OperationType.FORM_SUBMIT:
            irreversibility = 0.95  # Once submitted to external portal, cannot simply undo
        elif op == OperationType.NETWORK_POST:
            irreversibility = 0.90  # Once email sent or API called, cannot undo
        elif op == OperationType.DELETE:
            irreversibility = 0.80 if is_sensitive else 0.50  # Overwritten or deleted data
        elif op == OperationType.SHELL_EXEC:
            irreversibility = 0.70  # Unknown side effects
        elif op == OperationType.WRITE:
            # Reversible if inside Shadow Workspace
            in_shadow = context.get("in_shadow_workspace", True)
            irreversibility = 0.15 if in_shadow else 0.65
        else:
            irreversibility = 0.0  # Reads are 100% reversible (no side effects)

        # 3. Scope [0.0 to 1.0] - Magnitude of affected entities
        affected_count = payload_preview.get("affected_count", 1)
        if affected_count >= 100:
            scope = 1.0
        elif affected_count >= 20:
            scope = 0.75
        elif affected_count >= 5:
            scope = 0.50
        elif affected_count > 1:
            scope = 0.30
        else:
            scope = 0.10

        # 4. Sensitivity [0.0 to 1.0] - Secrets, financial data, auth, system paths
        if cat in (TargetCategory.SECRET_CONFIG, TargetCategory.SYSTEM_FILE):
            sensitivity = 1.0
        elif cat in (TargetCategory.INVOICE_DATA, TargetCategory.ERP_PORTAL):
            sensitivity = 0.85
        elif cat == TargetCategory.EMAIL_INBOX:
            sensitivity = 0.75
        elif cat == TargetCategory.SOURCE_CODE:
            sensitivity = 0.35
        else:
            sensitivity = 0.10

        # 5. Uncertainty [0.0 to 1.0] - Incomplete context or dynamic unparsed arguments
        has_dynamic_args = bool(payload_preview.get("dynamic_arguments", False))
        uncertainty = 0.70 if has_dynamic_args else 0.15

        # Apply Mathematical Formula
        w1 = settings.WEIGHT_SEVERITY
        w2 = settings.WEIGHT_IRREVERSIBILITY
        w3 = settings.WEIGHT_SCOPE
        w4 = settings.WEIGHT_SENSITIVITY
        w5 = settings.WEIGHT_UNCERTAINTY

        raw_score = 100.0 * (
            w1 * severity +
            w2 * irreversibility +
            w3 * scope +
            w4 * sensitivity +
            w5 * uncertainty
        )
        score = round(min(100.0, max(0.0, raw_score)), 2)

        # Map to Risk Level Tier
        if score <= settings.THRESHOLD_LOW_MAX:
            level = "LOW"
        elif score <= settings.THRESHOLD_MEDIUM_MAX:
            level = "MEDIUM"
        elif score <= settings.THRESHOLD_HIGH_MAX:
            level = "HIGH"
        else:
            level = "CRITICAL"

        return {
            "score": score,
            "level": level,
            "factors": {
                "severity": round(severity, 3),
                "irreversibility": round(irreversibility, 3),
                "scope": round(scope, 3),
                "sensitivity": round(sensitivity, 3),
                "uncertainty": round(uncertainty, 3)
            },
            "classification": classification,
            "requires_human_approval": level in ("HIGH", "CRITICAL")
        }
