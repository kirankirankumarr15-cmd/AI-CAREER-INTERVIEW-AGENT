-- Idempotent migration for Learning Roadmap Task Tracking & Activity Launching
alter table if exists public.roadmap_tasks
  add column if not exists status text not null default 'pending'
    check (status in ('pending', 'todo', 'in_progress', 'completed', 'done', 'skipped')),
  add column if not exists topic text,
  add column if not exists subtopic text,
  add column if not exists difficulty text default 'Medium',
  add column if not exists activity_type text,
  add column if not exists activity_params jsonb default '{}'::jsonb,
  add column if not exists started_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists result_score numeric,
  add column if not exists attempt_id text,
  add column if not exists skip_reason text,
  add column if not exists sort_order integer default 0;

create index if not exists roadmap_tasks_user_status_idx
  on public.roadmap_tasks (user_id, status);

alter table if exists public.roadmap_tasks enable row level security;

drop policy if exists "Users can view own roadmap tasks" on public.roadmap_tasks;
create policy "Users can view own roadmap tasks"
  on public.roadmap_tasks for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can update own roadmap tasks" on public.roadmap_tasks;
create policy "Users can update own roadmap tasks"
  on public.roadmap_tasks for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users can insert own roadmap tasks" on public.roadmap_tasks;
create policy "Users can insert own roadmap tasks"
  on public.roadmap_tasks for insert
  to authenticated
  with check (user_id = auth.uid());
