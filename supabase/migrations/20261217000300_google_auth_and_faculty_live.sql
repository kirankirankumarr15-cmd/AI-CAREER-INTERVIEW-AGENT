-- Google Auth, Roles, Consent Log, Student Presence, Activity Events, and Faculty Live Dashboard

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'student',
  ADD COLUMN IF NOT EXISTS usn TEXT,
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS batch TEXT;

CREATE TABLE IF NOT EXISTS public.faculty_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  department TEXT,
  batch TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (faculty_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.student_presence (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online', 'idle', 'offline')),
  current_module TEXT NOT NULL DEFAULT 'Dashboard',
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_activity_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  module TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('started', 'completed', 'abandoned')),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  score NUMERIC,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_student_activity_user_created
  ON public.student_activity_events (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.consent_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL DEFAULT 'faculty_activity_visibility',
  consented BOOLEAN NOT NULL DEFAULT true,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.faculty_nudges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.faculty_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_activity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_nudges ENABLE ROW LEVEL SECURITY;

-- Student Presence RLS
DROP POLICY IF EXISTS "presence_student_own" ON public.student_presence;
CREATE POLICY "presence_student_own"
  ON public.student_presence FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "presence_faculty_select" ON public.student_presence;
CREATE POLICY "presence_faculty_select"
  ON public.student_presence FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.faculty_students fs
      WHERE fs.faculty_id = (select auth.uid())
        AND fs.student_id = student_presence.user_id
    )
  );

-- Student Activity Events RLS
DROP POLICY IF EXISTS "activity_student_own" ON public.student_activity_events;
CREATE POLICY "activity_student_own"
  ON public.student_activity_events FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "activity_faculty_select" ON public.student_activity_events;
CREATE POLICY "activity_faculty_select"
  ON public.student_activity_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.faculty_students fs
      WHERE fs.faculty_id = (select auth.uid())
        AND fs.student_id = student_activity_events.user_id
    )
  );

-- Consent Log RLS
DROP POLICY IF EXISTS "consent_student_own" ON public.consent_log;
CREATE POLICY "consent_student_own"
  ON public.consent_log FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Faculty Students RLS
DROP POLICY IF EXISTS "faculty_students_select_own" ON public.faculty_students;
CREATE POLICY "faculty_students_select_own"
  ON public.faculty_students FOR SELECT TO authenticated
  USING (faculty_id = (select auth.uid()) OR student_id = (select auth.uid()));

-- Faculty Nudges RLS
DROP POLICY IF EXISTS "nudges_faculty_insert" ON public.faculty_nudges;
CREATE POLICY "nudges_faculty_insert"
  ON public.faculty_nudges FOR INSERT TO authenticated
  WITH CHECK (faculty_id = (select auth.uid()));

DROP POLICY IF EXISTS "nudges_select_involved" ON public.faculty_nudges;
CREATE POLICY "nudges_select_involved"
  ON public.faculty_nudges FOR SELECT TO authenticated
  USING (faculty_id = (select auth.uid()) OR student_id = (select auth.uid()));

-- 90-day retention cleanup function
CREATE OR REPLACE FUNCTION public.cleanup_old_student_activity_events()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
AS $$
  DELETE FROM public.student_activity_events
  WHERE created_at < now() - INTERVAL '90 days';
$$;
