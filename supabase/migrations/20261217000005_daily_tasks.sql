-- Morning Plan tasks are day intentions, not hard deadlines.
alter table public.tasks
  add column is_daily boolean not null default false;

create index tasks_user_daily_due_idx
  on public.tasks (user_id, is_daily, due_date)
  where completed_at is null;
