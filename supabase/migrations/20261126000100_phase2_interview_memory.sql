-- Migration 20261126000100: Phase 2 interview intelligence and conversational memory
-- Idempotent additions for existing PRISM interview tables.

ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS dialog_state TEXT DEFAULT 'NOT_STARTED',
  ADD COLUMN IF NOT EXISTS current_question_number INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_question TEXT,
  ADD COLUMN IF NOT EXISTS questions_asked JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS topics_covered JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS last_evaluation JSONB;

CREATE TABLE IF NOT EXISTS public.interview_messages (
  id TEXT PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL CHECK (speaker IN ('ai', 'user', 'system')),
  message TEXT NOT NULL,
  question_number INTEGER,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_interview_messages_session_created
  ON public.interview_messages(session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_interview_messages_user
  ON public.interview_messages(user_id);

ALTER TABLE public.interview_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own interview messages" ON public.interview_messages;
CREATE POLICY "Users manage own interview messages"
  ON public.interview_messages FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Ensure interview_sessions remains owner-protected (existing policies may already exist).
ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own interview sessions phase2" ON public.interview_sessions;
CREATE POLICY "Users manage own interview sessions phase2"
  ON public.interview_sessions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
