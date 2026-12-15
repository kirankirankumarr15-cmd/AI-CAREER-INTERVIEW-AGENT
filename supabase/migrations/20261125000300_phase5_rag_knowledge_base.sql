-- Migration version: 20261125000300
-- ==============================================================================
-- PRISM PHASE 5: RAG (Retrieval-Augmented Generation) Knowledge Base Migration
-- ==============================================================================

-- 1. Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Knowledge Documents Table
CREATE TABLE IF NOT EXISTS public.knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  file_name TEXT,
  file_type TEXT NOT NULL DEFAULT 'text/plain', -- 'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'manual'
  file_size INTEGER DEFAULT 0,
  content_hash TEXT NOT NULL, -- SHA-256 hash to prevent duplicate ingestion
  version INTEGER DEFAULT 1,
  category TEXT NOT NULL, -- 'PROGRAMMING_LANGUAGES', 'DSA', 'DATABASES', 'CS_FUNDAMENTALS', 'WEB_DEV', 'HR', 'COMPANY_PREPARATION'
  topic TEXT NOT NULL,
  job_role TEXT,
  company TEXT,
  source_url TEXT,
  source_type TEXT NOT NULL DEFAULT 'verified_curriculum', -- 'verified_curriculum', 'official_career_page', 'company_doc', 'admin_upload', 'question_bank'
  verification_status TEXT NOT NULL DEFAULT 'Verified' CHECK (verification_status IN ('Verified', 'Unverified', 'Needs Review', 'Outdated')),
  last_verified_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  reviewer TEXT,
  ingestion_status TEXT NOT NULL DEFAULT 'completed' CHECK (ingestion_status IN ('queued', 'processing', 'completed', 'failed')),
  error_message TEXT,
  chunk_count INTEGER DEFAULT 0,
  created_by TEXT DEFAULT 'system',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Knowledge Document Chunks Table (with 1536-dimensional vector embedding)
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES public.knowledge_documents(id) ON DELETE CASCADE NOT NULL,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  embedding vector(1536) NOT NULL,
  token_count INTEGER DEFAULT 0,
  category TEXT NOT NULL,
  topic TEXT NOT NULL,
  job_role TEXT,
  company TEXT,
  source_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'Verified',
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Ingestion Jobs Table (for asynchronous tracking & retry)
CREATE TABLE IF NOT EXISTS public.knowledge_ingestion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES public.knowledge_documents(id) ON DELETE CASCADE NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  total_chunks INTEGER DEFAULT 0,
  processed_chunks INTEGER DEFAULT 0,
  failed_chunks INTEGER DEFAULT 0,
  retry_count INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Indexes for fast retrieval & hybrid search
CREATE INDEX IF NOT EXISTS idx_kdocs_hash ON public.knowledge_documents(content_hash);
CREATE INDEX IF NOT EXISTS idx_kdocs_cat_topic ON public.knowledge_documents(category, topic);
CREATE INDEX IF NOT EXISTS idx_kdocs_company ON public.knowledge_documents(company);
CREATE INDEX IF NOT EXISTS idx_kchunks_doc_id ON public.knowledge_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_kchunks_cat_topic ON public.knowledge_chunks(category, topic);
CREATE INDEX IF NOT EXISTS idx_kchunks_company ON public.knowledge_chunks(company);
CREATE INDEX IF NOT EXISTS idx_kchunks_tsv ON public.knowledge_chunks USING GIN(tsv);

-- Vector similarity index (HNSW for high-performance cosine similarity)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE indexname = 'idx_kchunks_embedding_hnsw'
  ) THEN
    CREATE INDEX idx_kchunks_embedding_hnsw ON public.knowledge_chunks USING hnsw (embedding vector_cosine_ops);
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'HNSW index creation deferred or not supported in this pgvector version, falling back to default.';
END $$;

