-- PRISM Interview Room Upgrade Migration
-- Safely ensures interview_sessions, interview_turns, interview_question_bank RLS,
-- and private interview-audio storage bucket with (select auth.uid()) policies.

CREATE TABLE IF NOT EXISTS public.interview_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'Software Developer',
  type TEXT NOT NULL DEFAULT 'Technical',
  difficulty TEXT NOT NULL DEFAULT 'Beginner',
  mode TEXT NOT NULL DEFAULT 'voice',
  status TEXT NOT NULL DEFAULT 'in_progress',
  overall_score NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS role TEXT,
  ADD COLUMN IF NOT EXISTS type TEXT,
  ADD COLUMN IF NOT EXISTS difficulty TEXT,
  ADD COLUMN IF NOT EXISTS mode TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'in_progress',
  ADD COLUMN IF NOT EXISTS overall_score NUMERIC,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS language TEXT DEFAULT 'English',
  ADD COLUMN IF NOT EXISTS answer_mode TEXT DEFAULT 'voice',
  ADD COLUMN IF NOT EXISTS use_resume BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS job_description TEXT,
  ADD COLUMN IF NOT EXISTS store_audio BOOLEAN DEFAULT false;

CREATE TABLE IF NOT EXISTS public.interview_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  order_no INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL CHECK (kind IN ('question', 'followup', 'answer')),
  text TEXT NOT NULL,
  scores JSONB,
  feedback JSONB,
  audio_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_interview_turns_session_order
  ON public.interview_turns (session_id, order_no);

CREATE INDEX IF NOT EXISTS idx_interview_sessions_user_created
  ON public.interview_sessions (user_id, created_at DESC);

ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_turns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "interview_sessions_owner_all" ON public.interview_sessions;
CREATE POLICY "interview_sessions_owner_all"
  ON public.interview_sessions
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "interview_turns_owner_all" ON public.interview_turns;
CREATE POLICY "interview_turns_owner_all"
  ON public.interview_turns
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.interview_sessions s
      WHERE s.id = interview_turns.session_id
        AND s.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.interview_sessions s
      WHERE s.id = interview_turns.session_id
        AND s.user_id = (select auth.uid())
    )
  );

-- Ensure interview_question_bank is read-only for authenticated users
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'interview_question_bank'
  ) THEN
    ALTER TABLE public.interview_question_bank ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "interview_question_bank_read_authenticated" ON public.interview_question_bank;
    CREATE POLICY "interview_question_bank_read_authenticated"
      ON public.interview_question_bank
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

-- Private bucket for opt-in interview audio recordings
INSERT INTO storage.buckets (id, name, public)
VALUES ('interview-audio', 'interview-audio', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "interview_audio_owner_select" ON storage.objects;
CREATE POLICY "interview_audio_owner_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'interview-audio' AND (storage.foldername(name))[1] = (select auth.uid())::text);

DROP POLICY IF EXISTS "interview_audio_owner_insert" ON storage.objects;
CREATE POLICY "interview_audio_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'interview-audio' AND (storage.foldername(name))[1] = (select auth.uid())::text);

DROP POLICY IF EXISTS "interview_audio_owner_delete" ON storage.objects;
CREATE POLICY "interview_audio_owner_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'interview-audio' AND (storage.foldername(name))[1] = (select auth.uid())::text);
