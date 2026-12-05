# -*- coding: utf-8 -*-
"""
pgvector HNSW Vector Store Helper (PostgreSQL 16 + pgvector)
Provides deterministic 384-dim semantic hashing embeddings, HNSW index DDL,
cosine-distance (<=>) similarity queries, and a SQLite-compatible fallback
for local offline testing.
"""

import hashlib
import json
import math
import re
from typing import List, Dict, Any, Optional
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.session import is_sqlite

EMBEDDING_DIM = 384


def compute_semantic_embedding(text_input: str, dim: int = EMBEDDING_DIM) -> List[float]:
    """
    Computes a deterministic, L2-normalized 384-dim dense vector using signed
    feature hashing over word unigrams, word bigrams, and 3-char subword n-grams.
    Captures both exact terms and morphological variants without external API keys.
    """
    vec = [0.0] * dim
    tokens = re.findall(r"\b\w{2,}\b", (text_input or "").lower())
    if not tokens:
        return vec

    features: List[tuple[str, float]] = []
    for i, tok in enumerate(tokens):
        features.append((f"w:{tok}", 1.5))
        if i + 1 < len(tokens):
            features.append((f"b:{tok}_{tokens[i + 1]}", 1.2))
        if len(tok) >= 4:
            for j in range(len(tok) - 2):
                features.append((f"c:{tok[j:j + 3]}", 0.45))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        h = int.from_bytes(digest, "little")
        idx = h % dim
        sign = 1.0 if ((h >> 8) & 1) == 0 else -1.0
        vec[idx] += sign * weight

    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def cosine_similarity(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))


