create table if not exists public.module_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_key text not null check (module_key in ('water','nutrition','projects','work','workouts','grocery','inventory','reading','relationships')),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(user_id, module_key)
);
alter table public.module_settings enable row level security;
drop policy if exists module_settings_own on public.module_settings;
create policy module_settings_own on public.module_settings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.work_responsibilities add column if not exists next_due_on date;
alter table public.work_responsibilities add column if not exists last_completed_on date;
alter table public.work_responsibilities add column if not exists reminder_time time;
alter table public.food_logs add column if not exists calories_kcal numeric(8,1);
alter table public.food_logs add column if not exists protein_g numeric(7,1);
alter table public.food_logs add column if not exists carbs_g numeric(7,1);
alter table public.food_logs add column if not exists fat_g numeric(7,1);
alter table public.food_logs add column if not exists nutrition_note text;
alter table public.workouts add column if not exists target_reps integer check (target_reps > 0);
alter table public.workout_logs add column if not exists reps_completed integer check (reps_completed >= 0);

alter table public.work_responsibilities drop constraint if exists work_responsibilities_status_check;
alter table public.work_responsibilities add constraint work_responsibilities_status_check
  check (status in ('active','paused','done'));

alter table public.workouts drop constraint if exists workouts_kind_check;
alter table public.workouts add constraint workouts_kind_check
  check (kind in ('gym','home','walking','running','football','mobility','strength','recovery','other'));
