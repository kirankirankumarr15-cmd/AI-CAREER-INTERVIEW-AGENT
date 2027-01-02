-- PRISM Real-Time Cross-Dashboard Synchronization & Multi-Role Live User Activity
-- Idempotent migration: safe to re-run without dropping existing data.

-- 1. Extend profiles with updated_at & achievements if missing
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 2. Weekly Assignments table (Student -> Faculty/TPO/Admin synchronized)
CREATE TABLE IF NOT EXISTS public.weekly_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL DEFAULT 1 CHECK (week_number >= 1 AND week_number <= 52),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'General',
  due_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_weekly_assignments_user_week
  ON public.weekly_assignments (user_id, week_number, updated_at DESC);

ALTER TABLE public.weekly_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "weekly_assignments_student_own" ON public.weekly_assignments;
CREATE POLICY "weekly_assignments_student_own"
  ON public.weekly_assignments FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "weekly_assignments_staff_select" ON public.weekly_assignments;
CREATE POLICY "weekly_assignments_staff_select"
  ON public.weekly_assignments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.user_id = (select auth.uid())
        AND om.is_active = true
        AND om.role IN ('super_admin', 'institution_admin', 'admin', 'tpo', 'dpo', 'department_coordinator', 'faculty')
    )
    OR EXISTS (
      SELECT 1 FROM public.faculty_students fs
      WHERE fs.faculty_id = (select auth.uid())
        AND fs.student_id = weekly_assignments.user_id
    )
  );

-- 3. Multi-Role Real-Time User Sessions / Live Activity Tracking
CREATE TABLE IF NOT EXISTS public.user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('STUDENT', 'FACULTY', 'TPO', 'ADMIN')),
  status TEXT NOT NULL DEFAULT 'ONLINE' CHECK (status IN ('ONLINE', 'IDLE', 'OFFLINE')),
  current_module TEXT NOT NULL DEFAULT 'Dashboard',
  login_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  logout_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, session_id)
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_status
  ON public.user_sessions (user_id, status, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_sessions_role_login
  ON public.user_sessions (role, status, login_at DESC);

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_sessions_own_read" ON public.user_sessions;
CREATE POLICY "user_sessions_own_read"
  ON public.user_sessions FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "user_sessions_own_insert" ON public.user_sessions;
CREATE POLICY "user_sessions_own_insert"
  ON public.user_sessions FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "user_sessions_own_update" ON public.user_sessions;
CREATE POLICY "user_sessions_own_update"
  ON public.user_sessions FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "user_sessions_staff_read" ON public.user_sessions;
CREATE POLICY "user_sessions_staff_read"
  ON public.user_sessions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.user_id = (select auth.uid())
        AND om.is_active = true
        AND om.role IN ('super_admin', 'institution_admin', 'admin', 'tpo', 'dpo', 'department_coordinator', 'faculty')
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(coalesce(p.role, '')) IN ('admin', 'institution_admin', 'super_admin', 'tpo', 'dpo', 'hod', 'faculty')
    )
  );

-- 4. Staff read visibility for projects, skills, certifications, education (for Faculty/TPO/Admin sync)
DROP POLICY IF EXISTS "projects_staff_select" ON public.projects;
CREATE POLICY "projects_staff_select"
  ON public.projects FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.user_id = (select auth.uid())
        AND om.is_active = true
        AND om.role IN ('super_admin', 'institution_admin', 'admin', 'tpo', 'dpo', 'department_coordinator', 'faculty')
    )
    OR EXISTS (
      SELECT 1 FROM public.faculty_students fs
      WHERE fs.faculty_id = (select auth.uid())
        AND fs.student_id = projects.user_id
    )
  );

DROP POLICY IF EXISTS "certifications_staff_select" ON public.certifications;
CREATE POLICY "certifications_staff_select"
  ON public.certifications FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.user_id = (select auth.uid())
        AND om.is_active = true
        AND om.role IN ('super_admin', 'institution_admin', 'admin', 'tpo', 'dpo', 'department_coordinator', 'faculty')
    )
    OR EXISTS (
      SELECT 1 FROM public.faculty_students fs
      WHERE fs.faculty_id = (select auth.uid())
        AND fs.student_id = certifications.user_id
    )
  );

-- 5. Enable REPLICA IDENTITY FULL & add tables to supabase_realtime publication
DO $$
DECLARE
  tbl TEXT;
  tbl_list TEXT[] := ARRAY[
    'profiles',
    'projects',
    'skills',
    'education',
    'experiences',
    'certifications',
    'weekly_assignments',
    'roadmap_tasks',
    'assessment_attempts',
    'interview_sessions',
    'gd_sessions',
    'user_sessions',
    'student_presence',
    'student_activity_events'
  ];
BEGIN
  FOREACH tbl IN ARRAY tbl_list LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL;', tbl);
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
      EXCEPTION
        WHEN duplicate_object THEN NULL;
        WHEN undefined_object THEN NULL;
      END;
    END IF;
  END LOOP;
END $$;
