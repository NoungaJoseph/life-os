# MY LIFE OS admin backend

This is a separate, service-role backend for trusted administrators. It verifies every bearer token with Supabase Auth and allows access only when the user's trusted `app_metadata.role` is `admin` or the user ID is listed in `ADMIN_USER_IDS`. Never put the service-role key in the web app or mobile app.

## Setup

1. The backend reads Supabase connection values from `server/.env`, the same file used by the main API. Create `apps/admin/.env` from `.env.example` and set `ADMIN_USER_IDS` to your Supabase user UUID (or assign trusted `app_metadata.role=admin`). Supabase values in this file are optional overrides.
2. Start it from the repository root with `npm run dev:admin`, or from `apps/admin` with `npm run dev`.
3. Open `http://localhost:4100` for the standalone admin website. If no administrator exists yet, the sign-in page offers one-time first-admin setup. Enter the admin's name, email, and password; setup is limited to localhost and closes as soon as the account is created. The new account receives the trusted `app_metadata.role=admin` role and can then sign in normally.

## Routes

- `GET /health` — service health.
- `GET /api/admin/overview` — counts for profiles and core planning and money records.
- `GET /api/admin/users?page=1&perPage=50&search=` — paginated users and safe profile labels.
- `GET /api/admin/users/:id` — one user's auth metadata and profile.
- `PATCH /api/admin/users/:id/status` with `{ "status": "active" | "suspended" }` — reactivate or suspend sign-in; writes an audit entry.
- `GET /api/admin/audit?limit=50` — recent administrator access actions.

The audit table migration is `supabase/migrations/20261228000001_admin_audit_logs.sql`.
