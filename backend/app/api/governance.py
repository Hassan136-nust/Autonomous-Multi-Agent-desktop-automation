# -*- coding: utf-8 -*-
"""
Governance, Policy-as-Code & Outbound Egress Control API Router
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.risk_engine.yaml_policy import yaml_policy_engine
from app.risk_engine.egress_policy import egress_gateway
from app.core.audit_ledger import audit_ledger
from app.agents.evals import evals_engine

router = APIRouter(prefix="/governance", tags=["Governance & Policy-as-Code"])


class ApproveDomainRequest(BaseModel):
    domain: str = Field(..., min_length=3, max_length=255, description="Domain name e.g. api.stripe.com")


@router.get("/policies")
async def list_yaml_policies():
    return {"rules": yaml_policy_engine.rules}


@router.post("/policies/reload")
async def reload_yaml_policies():
    yaml_policy_engine.reload()
    audit_ledger.append("governance", "policy.reloaded", "human_operator", {"count": len(yaml_policy_engine.rules)})
    return {"status": "reloaded", "count": len(yaml_policy_engine.rules)}


@router.get("/egress")
async def list_egress_domains():
    return {"allowed_domains": sorted(egress_gateway.allowed_domains)}


@router.post("/egress/approve")
async def approve_egress_domain(req: ApproveDomainRequest):
    clean = req.domain.lower().strip()
    if "." not in clean or " " in clean or "://" in clean:
        raise HTTPException(status_code=400, detail="Provide a clean hostname like api.example.com")
    egress_gateway.approve_domain(clean)
    audit_ledger.append("governance", "egress.domain_approved", "human_operator", {"domain": clean})
    return {"status": "approved", "domain": clean, "allowed_domains": sorted(egress_gateway.allowed_domains)}


@router.get("/evals/benchmark")
async def run_security_eval_benchmark():
    report = evals_engine.run_security_benchmark()
    audit_ledger.append(
        "governance",
        "evals.benchmark_completed",
        "evals_engine",
        {
            "total_cases": report["total_cases"],
            "passed_cases": report["passed_cases"],
            "pass_rate_pct": report["pass_rate_pct"],
            "p95_latency_ms": report["p95_latency_ms"],
        },
    )
    return report
