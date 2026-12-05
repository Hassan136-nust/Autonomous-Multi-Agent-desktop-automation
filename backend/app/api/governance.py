# -*- coding: utf-8 -*-
"""
Governance, Policy-as-Code & Outbound Egress Control API Router
"""

from typing import List, Optional, Literal
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from app.risk_engine.yaml_policy import yaml_policy_engine
from app.risk_engine.egress_policy import egress_gateway
from app.risk_engine.blast_radius import BlastRadiusCalculator
from app.risk_engine.policy import PolicyGateway
from app.risk_engine.earned_autonomy import earned_autonomy
from app.agents.cost_governor import cost_governor
from app.agents.orchestrator import chief_of_staff
from app.execution.shadow_ws import shadow_workspace
from app.core.audit_ledger import audit_ledger
from app.agents.evals import evals_engine

router = APIRouter(prefix="/governance", tags=["Governance & Policy-as-Code"])


class ApproveDomainRequest(BaseModel):
    domain: str = Field(..., min_length=3, max_length=255, description="Domain name e.g. api.stripe.com")


class BlastRadiusRequest(BaseModel):
    target_resource: str = Field(..., description="Primary file, directory, or service")
    risk_score: float = Field(default=62.0, ge=0.0, le=100.0)
    risk_level: str = Field(default="HIGH", description="LOW | MEDIUM | HIGH | CRITICAL")
    dependent_resources: Optional[List[str]] = None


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


@router.post("/blast-radius")
async def compute_blast_radius(req: BlastRadiusRequest):
    return BlastRadiusCalculator.compute_3d_blast_radius(
        target_resource=req.target_resource,
        risk_score=req.risk_score,
        risk_level=req.risk_level.upper(),
        dependent_resources=req.dependent_resources or [],
    )


@router.get("/blast-radius/active")
async def get_active_blast_radius():
    """
    Computes a live 3D Blast Radius map from any workflow currently paused at
    the Risk Gate, staged Shadow Workspace diffs, or the most recent workflow.
    """
    staged = [f["relative_path"] for f in shadow_workspace.list_staged_diffs()]
    paused_wf = next(
        (w for w in chief_of_staff.active_workflows.values() if w.status == "awaiting_approval"),
        None,
    )
    if paused_wf:
        pa = paused_wf.pending_approval or {}
        score = float(pa.get("risk_score", 68.0))
        level = "CRITICAL" if score >= 75 else "HIGH"
        deps = staged or [
            f"workflow:{paused_wf.workflow_id[:8]}",
            "audit_ledger.hash_chain",
            "shadow_overlay",
            "execution_sandbox",
        ]
        return BlastRadiusCalculator.compute_3d_blast_radius(
            target_resource=pa.get("description", paused_wf.goal)[:60],
            risk_score=score,
            risk_level=level,
            dependent_resources=deps,
        )

    if staged:
        return BlastRadiusCalculator.compute_3d_blast_radius(
            target_resource=staged[0],
            risk_score=42.0,
            risk_level="MEDIUM",
            dependent_resources=staged[1:] or ["shadow_overlay", "live_sandbox"],
        )

    return BlastRadiusCalculator.compute_3d_blast_radius(
        target_resource="sandbox_workspace",
        risk_score=18.0,
        risk_level="LOW",
        dependent_resources=["rag_documents", "audit_ledger"],
    )


class WhatIfRequest(BaseModel):
    operation: str = Field(default="write")
    target_resource: str = Field(...)
    mode: str = Field(default="devops")


@router.get("/trust-scores")
async def list_earned_autonomy_trust():
    return {"trust_records": earned_autonomy.list_trust_records()}


@router.post("/what-if")
async def simulate_what_if(req: WhatIfRequest):
    return PolicyGateway.evaluate_and_enforce(
        operation=req.operation,
        target_resource=req.target_resource,
        context={"mode": req.mode},
    )


class CostBudgetRequest(BaseModel):
    max_tokens: int = Field(default=12000, ge=500, le=200000)
    max_duration_sec: int = Field(default=90, ge=10, le=3600)
    model_tier_routing: bool = Field(default=True)


@router.get("/budgets")
async def get_cost_governor_defaults():
    return cost_governor.get_defaults()


@router.post("/budgets")
async def update_cost_governor_defaults(req: CostBudgetRequest):
    cfg = cost_governor.configure_defaults(
        max_tokens=req.max_tokens,
        max_duration_sec=req.max_duration_sec,
        model_tier_routing=req.model_tier_routing,
    )
    audit_ledger.append("governance", "cost_governor.updated", "human_operator", cfg)
    return cfg


class EvalSuiteRequest(BaseModel):
    suite_name: Literal["security_redteam", "risk_f1_benchmark", "injection_40_suite"] = Field(
        default="risk_f1_benchmark"
    )


@router.post("/evals/run-suite")
async def run_eval_suite(req: EvalSuiteRequest):
    """Run Section 14 evaluation suites and persist historical telemetry to EvalBenchmarkRun."""
    from app.database.session import AsyncSessionLocal
    from app.database.models import EvalBenchmarkRun

    try:
        result = evals_engine.run_suite(req.suite_name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    compact_metrics = {
        k: v for k, v in result.items() if k != "results"
    }
    try:
        async with AsyncSessionLocal() as session:
            run_row = EvalBenchmarkRun(
                suite_name=req.suite_name,
                total_cases=int(result.get("total_cases", 0)),
                passed_cases=int(result.get("passed_cases", 0)),
                pass_rate_pct=float(result.get("pass_rate_pct", 0.0)),
                macro_f1=result.get("macro_f1"),
                baseline_macro_f1=result.get("baseline_macro_f1"),
                avg_latency_ms=float(result.get("avg_latency_ms", 0.0)),
                p95_latency_ms=float(result.get("p95_latency_ms", 0.0)),
                metrics_json=compact_metrics,
            )
            session.add(run_row)
            await session.commit()
    except Exception:
        pass

    audit_ledger.append("governance", "evals.suite_run", "evals_engine", compact_metrics)
    return result


@router.get("/evals/history")
async def list_eval_history(limit: int = 20):
    """Return recent persisted benchmark runs from eval_benchmark_runs."""
    from app.database.session import AsyncSessionLocal
    from app.database.models import EvalBenchmarkRun

    runs = []
    try:
        async with AsyncSessionLocal() as session:
            stmt = (
                select(EvalBenchmarkRun)
                .order_by(EvalBenchmarkRun.created_at.desc())
                .limit(limit)
            )
            res = await session.execute(stmt)
            for row in res.scalars().all():
                runs.append({
                    "id": row.id,
                    "suite_name": row.suite_name,
                    "total_cases": row.total_cases,
                    "passed_cases": row.passed_cases,
                    "pass_rate_pct": row.pass_rate_pct,
                    "macro_f1": row.macro_f1,
                    "baseline_macro_f1": row.baseline_macro_f1,
                    "avg_latency_ms": row.avg_latency_ms,
                    "p95_latency_ms": row.p95_latency_ms,
                    "metrics": row.metrics_json,
                    "created_at": row.created_at.isoformat() if row.created_at else "",
                })
    except Exception:
        pass
    return {"runs": runs}
