-- Guided goals: the app owns the follow-up questions and derives progress from answers.
alter table public.goals
  add column if not exists checkin_frequency text not null default 'daily'
    check (checkin_frequency in ('daily','weekdays','weekly','custom')),
  add column if not exists checkin_days smallint[]
    check (checkin_days is null or checkin_days <@ array[0,1,2,3,4,5,6]::smallint[]);

create table public.goal_checkin_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  prompt text not null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index goal_checkin_questions_goal_idx on public.goal_checkin_questions(goal_id, sort_order);

create table public.goal_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  question_id uuid not null references public.goal_checkin_questions(id) on delete cascade,
  checkin_date date not null,
  answer text not null check (answer in ('yes','no','not_applicable','prefer_not')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(question_id, checkin_date)
);
create index goal_checkins_goal_date_idx on public.goal_checkins(goal_id, checkin_date);
create trigger goal_checkins_updated before update on public.goal_checkins
  for each row execute function public.set_updated_at();

alter table public.goal_checkin_questions enable row level security;
alter table public.goal_checkins enable row level security;
create policy goal_checkin_questions_owner on public.goal_checkin_questions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy goal_checkins_owner on public.goal_checkins for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Existing goals join the guided flow immediately; newly created goals receive
-- more specific reviewed questions from the application question library.
insert into public.goal_checkin_questions(user_id, goal_id, prompt, sort_order)
select user_id, id, 'Did you take the planned next step toward “' || title || '” today?', 0
from public.goals
where status in ('not_started', 'active', 'paused')
  and not exists (select 1 from public.goal_checkin_questions q where q.goal_id = goals.id);
