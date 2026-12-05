# -*- coding: utf-8 -*-
"""
Cost Governor & Execution Budget Controller (Phase 4 - PDF Section 16)
Enforces per-workflow token and elapsed-time ceilings with model tier tracking.
"""

import time
from typing import Dict, Any, Optional


class CostGovernor:
    def __init__(self):
        self.default_max_tokens: int = 12000
        self.default_max_duration_sec: int = 90
        self.model_tier_routing: bool = True
        self._budgets: Dict[str, Dict[str, Any]] = {}

    def configure_defaults(
        self,
        max_tokens: int,
        max_duration_sec: int,
        model_tier_routing: bool = True,
    ) -> Dict[str, Any]:
        self.default_max_tokens = max(500, int(max_tokens))
        self.default_max_duration_sec = max(10, int(max_duration_sec))
        self.model_tier_routing = bool(model_tier_routing)
        return self.get_defaults()

    def get_defaults(self) -> Dict[str, Any]:
        return {
            "max_tokens": self.default_max_tokens,
            "max_duration_sec": self.default_max_duration_sec,
            "model_tier_routing": self.model_tier_routing,
        }

    def init_workflow(
        self,
        workflow_id: str,
        max_tokens: Optional[int] = None,
        max_duration_sec: Optional[int] = None,
    ) -> Dict[str, Any]:
        rec = {
            "workflow_id": workflow_id,
            "max_tokens": max_tokens or self.default_max_tokens,
            "used_tokens": 0,
            "max_duration_sec": max_duration_sec or self.default_max_duration_sec,
            "started_at": time.monotonic(),
            "elapsed_sec": 0.0,
            "model_tier_routing": self.model_tier_routing,
            "budget_exceeded": False,
        }
        self._budgets[workflow_id] = rec
        return dict(rec)

    def record_usage(self, workflow_id: str, estimated_tokens: int) -> Dict[str, Any]:
        rec = self._budgets.get(workflow_id) or self.init_workflow(workflow_id)
        rec["used_tokens"] += max(0, int(estimated_tokens))
        rec["elapsed_sec"] = round(time.monotonic() - rec["started_at"], 2)
        exceeded = (
            rec["used_tokens"] >= rec["max_tokens"]
            or rec["elapsed_sec"] >= rec["max_duration_sec"]
        )
        rec["budget_exceeded"] = exceeded
        pct = round(min(100.0, (rec["used_tokens"] / max(1, rec["max_tokens"])) * 100.0), 1)
        return {
            "workflow_id": workflow_id,
            "used_tokens": rec["used_tokens"],
            "max_tokens": rec["max_tokens"],
            "utilization_pct": pct,
            "elapsed_sec": rec["elapsed_sec"],
            "max_duration_sec": rec["max_duration_sec"],
            "budget_exceeded": exceeded,
            "model_tier_routing": rec["model_tier_routing"],
        }

    def get_budget(self, workflow_id: str) -> Dict[str, Any]:
        if workflow_id not in self._budgets:
            self.init_workflow(workflow_id)
        return self.record_usage(workflow_id, 0)


cost_governor = CostGovernor()
