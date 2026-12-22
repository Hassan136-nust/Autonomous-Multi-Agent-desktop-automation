# -*- coding: utf-8 -*-
"""
Tamper-Evident Cryptographic Audit Ledger API Router
"""

from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit_ledger import audit_ledger
from sqlalchemy import select
from app.api.auth import get_current_user
from app.database.models import Workflow
from app.database.session import get_db

router = APIRouter(prefix="/audit", tags=["Tamper-Evident Cryptographic Ledger"])


@router.get("/ledger")
async def get_audit_ledger(
    session: dict = Depends(get_current_user),
    workflow_id: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    try:
        await audit_ledger.sync_with_db(db)
    except Exception:
        pass
    tenant = session["user"]["tenant_id"]
    query = select(Workflow.id).where(Workflow.tenant_id == tenant)
    if workflow_id:
        query = query.where(Workflow.id == workflow_id)
    allowed = set(await db.scalars(query)) if tenant else set()
    entries = [row for row in audit_ledger.export_json(workflow_id=workflow_id)
               if row["workflow_id"] in allowed]
    return {
        "total_records": len(entries),
        "chain": entries,
    }


@router.get("/verify")
async def verify_audit_integrity(db: AsyncSession = Depends(get_db), session: dict = Depends(get_current_user)):
    """
    Cryptographically verifies that every entry from Genesis to Head hash has not been modified.
    """
    try:
        await audit_ledger.sync_with_db(db)
    except Exception:
        pass
    return audit_ledger.verify_integrity()
