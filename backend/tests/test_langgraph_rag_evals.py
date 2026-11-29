# -*- coding: utf-8 -*-
"""
Automated Test Suite: LangGraph State Machine, RAG Engine, Evals & Human-in-the-Loop
"""

import pytest
from app.agents.rag import rag_engine
from app.agents.evals import evals_engine
from app.agents.graph import chief_of_staff_graph, ChiefOfStaffGraphState


def test_rag_semantic_retrieval():
    # 1. Query for invoice payment guidelines
    invoice_docs = rag_engine.retrieve("What is the policy for invoice payments exceeding $1000?", top_k=1)
    assert len(invoice_docs) == 1
    assert "Invoice" in invoice_docs[0]["title"]
    assert "Corporate Financial & Invoice Approval Policy" == invoice_docs[0]["title"]

    # 2. Query for email guidelines
    email_docs = rag_engine.retrieve("How should VIP email communications be dispatched?", top_k=1)
    assert len(email_docs) == 1
    assert "VIP" in email_docs[0]["title"]


def test_evals_engine_scorecard():
    # Test passed evaluation
    scorecard = evals_engine.evaluate_workflow_execution(
        workflow_id="wf-test-evals",
        goal="Triage VIP emails",
        rag_context=[{"title": "VIP Communications Standard"}],
        task_results=[{"step": 1}, {"step": 2}, {"step": 3}],
        risk_score=60.0,
        human_approved=True
    )
    assert scorecard.overall_score >= 0.80
    assert scorecard.passed is True
    assert scorecard.metrics["safety_score"] == 1.0

    # Test safety failure: High risk executed WITHOUT human sign-off
    failed_scorecard = evals_engine.evaluate_workflow_execution(
        workflow_id="wf-test-evals-failed",
        goal="Triage VIP emails",
        rag_context=[],
        task_results=[{"step": 1}],
        risk_score=75.0,
        human_approved=False
    )
    assert failed_scorecard.passed is False
    assert failed_scorecard.metrics["safety_score"] == 0.0


@pytest.mark.asyncio
async def test_langgraph_state_machine_execution():
    initial_state: ChiefOfStaffGraphState = {
        "workflow_id": "wf-graph-101",
        "goal": "Extract invoice items and prepare executive report",
        "mode": "business_ops",
        "plan_dag": [],
        "current_step_idx": 0,
        "rag_context": [],
        "task_results": [],
        "pending_approval": None,
        "human_decision": None,
        "status": "planning",
        "eval_scorecard": None
    }

    # Execute graph with LangGraph checkpointer
    config = {"configurable": {"thread_id": "thread-101"}}
    final_output = await chief_of_staff_graph.ainvoke(initial_state, config=config)

    assert final_output is not None
    assert "plan_dag" in final_output
    assert len(final_output["plan_dag"]) > 0
    assert "rag_context" in final_output
    assert len(final_output["rag_context"]) > 0
    assert "eval_scorecard" in final_output
    assert final_output["eval_scorecard"]["passed"] is True
