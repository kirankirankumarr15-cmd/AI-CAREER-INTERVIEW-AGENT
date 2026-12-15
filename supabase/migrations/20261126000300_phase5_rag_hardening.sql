-- Migration 20261126000300: Phase 5 hardening, hybrid search, job tracking, audit
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE public.knowledge_documents
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_notes TEXT,
  ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS processing_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

DO $$ BEGIN
  ALTER TABLE public.knowledge_documents
    ADD CONSTRAINT knowledge_documents_verification_status_check
    CHECK (verification_status IN ('verified','unverified','needs_review','outdated'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Full-text search support
ALTER TABLE public.knowledge_documents ADD COLUMN IF NOT EXISTS search_vector tsvector;
ALTER TABLE public.knowledge_chunks ADD COLUMN IF NOT EXISTS search_vector tsvector;

CREATE OR REPLACE FUNCTION public.knowledge_chunks_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('english', coalesce(NEW.document_title,'')), 'A') ||
    setweight(to_tsvector('english', coalesce(NEW.topic,'')), 'A') ||
    setweight(to_tsvector('english', coalesce(NEW.category,'')), 'B') ||
    setweight(to_tsvector('english', coalesce(NEW.company,'')), 'B') ||
    setweight(to_tsvector('english', coalesce(NEW.content,'')), 'C');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_knowledge_chunks_search_vector ON public.knowledge_chunks;
CREATE TRIGGER trg_knowledge_chunks_search_vector
  BEFORE INSERT OR UPDATE OF content, document_title, topic, category, company
  ON public.knowledge_chunks
  FOR EACH ROW EXECUTE FUNCTION public.knowledge_chunks_search_vector_update();

UPDATE public.knowledge_chunks SET search_vector =
  setweight(to_tsvector('english', coalesce(document_title,'')), 'A') ||
  setweight(to_tsvector('english', coalesce(topic,'')), 'A') ||
  setweight(to_tsvector('english', coalesce(category,'')), 'B') ||
  setweight(to_tsvector('english', coalesce(company,'')), 'B') ||
  setweight(to_tsvector('english', coalesce(content,'')), 'C')
WHERE search_vector IS NULL;

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_search_vector ON public.knowledge_chunks USING GIN(search_vector);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_verification_status ON public.knowledge_documents(verification_status);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_last_verified_date ON public.knowledge_documents(last_verified_date);

-- Hybrid search: vector + full-text + metadata filters
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks_hybrid (
  query_embedding vector(1536),
  query_text TEXT DEFAULT '',
  match_count int DEFAULT 6,
  filter_category TEXT DEFAULT NULL,
  filter_topic TEXT DEFAULT NULL,
  filter_company TEXT DEFAULT NULL,
  filter_job_role TEXT DEFAULT NULL,
  filter_source_type TEXT DEFAULT NULL,
  vector_weight FLOAT DEFAULT 0.7,
  text_weight FLOAT DEFAULT 0.3
) RETURNS TABLE (
  id UUID, document_id UUID, chunk_index INTEGER, content TEXT, category TEXT, topic TEXT,
  job_role TEXT, company TEXT, source_url TEXT, source_type TEXT, document_title TEXT,
  metadata JSONB, similarity FLOAT, text_rank FLOAT, hybrid_score FLOAT
)
LANGUAGE plpgsql AS $$
DECLARE tsq tsquery;
BEGIN
  IF query_text IS NOT NULL AND length(trim(query_text)) > 0 THEN
    tsq := websearch_to_tsquery('english', query_text);
  ELSE
    tsq := NULL;
  END IF;

  RETURN QUERY
  SELECT
    kc.id, kc.document_id, kc.chunk_index, kc.content, kc.category, kc.topic,
    kc.job_role, kc.company, kc.source_url, kc.source_type, kc.document_title,
    kc.metadata,
    (1 - (kc.embedding <=> query_embedding))::float AS similarity,
    (CASE WHEN tsq IS NULL THEN 0::float ELSE ts_rank_cd(kc.search_vector, tsq)::float END) AS text_rank,
    (
      (vector_weight * (1 - (kc.embedding <=> query_embedding))) +
      (text_weight * (CASE WHEN tsq IS NULL THEN 0 ELSE ts_rank_cd(kc.search_vector, tsq) END))
    )::float AS hybrid_score
  FROM public.knowledge_chunks kc
  JOIN public.knowledge_documents kd ON kd.id = kc.document_id
  WHERE kc.embedding IS NOT NULL
    AND kd.status = 'indexed'
    AND kd.deleted_at IS NULL
    AND (filter_category IS NULL OR kc.category = filter_category)
    AND (filter_topic IS NULL OR kc.topic = filter_topic)
    AND (filter_company IS NULL OR kc.company = filter_company)
    AND (filter_job_role IS NULL OR kc.job_role = filter_job_role)
    AND (filter_source_type IS NULL OR kc.source_type = filter_source_type)
  ORDER BY hybrid_score DESC
  LIMIT match_count;
END;
$$;

-- Ingestion/job audit
CREATE TABLE IF NOT EXISTS public.knowledge_ingestion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  action TEXT NOT NULL, -- ingest|reprocess|reindex|delete
  status TEXT NOT NULL DEFAULT 'pending', -- pending|processing|completed|failed
  requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  retry_count INTEGER NOT NULL DEFAULT 0,
  total_chunks INTEGER NOT NULL DEFAULT 0,
  processed_chunks INTEGER NOT NULL DEFAULT 0,
  failed_chunks INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_ingestion_jobs_document_id ON public.knowledge_ingestion_jobs(document_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_ingestion_jobs_status ON public.knowledge_ingestion_jobs(status);

ALTER TABLE public.knowledge_ingestion_jobs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated users can read knowledge ingestion jobs" ON public.knowledge_ingestion_jobs;
CREATE POLICY "Authenticated users can read knowledge ingestion jobs"
  ON public.knowledge_ingestion_jobs FOR SELECT USING (auth.role() = 'authenticated');

-- Extend existing match function to ignore deleted docs
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks (
  query_embedding vector(1536),
  match_count int DEFAULT 6,
  filter_category TEXT DEFAULT NULL,
  filter_topic TEXT DEFAULT NULL,
  filter_company TEXT DEFAULT NULL,
  filter_job_role TEXT DEFAULT NULL,
  filter_source_type TEXT DEFAULT NULL
) RETURNS TABLE (
  id UUID, document_id UUID, chunk_index INTEGER, content TEXT, category TEXT, topic TEXT,
  job_role TEXT, company TEXT, source_url TEXT, source_type TEXT, document_title TEXT,
  metadata JSONB, similarity FLOAT
)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT kc.id, kc.document_id, kc.chunk_index, kc.content, kc.category, kc.topic,
    kc.job_role, kc.company, kc.source_url, kc.source_type, kc.document_title,
    kc.metadata, 1 - (kc.embedding <=> query_embedding) AS similarity
  FROM public.knowledge_chunks kc
  JOIN public.knowledge_documents kd ON kd.id = kc.document_id
  WHERE kc.embedding IS NOT NULL
    AND kd.status = 'indexed'
    AND kd.deleted_at IS NULL
    AND (filter_category IS NULL OR kc.category = filter_category)
    AND (filter_topic IS NULL OR kc.topic = filter_topic)
    AND (filter_company IS NULL OR kc.company = filter_company)
    AND (filter_job_role IS NULL OR kc.job_role = filter_job_role)
    AND (filter_source_type IS NULL OR kc.source_type = filter_source_type)
  ORDER BY kc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
