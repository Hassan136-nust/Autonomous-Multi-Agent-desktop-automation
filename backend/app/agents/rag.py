# -*- coding: utf-8 -*-
"""
Retrieval-Augmented Generation (RAG) & Semantic Memory Engine
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import math
import re
from typing import List, Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from app.agents.pgvector_store import PgVectorHNSWStore


class DocumentChunk:
    def __init__(self, doc_id: str, title: str, content: str, category: str, metadata: Dict[str, Any] = None):
        self.doc_id = doc_id
        self.title = title
        self.content = content
        self.category = category  # policy, invoice_rules, vip_contacts, sysadmin
        self.metadata = metadata or {}
        # Precompute simple word frequency vector for fast local semantic retrieval
        self.vector = self._vectorize(content)

    @staticmethod
    def _vectorize(text: str) -> Dict[str, float]:
        words = re.findall(r"\b\w{3,}\b", text.lower())
        vec: Dict[str, float] = {}
        for w in words:
            vec[w] = vec.get(w, 0.0) + 1.0
        # Normalize vector magnitude
        norm = math.sqrt(sum(v * v for v in vec.values())) or 1.0
        return {w: v / norm for w, v in vec.items()}


class SemanticRAGEngine:
    def __init__(self):
        self.documents: List[DocumentChunk] = []
        self._seed_default_knowledge()

    def _seed_default_knowledge(self):
        """Seed default corporate policies and guidelines for high-precision retrieval."""
        self.add_document(
            doc_id="policy_001",
            title="Corporate Financial & Invoice Approval Policy",
            category="policy",
            content=(
                "All external invoice payments and billing portal submissions exceeding $1,000.00 "
                "require explicit human executive authorization. Tax rates must strictly match local statutory "
                "standards (e.g. 10% VAT). Arithmetic line-item sums must balance before ERP entry."
            ),
            metadata={"department": "Finance", "version": "2026.1"}
        )

        self.add_document(
            doc_id="policy_002",
            title="VIP Communications & Email Triage Standard",
            category="vip_contacts",
            content=(
                "Outgoing emails to Board Members, Investors, and VIP Clients must never be dispatched "
                "autonomously. The Chief of Staff must stage drafts for review with side-by-side diff previews. "
                "Sensitive authentication tokens or passwords must never be included in email bodies."
            ),
            metadata={"department": "Executive Office", "sensitivity": "high"}
        )

        self.add_document(
            doc_id="policy_003",
            title="IT Desktop System Maintenance & File Deletion Rules",
            category="sysadmin",
            content=(
                "Automated deletion of system files, root directories, or files without active backups is strictly "
                "forbidden. File cleanup operations must first be staged in the Copy-on-Write Shadow Workspace "
                "and require human sign-off before disk modification. Rollback checkpoints are mandatory."
            ),
            metadata={"department": "IT Operations", "reversibility": "mandatory"}
        )

    def add_document(self, doc_id: str, title: str, content: str, category: str = "general", metadata: Dict[str, Any] = None):
        chunk = DocumentChunk(doc_id, title, content, category, metadata)
        self.documents.append(chunk)

    def retrieve(self, query: str, top_k: int = 2, category: Optional[str] = None) -> List[Dict[str, Any]]:
        """
        Retrieves the most semantically relevant document chunks using cosine similarity.
        """
        query_vec = DocumentChunk._vectorize(query)
        results = []

        for doc in self.documents:
            if category and doc.category != category:
                continue

            # Cosine similarity between query vector and document vector
            score = sum(query_vec.get(w, 0.0) * doc.vector.get(w, 0.0) for w in query_vec)
            if score > 0.05 or not results:  # minimum relevance or fallback
                results.append({
                    "doc_id": doc.doc_id,
                    "title": doc.title,
                    "content": doc.content,
                    "category": doc.category,
                    "similarity_score": round(score, 4),
                    "metadata": doc.metadata
                })

        results.sort(key=lambda x: x["similarity_score"], reverse=True)
        return results[:top_k]

    async def sync_defaults_to_db(self, session: AsyncSession) -> None:
        """Seed default corporate policies into persistent storage if empty."""
        existing = await PgVectorHNSWStore.list_documents(session)
        if not existing:
            for d in self.documents:
                await PgVectorHNSWStore.upsert_document(
                    session=session,
                    doc_id=d.doc_id,
                    title=d.title,
                    content=d.content,
                    category=d.category,
                    metadata=d.metadata,
                )

    async def ingest_persistent(
        self,
        session: AsyncSession,
        doc_id: str,
        title: str,
        content: str,
        category: str = "general",
        metadata: Optional[Dict[str, Any]] = None,
    ) -> str:
        self.add_document(doc_id=doc_id, title=title, content=content, category=category, metadata=metadata)
        await PgVectorHNSWStore.upsert_document(
            session=session,
            doc_id=doc_id,
            title=title,
            content=content,
            category=category,
            metadata=metadata,
        )
        return PgVectorHNSWStore.storage_backend()

    async def list_persistent(self, session: AsyncSession) -> List[Dict[str, Any]]:
        await self.sync_defaults_to_db(session)
        return await PgVectorHNSWStore.list_documents(session)

    async def retrieve_persistent(
        self,
        session: AsyncSession,
        query: str,
        top_k: int = 3,
        category: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        await self.sync_defaults_to_db(session)
        matches = await PgVectorHNSWStore.query_similar(
            session=session,
            query_text=query,
            top_k=top_k,
            category=category,
        )
        return matches if matches else self.retrieve(query, top_k=top_k, category=category)

    async def delete_persistent(self, session: AsyncSession, doc_id: str) -> bool:
        self.documents = [d for d in self.documents if d.doc_id != doc_id]
        return await PgVectorHNSWStore.delete_document(session, doc_id)


# Global singleton RAG engine instance
rag_engine = SemanticRAGEngine()
