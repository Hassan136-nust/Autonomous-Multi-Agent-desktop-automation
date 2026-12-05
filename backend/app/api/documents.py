# -*- coding: utf-8 -*-
"""
Document Intelligence & Persistent Semantic RAG API Router
Ingests documents through the Untrusted Content Shield into SemanticRAGEngine
backed by Supabase pgvector (HNSW) or SQLite fallback.
"""

import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.rag import rag_engine
from app.agents.pgvector_store import PgVectorHNSWStore
from app.agents.security import SecurityAgent
from app.core.audit_ledger import audit_ledger
from app.database.session import get_db

router = APIRouter(prefix="/documents", tags=["Document Intelligence & RAG"])


class IngestDocumentRequest(BaseModel):
    title: str = Field(..., description="Document title or filename")
    content: str = Field(..., description="Raw text content to index")
    category: str = Field(default="general", description="Category: policy | research | code | general")


class QueryDocumentsRequest(BaseModel):
    query: str = Field(..., description="Natural language search query")
    top_k: int = Field(default=3, ge=1, le=10)
    category: Optional[str] = None


@router.get("")
async def list_documents(db: AsyncSession = Depends(get_db)):
    try:
        docs = await rag_engine.list_persistent(db)
        return {
            "total": len(docs),
            "storage": PgVectorHNSWStore.storage_backend(),
            "documents": docs,
        }
    except Exception:
        return {
            "total": len(rag_engine.documents),
            "storage": "memory",
            "documents": [
                {
                    "doc_id": d.doc_id,
                    "title": d.title,
                    "category": d.category,
                    "preview": d.content[:140],
                }
                for d in rag_engine.documents
            ],
        }


@router.post("/ingest")
async def ingest_document(req: IngestDocumentRequest, db: AsyncSession = Depends(get_db)):
    # Scan document through Untrusted Content Shield before indexing
    shield = await SecurityAgent.audit_content("doc-ingest", req.content, source="document_upload")
    if not shield.payload.get("is_safe", True):
        raise HTTPException(
            status_code=400,
            detail=f"Blocked by Untrusted Content Shield: {shield.payload.get('threats_detected')}",
        )

    doc_id = f"doc_{uuid.uuid4().hex[:8]}"
    clean_content = shield.payload.get("sanitized_content", req.content)
    try:
        storage = await rag_engine.ingest_persistent(
            session=db,
            doc_id=doc_id,
            title=req.title,
            content=clean_content,
            category=req.category,
        )
    except Exception:
        rag_engine.add_document(
            doc_id=doc_id,
            title=req.title,
            content=clean_content,
            category=req.category,
        )
        storage = "memory"

    audit_ledger.append("doc-ingest", "document.indexed", "security_shield", {"doc_id": doc_id, "title": req.title, "storage": storage})
    return {"status": "indexed", "doc_id": doc_id, "title": req.title, "storage": storage}


@router.post("/query")
async def query_documents(req: QueryDocumentsRequest, db: AsyncSession = Depends(get_db)):
    try:
        matches = await rag_engine.retrieve_persistent(
            session=db,
            query=req.query,
            top_k=req.top_k,
            category=req.category,
        )
        storage = PgVectorHNSWStore.storage_backend()
    except Exception:
        matches = rag_engine.retrieve(req.query, top_k=req.top_k, category=req.category)
        storage = "memory"
    return {"query": req.query, "storage": storage, "matches": matches}


@router.delete("/{doc_id}")
async def delete_document(doc_id: str, db: AsyncSession = Depends(get_db)):
    try:
        deleted = await rag_engine.delete_persistent(db, doc_id)
    except Exception:
        before = len(rag_engine.documents)
        rag_engine.documents = [d for d in rag_engine.documents if d.doc_id != doc_id]
        deleted = len(rag_engine.documents) < before

    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found")
    audit_ledger.append("doc-ingest", "document.deleted", "human_operator", {"doc_id": doc_id})
    return {"status": "deleted", "doc_id": doc_id}
