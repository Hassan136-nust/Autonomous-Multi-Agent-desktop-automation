# -*- coding: utf-8 -*-
"""
pgvector HNSW Vector Store Helper (PostgreSQL 16 + pgvector)
Provides HNSW index DDL and cosine-distance (<=>) similarity queries.
"""

from typing import List, Dict, Any
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


class PgVectorHNSWStore:
    """Manages pgvector extension, HNSW index, and semantic nearest-neighbor queries."""

    INIT_SQL = """
    CREATE EXTENSION IF NOT EXISTS vector;
    CREATE TABLE IF NOT EXISTS memory_embeddings (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        content TEXT NOT NULL,
        embedding vector(1536)
    );
    CREATE INDEX IF NOT EXISTS idx_memory_hnsw
        ON memory_embeddings USING hnsw (embedding vector_cosine_ops);
    """

    @classmethod
    async def ensure_schema(cls, session: AsyncSession) -> None:
        for stmt in cls.INIT_SQL.strip().split(";"):
            if stmt.strip():
                await session.execute(text(stmt))
        await session.commit()

    @classmethod
    async def query_similar(
        cls, session: AsyncSession, query_vector: List[float], top_k: int = 5
    ) -> List[Dict[str, Any]]:
        vec_literal = "[" + ",".join(str(x) for x in query_vector) + "]"
        sql = text(
            "SELECT id, workflow_id, content, 1 - (embedding <=> :vec::vector) AS similarity "
            "FROM memory_embeddings ORDER BY embedding <=> :vec::vector LIMIT :k"
        )
        result = await session.execute(sql, {"vec": vec_literal, "k": top_k})
        return [dict(row._mapping) for row in result]
