-- Salary earners can schedule a guided contribution on a chosen day each month.
alter table public.goals
  drop constraint if exists goals_checkin_frequency_check,
  add constraint goals_checkin_frequency_check
    check (checkin_frequency in ('daily','weekdays','weekly','monthly','custom')),
  add column if not exists checkin_day_of_month smallint
    check (checkin_day_of_month is null or checkin_day_of_month between 1 and 28);
