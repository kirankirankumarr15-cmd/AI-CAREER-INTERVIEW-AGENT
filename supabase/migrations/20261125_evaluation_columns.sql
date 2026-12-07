-- Phase 3: store evaluations in your EXISTING answers table (no new tables).
-- Replace public.interview_answers with your real table name (same as DB.answers in lib/evaluation/config.ts).

alter table public.interview_answers
  add column if not exists evaluation          jsonb,
  add column if not exists evaluation_score    numeric(3,1) check (evaluation_score between 0 and 10),
  add column if not exists topics_to_improve   text[],
  add column if not exists evaluation_version  text,
  add column if not exists evaluated_at        timestamptz;

-- RLS: if the table already has owner-based policies (user_id = auth.uid()), the new columns inherit them.
-- Check with:  select policyname, cmd, qual from pg_policies where tablename = 'interview_answers';
-- If RLS is NOT enabled yet:
-- alter table public.interview_answers enable row level security;

-- Tamper protection: students must not be able to write their own scores through the client.
-- Only the server (service role) or a DB admin may change the evaluation columns; for anyone else the values are kept as they were.
create or replace function public.protect_evaluation_columns()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    if tg_op = 'INSERT' then
      new.evaluation := null;
      new.evaluation_score := null;
      new.topics_to_improve := null;
      new.evaluation_version := null;
      new.evaluated_at := null;
    else
      new.evaluation := old.evaluation;
      new.evaluation_score := old.evaluation_score;
      new.topics_to_improve := old.topics_to_improve;
      new.evaluation_version := old.evaluation_version;
      new.evaluated_at := old.evaluated_at;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_evaluation_columns on public.interview_answers;
create trigger protect_evaluation_columns
  before insert or update on public.interview_answers
  for each row execute function public.protect_evaluation_columns();

-- Optional, only if your questions table has no topic column yet:
-- alter table public.interview_questions add column if not exists topic text;
-- NOTE: do not add reference/expected-answer columns to a table students can SELECT from, or they can read the answers.
