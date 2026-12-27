-- Rich Audit Trail Schema, Application Deduplication Constraint, and Append-Only RLS

-- 1. Extend application_audit_logs with structured event fields (preserves legacy rows)
ALTER TABLE public.application_audit_logs
  ADD COLUMN IF NOT EXISTS event_type TEXT,
  ADD COLUMN IF NOT EXISTS entity_type TEXT CHECK (entity_type IN ('application', 'job', 'resume', 'agent')),
  ADD COLUMN IF NOT EXISTS entity_id TEXT,
  ADD COLUMN IF NOT EXISTS job_id TEXT,
  ADD COLUMN IF NOT EXISTS company TEXT,
  ADD COLUMN IF NOT EXISTS job_title TEXT,
  ADD COLUMN IF NOT EXISTS from_status TEXT,
  ADD COLUMN IF NOT EXISTS to_status TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Backfill event_type from legacy action where null
UPDATE public.application_audit_logs
SET event_type = action
WHERE event_type IS NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created
  ON public.application_audit_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_entity
  ON public.application_audit_logs (user_id, entity_type, created_at DESC);

-- 2. Partial unique constraint to stop duplicate applications per (user_id, job_id)
-- Note: if existing duplicates prevent index creation, review them with scripts/list-duplicate-applications.mjs first.
CREATE UNIQUE INDEX IF NOT EXISTS idx_application_records_user_job_unique
  ON public.application_records (user_id, job_id)
  WHERE job_id IS NOT NULL;

-- 3. Strict RLS on application_audit_logs: SELECT and INSERT for owner only, no UPDATE/DELETE
ALTER TABLE public.application_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own application_audit_logs" ON public.application_audit_logs;
CREATE POLICY "Users read own application_audit_logs"
  ON public.application_audit_logs FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users insert own application_audit_logs" ON public.application_audit_logs;
CREATE POLICY "Users insert own application_audit_logs"
  ON public.application_audit_logs FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users update own application_audit_logs" ON public.application_audit_logs;
DROP POLICY IF EXISTS "Users delete own application_audit_logs" ON public.application_audit_logs;