-- 6. Vector Similarity Search Function (RPC)
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks (
  query_embedding vector(1536),
  match_count INT DEFAULT 5,
  min_similarity FLOAT DEFAULT 0.5,
  filter_category TEXT DEFAULT NULL,
  filter_topic TEXT DEFAULT NULL,
  filter_company TEXT DEFAULT NULL,
  filter_role TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  content TEXT,
  category TEXT,
  topic TEXT,
  job_role TEXT,
  company TEXT,
  source_url TEXT,
  verification_status TEXT,
  similarity FLOAT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    kc.id,
    kc.document_id,
    kc.content,
    kc.category,
    kc.topic,
    kc.job_role,
    kc.company,
    kc.source_url,
    kc.verification_status,
    (1 - (kc.embedding <=> query_embedding))::FLOAT AS similarity
  FROM public.knowledge_chunks kc
  WHERE
    (1 - (kc.embedding <=> query_embedding)) >= min_similarity
    AND (filter_category IS NULL OR kc.category = filter_category)
    AND (filter_topic IS NULL OR kc.topic = filter_topic)
    AND (filter_company IS NULL OR kc.company = filter_company OR kc.company IS NULL)
    AND (filter_role IS NULL OR kc.job_role = filter_role OR kc.job_role IS NULL)
    AND kc.verification_status != 'Outdated'
  ORDER BY kc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- 7. Hybrid Search Function (Vector Cosine Similarity + tsvector Keyword Matching)
CREATE OR REPLACE FUNCTION public.hybrid_search_knowledge_chunks (
  query_embedding vector(1536),
  query_text TEXT,
  match_count INT DEFAULT 5,
  vector_weight FLOAT DEFAULT 0.7,
  fulltext_weight FLOAT DEFAULT 0.3,
  filter_category TEXT DEFAULT NULL,
  filter_topic TEXT DEFAULT NULL,
  filter_company TEXT DEFAULT NULL,
  filter_role TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  document_id UUID,
  content TEXT,
  category TEXT,
  topic TEXT,
  job_role TEXT,
  company TEXT,
  source_url TEXT,
  verification_status TEXT,
  score FLOAT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  parsed_tsquery tsquery;
BEGIN
  parsed_tsquery := plainto_tsquery('english', query_text);

  RETURN QUERY
  SELECT
    kc.id,
    kc.document_id,
    kc.content,
    kc.category,
    kc.topic,
    kc.job_role,
    kc.company,
    kc.source_url,
    kc.verification_status,
    (
      vector_weight * (1 - (kc.embedding <=> query_embedding)) +
      fulltext_weight * COALESCE(ts_rank_cd(kc.tsv, parsed_tsquery), 0.0)
    )::FLOAT AS score
  FROM public.knowledge_chunks kc
  WHERE
    (filter_category IS NULL OR kc.category = filter_category)
    AND (filter_topic IS NULL OR kc.topic = filter_topic)
    AND (filter_company IS NULL OR kc.company = filter_company OR kc.company IS NULL)
    AND (filter_role IS NULL OR kc.job_role = filter_role OR kc.job_role IS NULL)
    AND kc.verification_status != 'Outdated'
  ORDER BY score DESC
  LIMIT match_count;
END;
$$;

-- 8. Row Level Security (RLS)
ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_ingestion_jobs ENABLE ROW LEVEL SECURITY;

-- Everyone (students and authenticated users) can READ verified knowledge chunks
CREATE POLICY "Public read access for verified knowledge chunks"
ON public.knowledge_chunks FOR SELECT
TO authenticated, anon
USING (verification_status IN ('Verified', 'Needs Review'));

CREATE POLICY "Public read access for verified knowledge documents"
ON public.knowledge_documents FOR SELECT
TO authenticated, anon
USING (verification_status IN ('Verified', 'Needs Review'));

-- Only admins / service role can INSERT, UPDATE, DELETE
CREATE POLICY "Service role full access on knowledge_documents"
ON public.knowledge_documents FOR ALL
TO service_role
USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on knowledge_chunks"
ON public.knowledge_chunks FOR ALL
TO service_role
USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on knowledge_ingestion_jobs"
ON public.knowledge_ingestion_jobs FOR ALL
TO service_role
USING (true) WITH CHECK (true);
