-- GD Topics Catalog Migration (PRISM Module 3.3)
CREATE TABLE IF NOT EXISTS public.gd_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('Technology & AI', 'Workplace & Careers', 'Education', 'Society & India', 'Abstract')),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  stance_a_label TEXT NOT NULL,
  stance_b_label TEXT NOT NULL,
  key_angles TEXT[] NOT NULL DEFAULT '{}',
  sample_facts TEXT[] NOT NULL DEFAULT '{}',
  ai_generated BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gd_topics_category_idx ON public.gd_topics (category, is_active);

ALTER TABLE public.gd_topics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "gd_topics_read_authenticated" ON public.gd_topics;
CREATE POLICY "gd_topics_read_authenticated" ON public.gd_topics
  FOR SELECT TO authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "gd_topics_admin_all" ON public.gd_topics;
CREATE POLICY "gd_topics_admin_all" ON public.gd_topics
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.is_active = true
        AND lower(m.role) IN ('admin', 'super_admin', 'tpo')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members m
      WHERE m.user_id = (SELECT auth.uid())
        AND m.is_active = true
        AND lower(m.role) IN ('admin', 'super_admin', 'tpo')
    )
  );
