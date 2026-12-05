# -*- coding: utf-8 -*-
"""
Policy Enforcement Gateway & Decision Dispatcher
Predictive Risk Intelligence Engine (PRE)
"""

from typing import Dict, Any
from app.risk_engine.evaluator import RiskEvaluator
from app.risk_engine.ast_parser import CommandSafetyParser
from app.risk_engine.blast_radius import BlastRadiusCalculator
from app.risk_engine.impact_analyzer import ImpactAnalyzer
from app.risk_engine.what_if import WhatIfGenerator
from app.risk_engine.earned_autonomy import earned_autonomy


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
        2. Import-Graph Impact Analysis
        3. 5-Factor Deterministic Risk Formula + Separate ML Blend
        4. 3D Blast Radius + 5-Question What-If Impact Preview
        5. Enforcement Decision Routing
        """
        payload_preview = dict(payload_preview or {})
        context = context or {}

        # 1. AST check for shell executions
        if operation == "shell_exec":
            cmd_analysis = CommandSafetyParser.analyze(target_resource)
            if cmd_analysis["level"] == "BLOCKED":
                what_if = WhatIfGenerator.generate(
                    operation=operation,
                    target_resource=target_resource,
                    risk_level="CRITICAL",
                    risk_score=98.0,
                    dependent_resources=[],
                    in_shadow=False,
                )
                return {
                    "decision": "BLOCKED",
                    "reason": cmd_analysis["reason"],
                    "risk_score": 98.0,
                    "rule_score": 98.0,
                    "ml_score": earned_autonomy.predict_ml_risk(operation, 98.0),
                    "risk_level": "CRITICAL",
                    "requires_approval": False,
                    "is_executable": False,
                    "blast_radius": BlastRadiusCalculator.compute_3d_blast_radius(target_resource, 98.0, "CRITICAL"),
                    "what_if_preview": what_if,
                }

        # 2. Discover real dependents via Import-Graph ImpactAnalyzer when not overridden
        dependents = payload_preview.get("dependent_resources")
        if dependents is None:
            dependents = ImpactAnalyzer.find_dependents(target_resource, search_root="./app")
            if dependents and "affected_count" not in payload_preview:
                payload_preview["affected_count"] = len(dependents) + 1

        # 3. Compute 5-factor risk score + separate ML empirical score
        risk_result = RiskEvaluator.evaluate(operation, target_resource, payload_preview, context)
        score = risk_result["score"]
        ml_score = earned_autonomy.predict_ml_risk(operation, score)
        level = risk_result["level"]

        # 4. Compute 3D Blast Radius & 5-Question What-If Preview
        blast_radius = BlastRadiusCalculator.compute_3d_blast_radius(target_resource, score, level, dependents)
        what_if = WhatIfGenerator.generate(
            operation=operation,
            target_resource=target_resource,
            risk_level=level,
            risk_score=score,
            dependent_resources=dependents,
            in_shadow=context.get("in_shadow_workspace", True),
        )

        # 5. Enforce Policy Thresholds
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
            "rule_score": score,
            "ml_score": ml_score,
            "risk_level": level,
            "risk_factors": risk_result["factors"],
            "requires_approval": requires_approval,
            "is_executable": is_executable,
            "blast_radius": blast_radius,
            "what_if_preview": what_if,
        }
