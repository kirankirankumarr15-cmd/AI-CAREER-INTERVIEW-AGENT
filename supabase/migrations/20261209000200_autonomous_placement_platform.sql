-- Migration 20261209000200: Autonomous AI Placement & Job Application Platform
-- Safely creates tables for job discovery, matching, application tracking, approvals, audit logs, automation rules, and improvement plans.

CREATE TABLE IF NOT EXISTS public.student_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  doc_type TEXT NOT NULL, -- Resume|Degree|Marksheet|Internship|Experience|Project|Certification|Other
  mime_type TEXT,
  extracted_text TEXT,
  extracted_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  conflicts_detected JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by_student BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.job_sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL, -- greenhouse|lever|remotive|arbeitnow|official_careers|portal_restricted
  base_url TEXT NOT NULL,
  api_available BOOLEAN NOT NULL DEFAULT false,
  automation_permitted BOOLEAN NOT NULL DEFAULT false,
  terms_notes TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.job_listings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  description TEXT NOT NULL,
  required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  experience_requirement TEXT,
  education_requirement TEXT,
  cgpa_min REAL,
  backlogs_allowed BOOLEAN,
  salary TEXT,
  location TEXT,
  work_mode TEXT DEFAULT 'onsite', -- remote|hybrid|onsite
  application_deadline TIMESTAMPTZ,
  posted_at TIMESTAMPTZ,
  apply_url TEXT NOT NULL,
  source TEXT NOT NULL,
  application_method TEXT NOT NULL DEFAULT 'manual_external', -- api|browser_assisted|manual_external
  content_hash TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'active', -- active|expired
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_listings_status ON public.job_listings(status);
CREATE INDEX IF NOT EXISTS idx_job_listings_company ON public.job_listings(company);

CREATE TABLE IF NOT EXISTS public.job_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES public.job_listings(id) ON DELETE CASCADE,
  eligibility_status TEXT NOT NULL, -- Eligible|Not Eligible|Insufficient Information
  match_category TEXT NOT NULL, -- Excellent Match|Good Match|Partial Match|Not Eligible|Insufficient Information
  skills_match_pct INTEGER NOT NULL DEFAULT 0,
  resume_match_pct INTEGER NOT NULL DEFAULT 0,
  relevance_score INTEGER NOT NULL DEFAULT 0,
  missing_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, job_id)
);

CREATE TABLE IF NOT EXISTS public.student_automation_rules (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  autonomy_mode TEXT NOT NULL DEFAULT 'approval', -- assisted|approval|pre_authorised
  max_applications INTEGER NOT NULL DEFAULT 25,
  allowed_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_cities JSONB NOT NULL DEFAULT '[]'::jsonb,
  min_match_score INTEGER NOT NULL DEFAULT 75,
  exclude_paid_registration BOOLEAN NOT NULL DEFAULT true,
  require_verified_only BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.application_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id TEXT REFERENCES public.job_listings(id) ON DELETE SET NULL,
  company TEXT NOT NULL,
  job_title TEXT NOT NULL,
  apply_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Prepared',
  autonomy_mode TEXT NOT NULL DEFAULT 'approval',
  resume_version_id TEXT,
  cover_letter TEXT,
  form_responses JSONB NOT NULL DEFAULT '{}'::jsonb,
  submission_confirmation TEXT,
  next_action TEXT,
  deadline TIMESTAMPTZ,
  notes TEXT,
  applied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.application_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.application_records(id) ON DELETE SET NULL,
  task_id TEXT,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ai_agent_tasks (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  instruction TEXT NOT NULL,
  autonomy_mode TEXT NOT NULL DEFAULT 'approval',
  status TEXT NOT NULL DEFAULT 'running',
  discovered_count INTEGER NOT NULL DEFAULT 0,
  matched_count INTEGER NOT NULL DEFAULT 0,
  prepared_count INTEGER NOT NULL DEFAULT 0,
  submitted_count INTEGER NOT NULL DEFAULT 0,
  report JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.improvement_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  weak_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  daily_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  weekly_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.student_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_agent_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.improvement_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own student_documents" ON public.student_documents;
CREATE POLICY "Users manage own student_documents" ON public.student_documents FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users manage own job_matches" ON public.job_matches;
CREATE POLICY "Users manage own job_matches" ON public.job_matches FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users manage own automation_rules" ON public.student_automation_rules;
CREATE POLICY "Users manage own automation_rules" ON public.student_automation_rules FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users manage own application_records" ON public.application_records;
CREATE POLICY "Users manage own application_records" ON public.application_records FOR ALL USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users read own application_audit_logs" ON public.application_audit_logs;
CREATE POLICY "Users read own application_audit_logs" ON public.application_audit_logs FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users read own ai_agent_tasks" ON public.ai_agent_tasks;
CREATE POLICY "Users read own ai_agent_tasks" ON public.ai_agent_tasks FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users manage own improvement_plans" ON public.improvement_plans;
CREATE POLICY "Users manage own improvement_plans" ON public.improvement_plans FOR ALL USING (auth.uid() = user_id);
