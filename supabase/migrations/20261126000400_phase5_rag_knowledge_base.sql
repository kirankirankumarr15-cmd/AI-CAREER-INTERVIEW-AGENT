-- Migration 20261126000400: Phase 5 RAG Knowledge Base for PRISM
-- Uses pgvector (already enabled) with 1536-dim embeddings (Gemini gemini-embedding-001 / OpenAI text-embedding-3-small compatible).

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  topic TEXT,
  job_role TEXT,
  company TEXT,
  source_url TEXT,
  source_type TEXT NOT NULL DEFAULT 'upload', -- upload|manual|question_bank|verified_company
  file_name TEXT,
  file_type TEXT,
  file_size_bytes BIGINT,
  content_hash TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending', -- pending|processing|indexed|failed
  error_message TEXT,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  upload_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_verified_date TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_knowledge_documents_content_hash
  ON public.knowledge_documents(content_hash) WHERE content_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_knowledge_documents_category ON public.knowledge_documents(category);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_topic ON public.knowledge_documents(topic);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_company ON public.knowledge_documents(company);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_job_role ON public.knowledge_documents(job_role);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_status ON public.knowledge_documents(status);

CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  token_estimate INTEGER,
  embedding vector(1536),
  category TEXT NOT NULL,
  topic TEXT,
  job_role TEXT,
  company TEXT,
  source_url TEXT,
  source_type TEXT,
  document_title TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_document_id ON public.knowledge_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_category ON public.knowledge_chunks(category);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_topic ON public.knowledge_chunks(topic);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_company ON public.knowledge_chunks(company);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_job_role ON public.knowledge_chunks(job_role);

-- Vector index (ivfflat) - created only when there is enough data; safe to run, may be ignored on small tables.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='idx_knowledge_chunks_embedding_ivfflat'
  ) THEN
    CREATE INDEX idx_knowledge_chunks_embedding_ivfflat
      ON public.knowledge_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- ivfflat may require data or specific planner settings; ignore if unavailable
  NULL;
END $$;

-- Similarity search function for shared knowledge base
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks (
  query_embedding vector(1536),
  match_count int DEFAULT 6,
  filter_category TEXT DEFAULT NULL,
  filter_topic TEXT DEFAULT NULL,
  filter_company TEXT DEFAULT NULL,
  filter_job_role TEXT DEFAULT NULL,
  filter_source_type TEXT DEFAULT NULL
) RETURNS TABLE (
  id UUID,
  document_id UUID,
  chunk_index INTEGER,
  content TEXT,
  category TEXT,
  topic TEXT,
  job_role TEXT,
  company TEXT,
  source_url TEXT,
  source_type TEXT,
  document_title TEXT,
  metadata JSONB,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    kc.id,
    kc.document_id,
    kc.chunk_index,
    kc.content,
    kc.category,
    kc.topic,
    kc.job_role,
    kc.company,
    kc.source_url,
    kc.source_type,
    kc.document_title,
    kc.metadata,
    1 - (kc.embedding <=> query_embedding) AS similarity
  FROM public.knowledge_chunks kc
  WHERE kc.embedding IS NOT NULL
    AND (filter_category IS NULL OR kc.category = filter_category)
    AND (filter_topic IS NULL OR kc.topic = filter_topic)
    AND (filter_company IS NULL OR kc.company = filter_company)
    AND (filter_job_role IS NULL OR kc.job_role = filter_job_role)
    AND (filter_source_type IS NULL OR kc.source_type = filter_source_type)
  ORDER BY kc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- RLS: shared knowledge readable by authenticated users; writes via server/service role.
ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read knowledge documents" ON public.knowledge_documents;
CREATE POLICY "Authenticated users can read knowledge documents"
  ON public.knowledge_documents FOR SELECT
  USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated users can read knowledge chunks" ON public.knowledge_chunks;
CREATE POLICY "Authenticated users can read knowledge chunks"
  ON public.knowledge_chunks FOR SELECT
  USING (auth.role() = 'authenticated');

-- Admin writes should go through server APIs using service role or trusted server context.
-- No direct client insert/update/delete policies for students.
