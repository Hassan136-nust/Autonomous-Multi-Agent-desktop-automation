# -*- coding: utf-8 -*-
"""
Tamper-Evident Cryptographic Audit Ledger API Router
"""

from fastapi import APIRouter
from app.core.audit_ledger import audit_ledger

router = APIRouter(prefix="/audit", tags=["Tamper-Evident Cryptographic Ledger"])


@router.get("/ledger")
async def get_audit_ledger():
    return {
        "total_records": len(audit_ledger.chain),
        "chain": audit_ledger.export_json()
    }


@router.get("/verify")
async def verify_audit_integrity():
    """
    Cryptographically verifies that every entry from Genesis to Head hash has not been modified.
    """
    return audit_ledger.verify_integrity()
