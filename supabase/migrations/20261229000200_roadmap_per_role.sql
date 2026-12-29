-- Idempotent migration for per-domain (user_id, role_id) roadmap storage
alter table if exists public.roadmaps
  add column if not exists role_id text,
  add column if not exists version integer not null default 1,
  add column if not exists last_accessed_at timestamptz not null default now();

update public.roadmaps
set role_id = lower(regexp_replace(coalesce(target_role, 'full-stack-developer'), '[^a-zA-Z0-9]+', '-', 'g'))
where role_id is null;

create index if not exists roadmaps_user_role_idx
  on public.roadmaps (user_id, role_id);
