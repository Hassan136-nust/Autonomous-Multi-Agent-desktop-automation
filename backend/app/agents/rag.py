# -*- coding: utf-8 -*-
"""
Retrieval-Augmented Generation (RAG) & Semantic Memory Engine
Human-Governed Autonomous Multi-Agent Desktop Automation Platform & AI Chief of Staff
"""

import math
import re
from typing import List, Dict, Any, Optional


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


# Global singleton RAG engine instance
rag_engine = SemanticRAGEngine()
