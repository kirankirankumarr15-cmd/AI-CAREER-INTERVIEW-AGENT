-- Role Blueprints & RAG Tagging Migration
CREATE TABLE IF NOT EXISTS public.role_blueprints (
  role TEXT PRIMARY KEY,
  weights JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.role_blueprints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "role_blueprints_read_authenticated" ON public.role_blueprints;
CREATE POLICY "role_blueprints_read_authenticated" ON public.role_blueprints
  FOR SELECT TO authenticated
  USING (true);

ALTER TABLE public.interview_questions
  ADD COLUMN IF NOT EXISTS role_tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS company_tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS level TEXT NOT NULL DEFAULT 'fresher',
  ADD COLUMN IF NOT EXISTS source_urls TEXT[] NOT NULL DEFAULT '{}';
