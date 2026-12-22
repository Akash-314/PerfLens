# PerfLens release checklist

## Prepare staging

1. Use Node 24 and install dependencies with `npm ci` and `npm --prefix server ci`. Keep development dependencies available during the build. The current server start script also needs `tsx` at runtime.
2. Run `npm run verify` from the repository root. It runs lint, server type checking, the frontend production build and Vitest. The UI tests use local fixtures. The crawler tests need Chromium and outbound access to example.com.
3. Run Chromium as an unprivileged worker with sandbox support. Confirm the host can launch the bundled browser, restrict worker network access to public destinations and test platform memory and request timeouts. The current scan request stays open during analysis. Stopping the wait in the client does not terminate a server job.
4. Route `/api/v1` to Express and serve the built `dist` directory. For separate origins, set `VITE_API_BASE_URL` before building and set `CORS_ORIGIN` to the frontend origin on the API. Use HTTPS.
5. Set `NODE_ENV=production`, a unique random `JWT_SECRET` of at least 32 characters, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the server. Keep the service role key out of client builds. Configure a real PageSpeed key or leave it unset. Check [AI configuration](AI_BYOK.md) before enabling customer keys.
6. Configure `VITE_TERMS_URL`, `VITE_PRIVACY_URL` and `VITE_SUPPORT_EMAIL` with published documents and a monitored inbox. Support opens an email draft. Confirm the mail client handoff and links work before inviting users.

## Database rollout

Use a dedicated staging database. Capture a backup and the current grants and policies before changing permissions.

- For a new project, run [supabase_schema.sql](../server/supabase_schema.sql).
- For an existing installation, first confirm that the six application tables and their columns match the schema. Verify every backend instance uses the service role. Apply [001_server_only_access.sql](../server/migrations/001_server_only_access.sql) in staging. The migration enables row level security and removes direct access for anonymous and authenticated client roles on these tables. Review any other apps that use the same tables before rollout.
- Previous setup scripts granted schema-wide and default privileges. The migration deliberately leaves unrelated tables, routines and future object defaults untouched. Review those separately with the database owner.
- Verify login, project creation, report history, PDF export, deletion and AI settings against staging. Confirm two independent test accounts only see their own data. On failure, stop the rollout and restore the prior app and captured database configuration.

## Smoke tests before launch

- Check `GET /api/v1/health` for HTTP 200 and a connected database. Confirm unavailable storage returns 503.
- Start on the landing page with a URL containing a path. Register or sign in and confirm the URL remains in the scan form.
- Scan one page twice using identical settings, then a second page on the same host. Check that history retains all runs and trends only compare matching measurements. Older reports without device metadata are excluded from trends.
- Exercise mobile and desktop scans and browser-only mode. Check PDF metadata, partial reports, retry after a failed save, private links after refresh and browser Back.
- Measure latency and memory under expected traffic and with a large report history. History still loads full report records and is subject to database response limits. Size the workload accordingly before launch.
- Check real PageSpeed and configured AI provider responses, fallback handling and usage accounting. Automated provider fixtures do not verify external credentials or billing.
