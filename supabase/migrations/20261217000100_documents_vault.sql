-- Documents Vault: private 'documents' bucket + 'documents' table with RLS

CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'resume' CHECK (type IN ('resume', 'cover_letter', 'certificate', 'other')),
  file_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'resume',
  ADD COLUMN IF NOT EXISTS file_path TEXT,
  ADD COLUMN IF NOT EXISTS mime_type TEXT DEFAULT 'application/octet-stream',
  ADD COLUMN IF NOT EXISTS size_bytes BIGINT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_primary BOOLEAN DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_documents_user_created
  ON public.documents (user_id, created_at DESC);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "documents_owner_select" ON public.documents;
CREATE POLICY "documents_owner_select"
  ON public.documents FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "documents_owner_insert" ON public.documents;
CREATE POLICY "documents_owner_insert"
  ON public.documents FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "documents_owner_update" ON public.documents;
CREATE POLICY "documents_owner_update"
  ON public.documents FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "documents_owner_delete" ON public.documents;
CREATE POLICY "documents_owner_delete"
  ON public.documents FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

-- Private storage bucket 'documents'
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "documents_bucket_owner_select" ON storage.objects;
CREATE POLICY "documents_bucket_owner_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);

DROP POLICY IF EXISTS "documents_bucket_owner_insert" ON storage.objects;
CREATE POLICY "documents_bucket_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);

DROP POLICY IF EXISTS "documents_bucket_owner_update" ON storage.objects;
CREATE POLICY "documents_bucket_owner_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);

DROP POLICY IF EXISTS "documents_bucket_owner_delete" ON storage.objects;
CREATE POLICY "documents_bucket_owner_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);
