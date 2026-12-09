-- Modules 2, 3, 4, 6, 7: Student Q&A Learning DB, Contextual Memory, Feedback, and Fine-Tuning Dataset Pipeline
-- Safely creates new tables without duplicating existing interview_sessions, knowledge_documents, or knowledge_chunks.

CREATE TABLE IF NOT EXISTS public.student_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  question_text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  subject TEXT,
  topic TEXT,
  source_module TEXT NOT NULL DEFAULT 'interview', -- interview|chat|practice|assessment
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.student_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  question_id UUID REFERENCES public.student_questions(id) ON DELETE SET NULL,
  student_answer TEXT NOT NULL,
  ai_answer TEXT,
  retrieved_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  evaluation JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_version TEXT,
  prompt_version TEXT,
  latency_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.conversation_sessions (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  module TEXT NOT NULL DEFAULT 'interview',
  target_role TEXT,
  company TEXT,
  summary TEXT,
  preferred_language TEXT,
  consent_retention BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.conversation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL REFERENCES public.conversation_sessions(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL, -- ai|user|system
  message TEXT NOT NULL,
  topic TEXT,
  retrieved_chunk_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.answer_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT,
  question_text TEXT NOT NULL,
  ai_answer TEXT NOT NULL,
  feedback_type TEXT NOT NULL, -- helpful|not_helpful|incorrect|incomplete|needs_simpler|needs_example
  corrected_answer TEXT,
  subject TEXT,
  topic TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending_review', -- pending_review|approved|rejected
  confidence_score REAL DEFAULT 0.5,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_learning_examples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_question TEXT NOT NULL,
  retrieved_context TEXT,
  expected_answer TEXT NOT NULL,
  corrected_answer TEXT,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'Intermediate',
  source_references JSONB NOT NULL DEFAULT '[]'::jsonb,
  quality_score REAL NOT NULL DEFAULT 0.8,
  human_verified BOOLEAN NOT NULL DEFAULT false,
  dataset_version TEXT NOT NULL DEFAULT 'v1',
  content_hash TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_response_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT,
  model_name TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  rag_used BOOLEAN NOT NULL DEFAULT false,
  rag_chunk_count INTEGER NOT NULL DEFAULT 0,
  hallucination_risk TEXT DEFAULT 'low',
  source_support_score REAL DEFAULT 0,
  latency_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.student_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_learning_examples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_response_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own student_questions" ON public.student_questions;
CREATE POLICY "Users read own student_questions" ON public.student_questions FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users read own student_answers" ON public.student_answers;
CREATE POLICY "Users read own student_answers" ON public.student_answers FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users manage own conversation_sessions" ON public.conversation_sessions;
CREATE POLICY "Users manage own conversation_sessions" ON public.conversation_sessions FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users read own conversation_messages" ON public.conversation_messages;
CREATE POLICY "Users read own conversation_messages" ON public.conversation_messages FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users read own answer_feedback" ON public.answer_feedback;
CREATE POLICY "Users read own answer_feedback" ON public.answer_feedback FOR SELECT USING (auth.uid() = user_id);
