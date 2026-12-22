-- This table is read and written only by the server migration runner through
-- its privileged DATABASE_URL connection. It must never be accessible to app clients.
alter table if exists public.app_schema_migrations enable row level security;
revoke all on table public.app_schema_migrations from public, anon, authenticated;
