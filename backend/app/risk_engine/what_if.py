# -*- coding: utf-8 -*-
"""
5-Question What-If Impact Preview Generator (Phase 3 - PDF Section 7.4)
"""

from typing import Dict, Any, List


class WhatIfGenerator:
    @classmethod
    def generate(
        cls,
        operation: str,
        target_resource: str,
        risk_level: str,
        risk_score: float,
        dependent_resources: List[str] = None,
        in_shadow: bool = True,
    ) -> Dict[str, Any]:
        deps = dependent_resources or []
        op = (operation or "read").lower()

        if op == "delete":
            what_changes = f"Removes or purges `{target_resource}`."
            what_wrong = "Permanent loss of target files or broken imports in dependent modules."
            reversible = "Reversible via Shadow backup checkpoint prior to disk purge." if in_shadow else "Irreversible once committed outside Shadow."
        elif op in ("shell_exec", "exec"):
            what_changes = f"Executes shell command `{target_resource}` inside sandboxed workspace."
            what_wrong = "Unexpected process side effects or exit failure if arguments target live state."
            reversible = "Command outputs are logged; filesystem writes remain isolated where possible."
        elif op in ("form_submit", "network_post"):
            what_changes = f"Dispatches outbound payload or form submission to `{target_resource}`."
            what_wrong = "External state mutation (email/API/ERP entry) cannot be recalled after dispatch."
            reversible = "No automated rollback once sent externally — requires human verification first."
        else:
            what_changes = f"Modifies `{target_resource}` inside Copy-on-Write Shadow Workspace."
            what_wrong = "Could introduce syntax/logic regressions if promoted without passing tests."
            reversible = "100% reversible: diff stays in Shadow overlay until explicit Promote."

        recovery = (
            "Trigger Tier-3 Hard Stop & Rollback to restore pre-step Shadow backup snapshot."
            if op not in ("form_submit", "network_post")
            else "Audit outbound receipt in SHA-256 ledger and revoke temporary scoped approval token."
        )

        return {
            "what_will_change": what_changes,
            "affected_files_and_services": deps if deps else [target_resource],
            "what_could_go_wrong": what_wrong,
            "is_reversible": reversible,
            "failure_recovery_plan": recovery,
            "risk_level": risk_level,
            "risk_score": risk_score,
        }
