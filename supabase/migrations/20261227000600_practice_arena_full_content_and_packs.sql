-- Practice Arena Full Content, Resources & Three Placement Packs Migration
-- Idempotent migration (safe to re-run without dropping existing data)

-- 1. Extend practice_questions to support mcq/short/coding/design/sql/aptitude/hr + solver verification
ALTER TABLE IF EXISTS public.practice_questions
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS subtopic text,
  ADD COLUMN IF NOT EXISTS statement text,
  ADD COLUMN IF NOT EXISTS type text DEFAULT 'mcq',
  ADD COLUMN IF NOT EXISTS options jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS correct_option text,
  ADD COLUMN IF NOT EXISTS explanation text,
  ADD COLUMN IF NOT EXISTS steps text,
  ADD COLUMN IF NOT EXISTS frequency text DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS hints text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS approach text,
  ADD COLUMN IF NOT EXISTS sample_answer text,
  ADD COLUMN IF NOT EXISTS key_points text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS follow_ups text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS complexity text,
  ADD COLUMN IF NOT EXISTS code_samples jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS ai_generated boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reviewed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verified_by_solver boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

UPDATE public.practice_questions
  SET category = COALESCE(category, subject_id),
      statement = COALESCE(statement, description),
      correct_option = COALESCE(correct_option, correct_answer)
  WHERE category IS NULL OR statement IS NULL OR correct_option IS NULL;

CREATE INDEX IF NOT EXISTS idx_pq_category_reviewed_verified
  ON public.practice_questions (category, is_active, reviewed, verified_by_solver);

-- Enforce strict student read RLS: active + reviewed + solver-verified only; admin write
ALTER TABLE IF EXISTS public.practice_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Practice questions readable when active and reviewed" ON public.practice_questions;
DROP POLICY IF EXISTS "Practice questions readable when active reviewed and verified" ON public.practice_questions;
CREATE POLICY "Practice questions readable when active reviewed and verified"
  ON public.practice_questions FOR SELECT
  TO authenticated
  USING (
    (is_active = true AND reviewed = true AND verified_by_solver = true)
    OR public.is_admin_user()
  );

DROP POLICY IF EXISTS "Admin manages practice questions" ON public.practice_questions;
CREATE POLICY "Admin manages practice questions"
  ON public.practice_questions FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

-- 2. Practice Resources (scoped by category or pack)
CREATE TABLE IF NOT EXISTS public.practice_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL DEFAULT 'category' CHECK (scope IN ('category', 'pack')),
  scope_id text NOT NULL,
  category text,
  subtopic text,
  how_to_use text,
  title text NOT NULL,
  url text NOT NULL UNIQUE,
  type text NOT NULL DEFAULT 'article' CHECK (type IN ('article', 'docs', 'repo', 'video', 'course', 'official')),
  is_free boolean NOT NULL DEFAULT true,
  last_checked_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.practice_resources
  ADD COLUMN IF NOT EXISTS scope text NOT NULL DEFAULT 'category',
  ADD COLUMN IF NOT EXISTS scope_id text,
  ADD COLUMN IF NOT EXISTS how_to_use text;

CREATE INDEX IF NOT EXISTS idx_pr_scope
  ON public.practice_resources (scope, scope_id, is_active);

ALTER TABLE public.practice_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read active practice resources" ON public.practice_resources;
CREATE POLICY "Authenticated users read active practice resources"
  ON public.practice_resources FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin_user());

DROP POLICY IF EXISTS "Admin manages practice resources" ON public.practice_resources;
CREATE POLICY "Admin manages practice resources"
  ON public.practice_resources FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

-- 3. Test Blueprints (TCS NQT, Generic IT Placement, Core CS 40-Q, Aptitude Sprint)
CREATE TABLE IF NOT EXISTS public.test_blueprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  mode text NOT NULL,
  total_minutes integer NOT NULL,
  negative_marking numeric NOT NULL DEFAULT 0,
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.test_blueprints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read active test blueprints" ON public.test_blueprints;
CREATE POLICY "Authenticated users read active test blueprints"
  ON public.test_blueprints FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin_user());

DROP POLICY IF EXISTS "Admin manages test blueprints" ON public.test_blueprints;
CREATE POLICY "Admin manages test blueprints"
  ON public.test_blueprints FOR ALL
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

-- 4. Test Attempts (Server-authoritative deadline, autosave, section scores)
CREATE TABLE IF NOT EXISTS public.test_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blueprint_id uuid REFERENCES public.test_blueprints(id) ON DELETE SET NULL,
  pack_slug text NOT NULL,
  mode text NOT NULL,
  set_label text,
  started_at timestamptz NOT NULL DEFAULT now(),
  server_deadline timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'expired', 'auto_submitted')),
  score numeric DEFAULT 0,
  total_marks numeric DEFAULT 0,
  percentage numeric DEFAULT 0,
  section_scores jsonb NOT NULL DEFAULT '[]'::jsonb,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  tab_switches integer NOT NULL DEFAULT 0,
  readiness_estimate text,
  autosaved_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_test_attempts_user
  ON public.test_attempts (user_id, pack_slug, started_at DESC);

ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own test attempts" ON public.test_attempts;
CREATE POLICY "Users manage own test attempts"
  ON public.test_attempts FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- 5. Ensure study_plans & user_question_progress exist
CREATE TABLE IF NOT EXISTS public.study_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  title text NOT NULL,
  days jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_question_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id text NOT NULL,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'attempted', 'solved', 'bookmarked')),
  score numeric NOT NULL DEFAULT 0,
  last_attempt_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  UNIQUE (user_id, question_id)
);

ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_question_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read active study plans" ON public.study_plans;
CREATE POLICY "Authenticated users read active study plans"
  ON public.study_plans FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_admin_user());

DROP POLICY IF EXISTS "Users manage own question progress" ON public.user_question_progress;
CREATE POLICY "Users manage own question progress"
  ON public.user_question_progress FOR ALL
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
