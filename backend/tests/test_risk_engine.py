# -*- coding: utf-8 -*-
"""
Automated Test Suite: Predictive Risk Intelligence Engine (PRE)
"""

import pytest
from app.risk_engine.classifier import ActionClassifier, OperationType, TargetCategory
from app.risk_engine.ast_parser import CommandSafetyParser
from app.risk_engine.evaluator import RiskEvaluator
from app.risk_engine.policy import PolicyGateway
from app.risk_engine.blast_radius import BlastRadiusCalculator


def test_action_classification():
    # 1. Read documentation file
    res1 = ActionClassifier.classify("read", "docs/architecture.md")
    assert res1["operation"] == OperationType.READ.value
    assert res1["is_sensitive"] is False

    # 2. Secret environment file
    res2 = ActionClassifier.classify("read", ".env")
    assert res2["category"] == TargetCategory.SECRET_CONFIG.value
    assert res2["is_sensitive"] is True

    # 3. ERP form submission
    res3 = ActionClassifier.classify("form_submit", "https://erp.corporate.com/invoices")
    assert res3["operation"] == OperationType.FORM_SUBMIT.value
    assert res3["is_sensitive"] is True

    shell = ActionClassifier.classify("shell_exec", "echo hello")
    assert shell["operation"] == OperationType.SHELL_EXEC.value


def test_command_ast_safety_parser():
    # Whitelisted safe commands
    safe1 = CommandSafetyParser.analyze("git status")
    assert safe1["level"] == "SAFE"

    assert CommandSafetyParser.analyze("pytest tests/")["level"] == "REVIEW"
    assert CommandSafetyParser.analyze("git branch -D main")["level"] == "REVIEW"
    assert CommandSafetyParser.analyze("git -c alias.status=!whoami status")["level"] == "REVIEW"

    assert CommandSafetyParser.analyze("echo safe && echo second")["level"] == "REVIEW"
    assert CommandSafetyParser.analyze("echo unsafe > output.txt")["level"] == "REVIEW"

    # Destructive blocked commands
    blocked1 = CommandSafetyParser.analyze("rm -rf /")
    assert blocked1["level"] == "BLOCKED"
    assert blocked1["is_dangerous"] is True

    blocked2 = CommandSafetyParser.analyze("sudo rm -rf C:\\")
    assert blocked2["level"] == "BLOCKED"

    # Review command
    review1 = CommandSafetyParser.analyze("npm install lodash")
    assert review1["level"] == "REVIEW"


def test_5_factor_risk_evaluation():
    # Low-risk action: reading documentation
    low_res = RiskEvaluator.evaluate(
        operation="read",
        target_resource="docs/readme.md"
    )
    assert low_res["score"] <= 24.0
    assert low_res["level"] == "LOW"
    assert low_res["requires_human_approval"] is False

    # High-risk action: submitting invoice to ERP portal
    high_res = RiskEvaluator.evaluate(
        operation="form_submit",
        target_resource="https://erp.corporate.com/invoices/submit",
        payload_preview={"affected_count": 25}
    )
    assert high_res["score"] >= 50.0
    assert high_res["level"] in ("HIGH", "CRITICAL")
    assert high_res["requires_human_approval"] is True


def test_policy_gateway_enforcement():
    # Destructive command should be blocked outright
    blocked_decision = PolicyGateway.evaluate_and_enforce(
        operation="shell_exec",
        target_resource="rm -rf /"
    )
    assert blocked_decision["decision"] == "BLOCKED"
    assert blocked_decision["is_executable"] is False

    # Safe read should be auto-allowed
    allowed_decision = PolicyGateway.evaluate_and_enforce(
        operation="read",
        target_resource="docs/index.html"
    )
    assert allowed_decision["decision"] == "AUTO_ALLOWED"
    assert allowed_decision["is_executable"] is True


def test_3d_blast_radius_computation():
    blast = BlastRadiusCalculator.compute_3d_blast_radius(
        target_resource="invoices/october.xlsx",
        risk_score=68.5,
        risk_level="HIGH",
        dependent_resources=["database/orders", "erp/ledger", "email/notify"]
    )
    assert blast["target"] == "invoices/october.xlsx"
    assert blast["primary_color"] == "#f97316"  # Orange for High
    assert len(blast["nodes"]) == 4  # 1 target + 3 dependents
    assert len(blast["edges"]) == 3
