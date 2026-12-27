-- Practice Arena Full Schema: practice_questions, practice_resources, study_plans, user_question_progress

-- 1. Extend public.practice_questions cleanly (IF NOT EXISTS preserves existing rows)
ALTER TABLE public.practice_questions
  ADD COLUMN IF NOT EXISTS subtopic TEXT NOT NULL DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS statement TEXT,
  ADD COLUMN IF NOT EXISTS frequency TEXT DEFAULT 'medium' CHECK (frequency IN ('high', 'medium', 'low')),
  ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'concept' CHECK (type IN ('concept', 'coding', 'design', 'mcq')),
  ADD COLUMN IF NOT EXISTS approach TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS sample_answer TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS key_points TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS follow_ups TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS complexity TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS code_samples JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ai_generated BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reviewed BOOLEAN NOT NULL DEFAULT false;

-- Mark existing curated rows reviewed = true unless explicitly ai_generated
UPDATE public.practice_questions
SET reviewed = true
WHERE ai_generated = false AND reviewed = false;

CREATE INDEX IF NOT EXISTS idx_practice_questions_cat_active
  ON public.practice_questions (category, is_active, reviewed);

-- 2. Extend public.practice_resources
ALTER TABLE public.practice_resources
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'oop',
  ADD COLUMN IF NOT EXISTS subtopic TEXT NOT NULL DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'article' CHECK (type IN ('article', 'docs', 'repo', 'video', 'course')),
  ADD COLUMN IF NOT EXISTS is_free BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- 3. Study plans per category (14-day structured plan + user progress tracking)
CREATE TABLE IF NOT EXISTS public.study_plans (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  days JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_study_plan_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  completed_days INTEGER[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, category)
);

-- 4. Per-user question progress
CREATE TABLE IF NOT EXISTS public.user_question_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES public.practice_questions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'attempted', 'solved', 'bookmarked')),
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  attempts INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, question_id)
);

-- 5. RLS Policies
ALTER TABLE public.practice_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_study_plan_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_question_progress ENABLE ROW LEVEL SECURITY;

-- Students read active, reviewed rows only; admins manage all rows
DROP POLICY IF EXISTS "practice_questions_read_auth" ON public.practice_questions;
CREATE POLICY "practice_questions_read_auth"
  ON public.practice_questions FOR SELECT TO authenticated
  USING (
    (is_active = true AND reviewed = true)
    OR coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin')
  );

DROP POLICY IF EXISTS "practice_questions_admin_write" ON public.practice_questions;
CREATE POLICY "practice_questions_admin_write"
  ON public.practice_questions FOR ALL TO authenticated
  USING (coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin'))
  WITH CHECK (coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin'));

DROP POLICY IF EXISTS "practice_resources_read_auth" ON public.practice_resources;
CREATE POLICY "practice_resources_read_auth"
  ON public.practice_resources FOR SELECT TO authenticated
  USING (is_active = true OR coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin'));

DROP POLICY IF EXISTS "practice_resources_admin_write" ON public.practice_resources;
CREATE POLICY "practice_resources_admin_write"
  ON public.practice_resources FOR ALL TO authenticated
  USING (coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin'))
  WITH CHECK (coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin'));

DROP POLICY IF EXISTS "study_plans_read_auth" ON public.study_plans;
CREATE POLICY "study_plans_read_auth"
  ON public.study_plans FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "study_plans_admin_write" ON public.study_plans;
CREATE POLICY "study_plans_admin_write"
  ON public.study_plans FOR ALL TO authenticated
  USING (coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin'))
  WITH CHECK (coalesce((auth.jwt() -> 'user_metadata' ->> 'role'), '') IN ('admin', 'tpo', 'super_admin'));

DROP POLICY IF EXISTS "user_study_plan_progress_owner_all" ON public.user_study_plan_progress;
CREATE POLICY "user_study_plan_progress_owner_all"
  ON public.user_study_plan_progress FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "user_question_progress_owner_all" ON public.user_question_progress;
CREATE POLICY "user_question_progress_owner_all"
  ON public.user_question_progress FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));
