alter table public.savings_goals
  add column if not exists monthly_contribution numeric(16,2)
  check (monthly_contribution is null or monthly_contribution > 0);

alter table public.savings_goals
  drop constraint if exists savings_goals_kind_check;

alter table public.savings_goals
  add constraint savings_goals_kind_check
  check (kind in ('emergency', 'health', 'short_term', 'long_term', 'locked', 'other'));
