alter table public.calendar_events drop constraint if exists calendar_events_kind_check;
alter table public.calendar_events add constraint calendar_events_kind_check check (kind in ('event','meeting','follow_up','reminder','birthday'));
alter table public.calendar_events add column if not exists recurrence_rule text;
alter table public.calendar_events add constraint calendar_events_recurrence_check check (recurrence_rule is null or recurrence_rule = 'yearly');
