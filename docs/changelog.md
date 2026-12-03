# Changelog

Newest first. One line per piece of work that lands.

## 2026-12-03

- **Created** from Positive Vibes' shell (frontend `6d148a4`, backend
  `c32851a`): Google sign-in, invited accounts, roles, Settings, workspace
  branding, `/privacy` and `/terms`, the Vercel → Render → Azure Postgres deploy
  shape. The fixes Positive Vibes paid for on its first day come with it
  (`useApiBase` falling back to `/api/v1`, the Google name on an invited
  account, the password with a `%` in `DATABASE_URL`).
- Studio 3 tačke branding: terracotta and warm-stone palette, a three-dot mark
  (`AppLogoMark.vue`, `public/favicon.svg`) in place of the theatre masks, a
  clay gradient on the sign-in screen in place of the theatre photograph.
- Local ports 8006 (API), 5438 (Postgres), 3600 (dev server).
- Not deployed. No domain module yet — see `vision.md`.
- Database decided: its own database and login (`studio3tacke`) on Positive
  Vibes' Azure Flexible Server, created by
  `studio3tacke-backend/scripts/azure-create-db.sql` (tested locally as a
  non-superuser admin, then Alembic as the new login). Not run on Azure yet.
- Domain: `tritacke.com` bought; the app goes on `app.tritacke.com`
  (Render URLs, Google redirect URI, the Vercel + DNS step in `deploy.md`).
- The API runs on **Vercel**, not Render: region fra1 next to the database, no
  connection pool there (shared B1ms server), uploads in `/tmp` until Azure Blob
  Storage, migrations from a laptop. The front's rewrites point at
  `studio3tacke-backend.vercel.app`; `deploy.md` rewritten for it.
- **API live on Vercel** (`studio3tacke-backend.vercel.app`, fra1): database
  `studio3tacke` created on Azure, migrations run, Milica and Luka invited as
  owners. The script now also hands over the `public` schema, which Azure
  gives to `azure_pg_admin`. Google sign-in and `app.tritacke.com` still to do.
