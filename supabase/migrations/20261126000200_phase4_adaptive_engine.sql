-- Migration 20261126000200: Phase 4 adaptive interview engine storage
-- Idempotent additions.

ALTER TABLE public.interview_sessions
  ADD COLUMN IF NOT EXISTS difficulty_policy TEXT DEFAULT 'ADAPTIVE',
  ADD COLUMN IF NOT EXISTS initial_difficulty TEXT;

CREATE TABLE IF NOT EXISTS public.interview_topic_performance (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  average_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  latest_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  recent_scores JSONB NOT NULL DEFAULT '[]'::jsonb,
  level TEXT NOT NULL DEFAULT 'average',
  trend TEXT NOT NULL DEFAULT 'stable',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, session_id, topic)
);

CREATE TABLE IF NOT EXISTS public.interview_difficulty_changes (
  id TEXT PRIMARY KEY,
  session_id UUID REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  topic TEXT,
  previous_difficulty TEXT NOT NULL,
  next_difficulty TEXT NOT NULL,
  reason TEXT,
  question_number INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interview_question_history (
  id TEXT PRIMARY KEY,
  session_id UUID REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  question_number INTEGER,
  question_text TEXT NOT NULL,
  topic TEXT,
  difficulty TEXT,
  source TEXT DEFAULT 'gemini',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_itp_user_session ON public.interview_topic_performance(user_id, session_id);
CREATE INDEX IF NOT EXISTS idx_idc_session ON public.interview_difficulty_changes(session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_iqh_session ON public.interview_question_history(session_id, created_at);

ALTER TABLE public.interview_topic_performance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_difficulty_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_question_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own topic performance" ON public.interview_topic_performance;
CREATE POLICY "Users manage own topic performance" ON public.interview_topic_performance
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own difficulty changes" ON public.interview_difficulty_changes;
CREATE POLICY "Users manage own difficulty changes" ON public.interview_difficulty_changes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own question history" ON public.interview_question_history;
CREATE POLICY "Users manage own question history" ON public.interview_question_history
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
