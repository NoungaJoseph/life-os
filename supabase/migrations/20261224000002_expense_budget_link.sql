alter table public.expense_records
  add column scheduled_budget_id uuid references public.scheduled_budgets(id) on delete set null;

create index expense_records_scheduled_budget_idx
  on public.expense_records(user_id, scheduled_budget_id, spent_on)
  where scheduled_budget_id is not null;
