-- Practice Arena Question Bank, Verified Resources & Per-User Resource Progress

CREATE TABLE IF NOT EXISTS public.practice_questions (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'frontend',
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
  question_type TEXT NOT NULL CHECK (question_type IN ('mcq', 'output', 'fix_bug', 'concept', 'coding')),
  interview_frequency TEXT NOT NULL DEFAULT 'Common' CHECK (interview_frequency IN ('Common', 'Occasional')),
  languages JSONB NOT NULL DEFAULT '["JavaScript"]'::jsonb,
  prompt TEXT NOT NULL,
  options JSONB,
  starter_code TEXT,
  model_answer TEXT NOT NULL,
  explanation TEXT NOT NULL,
  hints JSONB NOT NULL DEFAULT '[]'::jsonb,
  estimated_minutes INTEGER NOT NULL DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.practice_resources (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('docs', 'video', 'article', 'practice', 'cheatsheet')),
  url TEXT NOT NULL,
  estimated_minutes INTEGER NOT NULL DEFAULT 10,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.resource_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL REFERENCES public.practice_resources(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, resource_id)
);

ALTER TABLE public.practice_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "practice_questions_read_auth" ON public.practice_questions;
CREATE POLICY "practice_questions_read_auth"
  ON public.practice_questions FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "practice_resources_read_auth" ON public.practice_resources;
CREATE POLICY "practice_resources_read_auth"
  ON public.practice_resources FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "resource_progress_owner_all" ON public.resource_progress;
CREATE POLICY "resource_progress_owner_all"
  ON public.resource_progress FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));
