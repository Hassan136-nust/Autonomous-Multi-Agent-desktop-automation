# -*- coding: utf-8 -*-
"""
Unit & Integration Tests for Persistent pgvector / SQLite Semantic RAG Store
"""

import pytest
from app.agents.pgvector_store import (
    EMBEDDING_DIM,
    compute_semantic_embedding,
    cosine_similarity,
)
from app.database.session import AsyncSessionLocal
from app.agents.rag import rag_engine


def test_deterministic_384_dim_embeddings():
    v1 = compute_semantic_embedding("Copy-on-Write Shadow Workspace governance")
    v2 = compute_semantic_embedding("Shadow Workspace Copy-on-Write safety")
    v3 = compute_semantic_embedding("chocolate cake baking recipe")

    assert len(v1) == EMBEDDING_DIM
    assert abs(sum(x * x for x in v1) - 1.0) < 0.01
    assert cosine_similarity(v1, v2) > cosine_similarity(v1, v3)


@pytest.mark.asyncio
async def test_persistent_rag_roundtrip():
    doc_id = "test_pgvec_001"
    async with AsyncSessionLocal() as session:
        try:
            storage = await rag_engine.ingest_persistent(
                session=session,
                doc_id=doc_id,
                title="Kubernetes Pod Security Policy",
                content="Never run privileged containers or mount host root filesystems in production.",
                category="policy",
            )
            assert storage in ("pgvector", "sqlite")

            docs = await rag_engine.list_persistent(session)
            assert any(d["doc_id"] == doc_id for d in docs)

            matches = await rag_engine.retrieve_persistent(
                session=session,
                query="privileged containers host root filesystem",
                top_k=2,
                category="policy",
            )
            assert len(matches) >= 1
            assert matches[0]["doc_id"] == doc_id
        finally:
            await rag_engine.delete_persistent(session, doc_id)
