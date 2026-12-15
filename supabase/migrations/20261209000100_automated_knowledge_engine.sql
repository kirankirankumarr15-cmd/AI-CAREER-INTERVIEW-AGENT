-- Migration 20261209000100: Automated Interview Knowledge Engine tables
-- Safely extends existing knowledge_documents & knowledge_chunks tables without duplicating them.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.knowledge_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL,
  url TEXT NOT NULL,
  source_group TEXT NOT NULL,
  category TEXT NOT NULL,
  company TEXT,
  crawl_strategy TEXT NOT NULL DEFAULT 'html',
  license TEXT NOT NULL DEFAULT 'Public Educational',
  permission_status TEXT NOT NULL DEFAULT 'permitted', -- permitted|metadata_only|restricted
  verified BOOLEAN NOT NULL DEFAULT true,
  last_checked_at TIMESTAMPTZ,
  last_status TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.knowledge_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chunk_id UUID NOT NULL REFERENCES public.knowledge_chunks(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  embedding_model TEXT NOT NULL DEFAULT 'gemini-embedding-001',
  embedding_version TEXT NOT NULL DEFAULT 'v1',
  dimensions INTEGER NOT NULL DEFAULT 1536,
  embedding vector(1536),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(chunk_id, embedding_model, embedding_version)
);

CREATE TABLE IF NOT EXISTS public.generated_interview_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES public.knowledge_documents(id) ON DELETE SET NULL,
  topic TEXT NOT NULL,
  subtopic TEXT,
  question TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  detailed_explanation TEXT NOT NULL,
  beginner_explanation TEXT NOT NULL,
  real_world_example TEXT,
  difficulty_level TEXT NOT NULL DEFAULT 'Intermediate',
  expected_interview_level TEXT NOT NULL DEFAULT 'Fresher / Entry-Level',
  question_type TEXT NOT NULL DEFAULT 'conceptual', -- basic|intermediate|advanced|conceptual|coding|scenario|follow_up|hr|resume
  related_concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
  keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  programming_language TEXT,
  job_role TEXT,
  company TEXT,
  coding_details JSONB, -- problem_statement, input_output, constraints, test_cases, expected_solution, time_complexity, space_complexity, common_mistakes
  original_source TEXT,
  source_url TEXT,
  license_metadata TEXT,
  is_ai_generated BOOLEAN NOT NULL DEFAULT true,
  validation_status TEXT NOT NULL DEFAULT 'validated', -- validated|needs_review|rejected
  last_verified_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gen_q_topic ON public.generated_interview_questions(topic);
CREATE INDEX IF NOT EXISTS idx_gen_q_company ON public.generated_interview_questions(company);
CREATE INDEX IF NOT EXISTS idx_gen_q_role ON public.generated_interview_questions(job_role);
CREATE INDEX IF NOT EXISTS idx_gen_q_diff ON public.generated_interview_questions(difficulty_level);

CREATE TABLE IF NOT EXISTS public.ingestion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL DEFAULT 'discovery', -- discovery|incremental_update|reprocess|qa_generation|manual_upload
  status TEXT NOT NULL DEFAULT 'queued', -- queued|running|completed|failed
  source_id TEXT,
  target_url TEXT,
  documents_discovered INTEGER NOT NULL DEFAULT 0,
  documents_indexed INTEGER NOT NULL DEFAULT 0,
  documents_skipped INTEGER NOT NULL DEFAULT 0,
  documents_failed INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  logs JSONB NOT NULL DEFAULT '[]'::jsonb,
  triggered_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.knowledge_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_interview_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read knowledge sources" ON public.knowledge_sources;
CREATE POLICY "Authenticated users can read knowledge sources"
  ON public.knowledge_sources FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated users can read generated questions" ON public.generated_interview_questions;
CREATE POLICY "Authenticated users can read generated questions"
  ON public.generated_interview_questions FOR SELECT USING (auth.role() = 'authenticated');
