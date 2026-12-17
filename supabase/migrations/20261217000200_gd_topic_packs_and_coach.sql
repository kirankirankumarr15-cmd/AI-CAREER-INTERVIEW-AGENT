-- PRISM Module 3.3: Group Discussion Topic Packs & RLS

CREATE TABLE IF NOT EXISTS public.gd_topic_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_key TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL DEFAULT 'Technology/AI',
  topic TEXT NOT NULL,
  definition TEXT NOT NULL,
  sub_themes JSONB NOT NULL DEFAULT '[]'::jsonb,
  args_for JSONB NOT NULL DEFAULT '[]'::jsonb,
  args_against JSONB NOT NULL DEFAULT '[]'::jsonb,
  balanced_view TEXT NOT NULL DEFAULT '',
  india_angles JSONB NOT NULL DEFAULT '[]'::jsonb,
  real_world_examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  probing_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.gd_topic_packs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "gd_topic_packs_read_auth" ON public.gd_topic_packs;
CREATE POLICY "gd_topic_packs_read_auth"
  ON public.gd_topic_packs FOR SELECT TO authenticated
  USING (true);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'gd_sessions'
  ) THEN
    ALTER TABLE public.gd_sessions ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gd_sessions_owner_all" ON public.gd_sessions;
    CREATE POLICY "gd_sessions_owner_all"
      ON public.gd_sessions FOR ALL TO authenticated
      USING (user_id = (select auth.uid()))
      WITH CHECK (user_id = (select auth.uid()));
  END IF;
END $$;
