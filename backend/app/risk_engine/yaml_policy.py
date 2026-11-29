# -*- coding: utf-8 -*-
"""
Policy-as-Code Engine (YAML Rules Evaluator)
"""

import os
from typing import Dict, Any, List, Optional
import yaml


class YAMLPolicyEngine:
    """Loads and evaluates declarative YAML governance rules."""

    DEFAULT_RULES_PATH = os.path.join(os.path.dirname(__file__), "policy_rules.yaml")

    def __init__(self, rules_path: str = DEFAULT_RULES_PATH) -> None:
        self.rules_path = rules_path
        self.rules: List[Dict[str, Any]] = []
        self.reload()

    def reload(self) -> None:
        if os.path.exists(self.rules_path):
            with open(self.rules_path, "r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
                self.rules = data.get("rules", [])

    def evaluate(self, operation: str, target: str) -> Optional[Dict[str, Any]]:
        op_lower = operation.lower()
        target_lower = target.lower()
        for rule in self.rules:
            ops = [o.lower() for o in rule.get("operations", [])]
            if ops and op_lower not in ops:
                continue
            patterns = rule.get("target_patterns", [])
            if "*" in patterns or any(p.lower() in target_lower for p in patterns):
                return {
                    "rule_id": rule.get("id"),
                    "decision": rule.get("decision"),
                    "description": rule.get("description"),
                }
        return None


yaml_policy_engine = YAMLPolicyEngine()