class PgVectorHNSWStore:
    """Manages pgvector extension, HNSW index, and persistent RAG document storage."""

    PG_INIT_SQL = [
        "CREATE EXTENSION IF NOT EXISTS vector",
        f"""
        CREATE TABLE IF NOT EXISTS rag_documents (
            doc_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'general',
            content TEXT NOT NULL,
            metadata_json TEXT NOT NULL DEFAULT '{{}}',
            embedding vector({EMBEDDING_DIM}),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_rag_docs_hnsw
        ON rag_documents USING hnsw (embedding vector_cosine_ops)
        """,
    ]

    SQLITE_INIT_SQL = [
        """
        CREATE TABLE IF NOT EXISTS rag_documents (
            doc_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'general',
            content TEXT NOT NULL,
            metadata_json TEXT NOT NULL DEFAULT '{}',
            embedding_json TEXT NOT NULL DEFAULT '[]',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
        """,
    ]

    @classmethod
    def storage_backend(cls) -> str:
        return "sqlite" if is_sqlite else "pgvector"

    @classmethod
    async def ensure_schema(cls, session: AsyncSession) -> None:
        stmts = cls.SQLITE_INIT_SQL if is_sqlite else cls.PG_INIT_SQL
        for stmt in stmts:
            if stmt.strip():
                await session.execute(text(stmt))
        await session.commit()

    @classmethod
    async def upsert_document(
        cls,
        session: AsyncSession,
        doc_id: str,
        title: str,
        content: str,
        category: str = "general",
        metadata: Optional[Dict[str, Any]] = None,
    ) -> None:
        await cls.ensure_schema(session)
        embedding = compute_semantic_embedding(f"{title}\n{content}")
        meta_str = json.dumps(metadata or {})

        if is_sqlite:
            sql = text(
                """
                INSERT INTO rag_documents (doc_id, title, category, content, metadata_json, embedding_json)
                VALUES (:doc_id, :title, :category, :content, :metadata_json, :embedding_json)
                ON CONFLICT(doc_id) DO UPDATE SET
                    title = excluded.title,
                    category = excluded.category,
                    content = excluded.content,
                    metadata_json = excluded.metadata_json,
                    embedding_json = excluded.embedding_json
                """
            )
            await session.execute(
                sql,
                {
                    "doc_id": doc_id,
                    "title": title,
                    "category": category,
                    "content": content,
                    "metadata_json": meta_str,
                    "embedding_json": json.dumps(embedding),
                },
            )
        else:
            vec_literal = "[" + ",".join(str(x) for x in embedding) + "]"
            sql = text(
                """
                INSERT INTO rag_documents (doc_id, title, category, content, metadata_json, embedding)
                VALUES (:doc_id, :title, :category, :content, :metadata_json, CAST(:vec AS vector))
                ON CONFLICT (doc_id) DO UPDATE SET
                    title = EXCLUDED.title,
                    category = EXCLUDED.category,
                    content = EXCLUDED.content,
                    metadata_json = EXCLUDED.metadata_json,
                    embedding = EXCLUDED.embedding
                """
            )
            await session.execute(
                sql,
                {
                    "doc_id": doc_id,
                    "title": title,
                    "category": category,
                    "content": content,
                    "metadata_json": meta_str,
                    "vec": vec_literal,
                },
            )
        await session.commit()

    @classmethod
    async def list_documents(cls, session: AsyncSession) -> List[Dict[str, Any]]:
        await cls.ensure_schema(session)
        sql = text(
            "SELECT doc_id, title, category, content, metadata_json FROM rag_documents ORDER BY created_at DESC"
        )
        result = await session.execute(sql)
        docs = []
        for row in result:
            m = row._mapping
            docs.append(
                {
                    "doc_id": m["doc_id"],
                    "title": m["title"],
                    "category": m["category"],
                    "content": m["content"],
                    "preview": m["content"][:140],
                    "metadata": json.loads(m["metadata_json"] or "{}"),
                }
            )
        return docs

    @classmethod
    async def delete_document(cls, session: AsyncSession, doc_id: str) -> bool:
        await cls.ensure_schema(session)
        res = await session.execute(
            text("DELETE FROM rag_documents WHERE doc_id = :doc_id"),
            {"doc_id": doc_id},
        )
        await session.commit()
        return (res.rowcount or 0) > 0

    @classmethod
    async def query_similar(
        cls,
        session: AsyncSession,
        query_text: str,
        top_k: int = 3,
        category: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        await cls.ensure_schema(session)
        query_vec = compute_semantic_embedding(query_text)

        if is_sqlite:
            if category:
                sql = text(
                    "SELECT doc_id, title, category, content, metadata_json, embedding_json "
                    "FROM rag_documents WHERE category = :category"
                )
                rows = (await session.execute(sql, {"category": category})).all()
            else:
                sql = text(
                    "SELECT doc_id, title, category, content, metadata_json, embedding_json "
                    "FROM rag_documents"
                )
                rows = (await session.execute(sql)).all()

            scored = []
            for row in rows:
                m = row._mapping
                doc_vec = json.loads(m["embedding_json"] or "[]")
                sim = cosine_similarity(query_vec, doc_vec)
                scored.append(
                    {
                        "doc_id": m["doc_id"],
                        "title": m["title"],
                        "content": m["content"],
                        "category": m["category"],
                        "similarity_score": round(sim, 4),
                        "metadata": json.loads(m["metadata_json"] or "{}"),
                    }
                )
            scored.sort(key=lambda x: x["similarity_score"], reverse=True)
            return scored[:top_k]

        vec_literal = "[" + ",".join(str(x) for x in query_vec) + "]"
        if category:
            sql = text(
                "SELECT doc_id, title, category, content, metadata_json, "
                "1 - (embedding <=> CAST(:vec AS vector)) AS similarity "
                "FROM rag_documents WHERE category = :category "
                "ORDER BY embedding <=> CAST(:vec AS vector) LIMIT :k"
            )
            params = {"vec": vec_literal, "category": category, "k": top_k}
        else:
            sql = text(
                "SELECT doc_id, title, category, content, metadata_json, "
                "1 - (embedding <=> CAST(:vec AS vector)) AS similarity "
                "FROM rag_documents "
                "ORDER BY embedding <=> CAST(:vec AS vector) LIMIT :k"
            )
            params = {"vec": vec_literal, "k": top_k}

        result = await session.execute(sql, params)
        matches = []
        for row in result:
            m = row._mapping
            matches.append(
                {
                    "doc_id": m["doc_id"],
                    "title": m["title"],
                    "content": m["content"],
                    "category": m["category"],
                    "similarity_score": round(float(m["similarity"] or 0.0), 4),
                    "metadata": json.loads(m["metadata_json"] or "{}"),
                }
            )
        return matches
