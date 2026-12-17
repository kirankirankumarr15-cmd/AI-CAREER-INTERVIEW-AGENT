-- Job Snapshots & Company-Specific Preparation Kits with RLS

CREATE TABLE IF NOT EXISTS public.job_snapshots (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  location TEXT DEFAULT '',
  source TEXT DEFAULT '',
  apply_url TEXT DEFAULT '',
  description TEXT DEFAULT '',
  required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.prep_kits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES public.job_snapshots(id) ON DELETE CASCADE,
  kit_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);

ALTER TABLE public.job_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prep_kits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "job_snapshots_owner_all" ON public.job_snapshots;
CREATE POLICY "job_snapshots_owner_all"
  ON public.job_snapshots FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "prep_kits_owner_all" ON public.prep_kits;
CREATE POLICY "prep_kits_owner_all"
  ON public.prep_kits FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));
