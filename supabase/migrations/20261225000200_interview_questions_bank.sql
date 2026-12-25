-- Interview Question Bank & Verified Resources Migration
CREATE TABLE IF NOT EXISTS public.interview_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL,
  subtopic TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  question TEXT NOT NULL,
  key_points TEXT[] NOT NULL DEFAULT '{}',
  red_flags TEXT[] NOT NULL DEFAULT '{}',
  follow_ups TEXT[] NOT NULL DEFAULT '{}',
  resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_generated BOOLEAN NOT NULL DEFAULT false,
  reviewed BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.interview_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "interview_questions_read_authenticated" ON public.interview_questions;
CREATE POLICY "interview_questions_read_authenticated" ON public.interview_questions
  FOR SELECT TO authenticated
  USING (true);

CREATE TABLE IF NOT EXISTS public.interview_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.interview_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "interview_resources_read_authenticated" ON public.interview_resources;
CREATE POLICY "interview_resources_read_authenticated" ON public.interview_resources
  FOR SELECT TO authenticated
  USING (true);
