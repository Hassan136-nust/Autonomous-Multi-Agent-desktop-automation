# -*- coding: utf-8 -*-
"""
Document Intelligence & Semantic RAG API Router
Ingests documents through the Untrusted Content Shield into SemanticRAGEngine.
"""

import uuid
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional
from app.agents.rag import rag_engine
from app.agents.security import SecurityAgent
from app.core.audit_ledger import audit_ledger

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
async def list_documents():
    return {
        "total": len(rag_engine.documents),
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
async def ingest_document(req: IngestDocumentRequest):
    # Scan document through Untrusted Content Shield before indexing
    shield = await SecurityAgent.audit_content("doc-ingest", req.content, source="document_upload")
    if not shield.payload.get("is_safe", True):
        raise HTTPException(
            status_code=400,
            detail=f"Blocked by Untrusted Content Shield: {shield.payload.get('threats_detected')}",
        )

    doc_id = f"doc_{uuid.uuid4().hex[:8]}"
    rag_engine.add_document(
        doc_id=doc_id,
        title=req.title,
        content=shield.payload.get("sanitized_content", req.content),
        category=req.category,
    )
    audit_ledger.append("doc-ingest", "document.indexed", "security_shield", {"doc_id": doc_id, "title": req.title})
    return {"status": "indexed", "doc_id": doc_id, "title": req.title}


@router.post("/query")
async def query_documents(req: QueryDocumentsRequest):
    matches = rag_engine.retrieve(req.query, top_k=req.top_k, category=req.category)
    return {"query": req.query, "matches": matches}
