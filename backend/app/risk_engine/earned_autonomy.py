# -*- coding: utf-8 -*-
"""
Earned Autonomy & Outcome-Blended ML Risk Scorer (Phase 3 - PDF Sections 7.5 & 16.2)
Tracks per-agent trust scores from verified passes vs rejections/rollbacks,
and provides an explainable empirical outcome predictor reported separately from rules.
"""

from datetime import datetime, timedelta, timezone
from typing import Dict, Any, List


class EarnedAutonomyManager:
    def __init__(self):
        # Key: (agent_role, action_class) -> record dict
        self._records: Dict[tuple[str, str], Dict[str, Any]] = {
            ("research_intelligence", "read"): {
                "agent_role": "research_intelligence",
                "action_class": "read",
                "success_count": 12,
                "rejection_count": 0,
                "rollback_count": 0,
                "trust_score": 0.92,
                "granted_tier": "auto_read",
            },
            ("worker_action", "write"): {
                "agent_role": "worker_action",
                "action_class": "write",
                "success_count": 5,
                "rejection_count": 0,
                "rollback_count": 0,
                "trust_score": 0.72,
                "granted_tier": "shadow_staged",
            },
            ("security_policy", "audit"): {
                "agent_role": "security_policy",
                "action_class": "audit",
                "success_count": 16,
                "rejection_count": 0,
                "rollback_count": 0,
                "trust_score": 0.96,
                "granted_tier": "advisory_enforce",
            },
        }
        # Outcome history for transparent ML empirical risk blending
        self._outcomes: Dict[str, Dict[str, int]] = {}

    def record_outcome(
        self,
        agent_role: str,
        action_class: str,
        outcome: str,  # "success" | "rejected" | "rollback"
    ) -> Dict[str, Any]:
        key = (agent_role, action_class)
        rec = self._records.setdefault(
            key,
            {
                "agent_role": agent_role,
                "action_class": action_class,
                "success_count": 0,
                "rejection_count": 0,
                "rollback_count": 0,
                "trust_score": 0.50,
                "granted_tier": "human_gated",
            },
        )
        if outcome == "success":
            rec["success_count"] += 1
            rec["trust_score"] = round(min(0.99, rec["trust_score"] + 0.04), 3)
        elif outcome == "rejected":
            rec["rejection_count"] += 1
            rec["trust_score"] = round(max(0.05, rec["trust_score"] - 0.12), 3)
        elif outcome == "rollback":
            rec["rollback_count"] += 1
            rec["trust_score"] = round(max(0.05, rec["trust_score"] - 0.18), 3)

        score = rec["trust_score"]
        if action_class in ("delete", "critical"):
            rec["granted_tier"] = "always_human_gated"
        elif score >= 0.85:
            rec["granted_tier"] = "earned_scoped_auto"
        elif score >= 0.60:
            rec["granted_tier"] = "shadow_staged"
        else:
            rec["granted_tier"] = "human_gated"

        rec["expires_at"] = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()

        hist = self._outcomes.setdefault(action_class, {"total": 0, "unsafe": 0})
        hist["total"] += 1
        if outcome in ("rejected", "rollback"):
            hist["unsafe"] += 1
        return dict(rec)

    def predict_ml_risk(self, operation: str, rule_score: float) -> float:
        """
        Lightweight empirical outcome predictor reported alongside deterministic rule_score.
        Uses Laplace-smoothed rejection/rollback base rates per operation class.
        """
        hist = self._outcomes.get(operation.lower(), {"total": 0, "unsafe": 0})
        empirical_unsafe_rate = (hist["unsafe"] + 1.0) / (hist["total"] + 4.0)
        # Anchor near rule_score while shifting gently from observed human rejections
        ml_est = 0.80 * rule_score + 0.20 * (empirical_unsafe_rate * 100.0)
        return round(min(100.0, max(0.0, ml_est)), 2)

    def list_trust_records(self) -> List[Dict[str, Any]]:
        return sorted(self._records.values(), key=lambda x: x["trust_score"], reverse=True)


earned_autonomy = EarnedAutonomyManager()
