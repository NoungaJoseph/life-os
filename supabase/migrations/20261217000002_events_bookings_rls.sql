-- Keep the legacy events tables protected when applying the schema to this project.
-- Public event listings stay readable; booking rows remain scoped to their owner.
do $$
begin
  if to_regclass('public.events') is not null then
    execute 'alter table public.events enable row level security';
    execute 'drop policy if exists "Anyone can read events" on public.events';
    execute 'create policy "Anyone can read events" on public.events for select to public using (true)';
    execute 'drop policy if exists "Organizers can manage own events" on public.events';
    execute 'create policy "Organizers can manage own events" on public.events for all to public using (auth.uid() = organizer_id) with check (auth.uid() = organizer_id)';
  end if;

  if to_regclass('public.bookings') is not null then
    execute 'alter table public.bookings enable row level security';
    execute 'drop policy if exists "Users can create bookings" on public.bookings';
    execute 'create policy "Users can create bookings" on public.bookings for insert to public with check (auth.uid() = user_id)';
    execute 'drop policy if exists "Users can read own bookings" on public.bookings';
    execute 'create policy "Users can read own bookings" on public.bookings for select to public using (auth.uid() = user_id)';
  end if;
end
$$;
