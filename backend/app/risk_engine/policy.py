# -*- coding: utf-8 -*-
"""
Policy Enforcement Gateway & Decision Dispatcher
Predictive Risk Intelligence Engine (PRE)
"""

from typing import Dict, Any
from app.risk_engine.evaluator import RiskEvaluator
from app.risk_engine.ast_parser import CommandSafetyParser
from app.risk_engine.blast_radius import BlastRadiusCalculator


class PolicyGateway:
    @classmethod
    def evaluate_and_enforce(
        cls,
        operation: str,
        target_resource: str,
        payload_preview: Dict[str, Any] = None,
        context: Dict[str, Any] = None
    ) -> Dict[str, Any]:
        """
        Executes the full predictive risk assessment pipeline:
        1. AST Check (if shell_exec)
        2. 5-Factor Risk Formula
        3. 3D Blast Radius Computation
        4. Enforcement Decision Routing
        """
        payload_preview = payload_preview or {}
        context = context or {}

        # 1. AST check for shell executions
        if operation == "shell_exec":
            cmd_analysis = CommandSafetyParser.analyze(target_resource)
            if cmd_analysis["level"] == "BLOCKED":
                return {
                    "decision": "BLOCKED",
                    "reason": cmd_analysis["reason"],
                    "risk_score": 98.0,
                    "risk_level": "CRITICAL",
                    "requires_approval": False,
                    "is_executable": False,
                    "blast_radius": BlastRadiusCalculator.compute_3d_blast_radius(target_resource, 98.0, "CRITICAL")
                }

        # 2. Compute 5-factor risk score
        risk_result = RiskEvaluator.evaluate(operation, target_resource, payload_preview, context)
        score = risk_result["score"]
        level = risk_result["level"]

        # 3. Compute 3D Blast Radius
        dependents = payload_preview.get("dependent_resources", [])
        blast_radius = BlastRadiusCalculator.compute_3d_blast_radius(target_resource, score, level, dependents)

        # 4. Enforce Policy Thresholds
        if level == "LOW":
            decision = "AUTO_ALLOWED"
            status_text = "Action auto-approved by policy; executed immediately and logged."
            requires_approval = False
            is_executable = True
        elif level == "MEDIUM":
            decision = "SHADOW_ALLOWED"
            status_text = "Action allowed within isolated Shadow Workspace; validated before disk commit."
            requires_approval = False
            is_executable = True
        elif level == "HIGH":
            decision = "APPROVAL_REQUIRED"
            status_text = "Action paused; high impact detected. Human sign-off required."
            requires_approval = True
            is_executable = False
        else:  # CRITICAL
            decision = "BLOCKED"
            status_text = "Critical risk action blocked by default policy; scoped master authorization required."
            requires_approval = True
            is_executable = False

        return {
            "decision": decision,
            "status_text": status_text,
            "risk_score": score,
            "risk_level": level,
            "risk_factors": risk_result["factors"],
            "requires_approval": requires_approval,
            "is_executable": is_executable,
            "blast_radius": blast_radius
        }
