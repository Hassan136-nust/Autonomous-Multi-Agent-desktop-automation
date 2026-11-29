# -*- coding: utf-8 -*-
"""
Automated Test Suite: Tamper-Evident SHA-256 Hash-Chained Audit Ledger
"""

import pytest
from app.core.audit_ledger import HashChainedAuditLedger


def test_audit_ledger_chaining_and_verification():
    ledger = HashChainedAuditLedger()

    # Append sequential events
    e1 = ledger.append("wf-101", "workflow.created", "chief_of_staff", {"goal": "Analyze invoices"})
    e2 = ledger.append("wf-101", "task.assigned", "planner", {"agent": "worker"})
    e3 = ledger.append("wf-101", "approval.requested", "risk_engine", {"risk_score": 65.0})

    assert len(ledger.chain) == 3
    assert e1.prev_hash == HashChainedAuditLedger.GENESIS_HASH
    assert e2.prev_hash == e1.hash_value
    assert e3.prev_hash == e2.hash_value

    # Verify that pristine chain passes cryptographic verification
    report = ledger.verify_integrity()
    assert report["valid"] is True
    assert report["entries"] == 3
    assert report["head_hash"] == e3.hash_value


def test_audit_ledger_tampering_detection():
    ledger = HashChainedAuditLedger()
    ledger.append("wf-202", "step.1", "worker", {"action": "write"})
    ledger.append("wf-202", "step.2", "validator", {"action": "verify"})
    ledger.append("wf-202", "step.3", "execution", {"action": "submit"})

    # Malicious process modifies payload of entry 1
    ledger.chain[1].payload["action"] = "tampered_malicious_change"

    # Verification must detect tampering and report exact failure index
    report = ledger.verify_integrity()
    assert report["valid"] is False
    assert report["tampered_at_index"] == 1
