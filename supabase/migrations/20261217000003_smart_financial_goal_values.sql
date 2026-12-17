-- A financial guided check-in represents a planned contribution amount.
-- Kept separate so installations that already applied guided check-ins upgrade safely.
alter table public.goals
  add column if not exists checkin_value numeric
  check (checkin_value is null or checkin_value > 0);
