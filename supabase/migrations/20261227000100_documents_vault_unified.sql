-- Unified Idempotent Documents Vault Migration
-- Run in Supabase SQL Editor (safe to run multiple times; preserves existing data)

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text,
  original_name text,
  name text,
  category text not null default 'other'
    check (category in ('resume','cover_letter','certificate','report','other')),
  type text default 'resume',
  mime_type text default 'application/octet-stream',
  size_bytes bigint default 0,
  storage_path text,
  file_path text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.documents add column if not exists file_name text;
alter table public.documents add column if not exists original_name text;
alter table public.documents add column if not exists name text;
alter table public.documents add column if not exists category text not null default 'other';
alter table public.documents add column if not exists type text default 'resume';
alter table public.documents add column if not exists mime_type text default 'application/octet-stream';
alter table public.documents add column if not exists size_bytes bigint default 0;
alter table public.documents add column if not exists storage_path text;
alter table public.documents add column if not exists file_path text;
alter table public.documents add column if not exists is_primary boolean not null default false;
alter table public.documents add column if not exists created_at timestamptz not null default now();
alter table public.documents add column if not exists updated_at timestamptz not null default now();

create index if not exists documents_user_idx on public.documents (user_id, created_at desc);

create unique index if not exists documents_one_primary
  on public.documents (user_id, category) where is_primary;

alter table public.documents enable row level security;

drop policy if exists "documents_select_own" on public.documents;
create policy "documents_select_own" on public.documents
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "documents_insert_own" on public.documents;
create policy "documents_insert_own" on public.documents
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "documents_update_own" on public.documents;
create policy "documents_update_own" on public.documents
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "documents_delete_own" on public.documents;
create policy "documents_delete_own" on public.documents
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Private storage bucket 'documents'
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do update set public = false;

drop policy if exists "documents_storage_select_own" on storage.objects;
create policy "documents_storage_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents_storage_insert_own" on storage.objects;
create policy "documents_storage_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents_storage_update_own" on storage.objects;
create policy "documents_storage_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "documents_storage_delete_own" on storage.objects;
create policy "documents_storage_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
