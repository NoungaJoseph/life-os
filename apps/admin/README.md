# MY LIFE OS admin portal

The local admin portal sends authentication and admin requests to the Render API configured by `PUBLIC_API_URL`. It does not need or store a Supabase service-role key. The Render server verifies the admin's Supabase access token and uses its own server-side credentials for admin operations.

## Run locally

1. Set `PUBLIC_API_URL` in `server/.env` or `apps/admin/.env` to the Render API origin. The default is `https://lifeos-backend-gs37.onrender.com`.
2. Start the portal from the repository root with `npm run dev:admin`, or from `apps/admin` with `npm run dev`.
3. Open `http://localhost:4101` and sign in with an account that has `app_metadata.role=admin`.

## Render API routes

The Render server exposes protected admin routes under `/api/v1/admin`. Requests require a Supabase access token belonging to an admin account.

- `GET /api/v1/admin/overview`
- `GET /api/v1/admin/users?page=1&perPage=50&search=`
- `GET /api/v1/admin/users/:id`
- `GET /api/v1/admin/users/:id/history?page=1&perPage=50`
- `PATCH /api/v1/admin/users/:id/status` with `{ "status": "active" | "suspended" }`
- `GET /api/v1/admin/audit?limit=50`

The overview includes successful deposit and withdrawal totals, a 14-day volume breakdown, recorded fees from completed payment metadata, and a separate estimate at the requested 0.5% rate.

Deploy the server changes to Render before using these routes; the local portal proxies through to the deployed API.
