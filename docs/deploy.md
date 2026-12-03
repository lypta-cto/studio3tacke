# Deploy

**State on 2026-12-03:** database `studio3tacke` created on Azure (with the
schema fix, see step 1), migrations run, both owners invited; the API is live
at `studio3tacke-backend.vercel.app` (`/health` ok, database ok). **Left:** the
Google OAuth client (step 5) and the `app.tritacke.com` domain + DNS (step 4).

Domain `tritacke.com` bought 2026-12-03; the app lives on
**`app.tritacke.com`**, the bare domain stays free for a public studio site.

| Part | Where | Address |
|---|---|---|
| Front (this repo) | **Vercel** project `studio3tacke`, static site | `app.tritacke.com` (and `studio3tacke.vercel.app`) |
| API (`studio3tacke-backend`) | **Vercel** project `studio3tacke-backend`, Python function, region **fra1** | `studio3tacke-backend.vercel.app`, reached through the app domain |
| Database | **Azure Postgres** Flexible Server `positivevibesdb` (Positive Vibes'), West Europe, B1ms, PG 18 | database `studio3tacke`, login `studio3tacke` |
| Google sign-in | Google Cloud project **Studio 3 tačke** (`<project-id>`) | client "Studio 3 tačke web" |

Both halves are on Vercel (team "Lypta Innovation", Hobby), not Vercel + Render
as Positive Vibes is. `fp-atelier-backend` runs FastAPI on Vercel the same way.

## The one rule: everything goes through `app.tritacke.com`

`NUXT_PUBLIC_API_BASE` is `/api/v1` — no host. The front's `vercel.json`
rewrites `/api/*` and `/uploads/*` to `studio3tacke-backend.vercel.app`, so the
browser only ever sees one origin and the refresh cookie stays first-party
(`SameSite=Lax`; Safari discards `SameSite=None` by default).

**This includes Google sign-in.** The API's `BACKEND_URL` is
`https://app.tritacke.com`, *not* `studio3tacke-backend.vercel.app`, because
`BACKEND_URL` is what the Google callback URL is built from. Point it at the
API's own host and the callback sets the refresh cookie on a domain the
frontend never talks to: sign-in fails silently, with no error anywhere.

The front's `NUXT_PUBLIC_*` values are read **at build time**, so changing one
needs a redeploy. The API reads its variables at start, so changing one needs
a redeploy too (Vercel does not restart functions on its own).

## What being on Vercel changes for the API

- **Region `fra1`** (`vercel.json`). Vercel's default is the US; the database
  is in Amsterdam, and every query would pay a transatlantic round trip.
- **No connection pool** when `VERCEL` is set (`app/core/database.py`). The
  server is a B1ms shared with Positive Vibes, about 35 usable connections;
  per-instance pools would eat them.
- **Migrations do not run on deploy.** There is no container boot. Run them
  from a laptop (step 2) before pushing code that needs them.
- **No durable disk.** Only `/tmp` is writable and it goes with the instance;
  `UPLOAD_DIR` defaults to `/tmp/uploads` there. An uploaded avatar will not
  last — the Google picture is what shows anyway. Before any module stores her
  files (invoices, photos), uploads move to **Azure Blob Storage**.

## Order of operations

### 1. Database — Azure

**Decided 2026-12-03:** a new database on **Positive Vibes' Flexible Server**
(`positivevibesdb`, resource group `dashboards`, admin login `minjasavovic`),
not a server of its own — no extra monthly cost. It gets its own login, so this
app's `DATABASE_URL` cannot reach PV's data and PV's admin password never goes
into a second project.

`../studio3tacke-backend/scripts/azure-create-db.sql` does it in one go (role
`studio3tacke`, database `studio3tacke` owned by it, CONNECT revoked from
everyone else, and the `public` schema handed to `studio3tacke` — on Azure it
belongs to `azure_pg_admin`, which made the first migration fail with
"permission denied for schema public"). Run it once, from the backend folder;
psql asks for the admin password (twice — once more after `\connect`):

```bash
export S3T_DB_PASSWORD="$(openssl rand -hex 24)"
psql "host=positivevibesdb.postgres.database.azure.com port=5432 dbname=postgres user=minjasavovic sslmode=require" \
     -v app_password="$S3T_DB_PASSWORD" -f scripts/azure-create-db.sql
```

The password is hex, so nothing in it needs URL-escaping (Positive Vibes lost an
hour to a `%`). The connection string is then:

```
postgresql://studio3tacke:<S3T_DB_PASSWORD>@positivevibesdb.postgres.database.azure.com:5432/studio3tacke?sslmode=require
```

Use it exactly like that, `sslmode=require` and all: `Settings` rewrites
`postgresql://` → `postgresql+asyncpg://` and `sslmode=` → `ssl=` itself.

**Firewall:** the server has an `AllowAll 0.0.0.0–255.255.255.255` rule (since
PV's setup), which is what lets Vercel in — Vercel functions have no fixed
outbound IPs, so a narrower rule is not possible without a paid Vercel feature.
The logins are therefore the only lock; keep both passwords long and random.

**Shared server, shared limits:** CPU, memory, connections and backups are
shared with PV, and a restart or upgrade takes both down together. The day one
outgrows it, `pg_dump` the database to its own server and change `DATABASE_URL`.

### 2. Migrations

From the backend folder, in the same shell as step 1:

```bash
DATABASE_URL="postgresql://studio3tacke:$S3T_DB_PASSWORD@positivevibesdb.postgres.database.azure.com:5432/studio3tacke?sslmode=require" .venv/bin/alembic upgrade head
```

Again for every migration that lands, before (or right after) the push.

### 3. Vercel — the API (`studio3tacke-backend`)

Settings → Environment Variables, **Production**:

| Name | Value | |
|---|---|---|
| `ENVIRONMENT` | `production` | |
| `DEBUG` | `false` | |
| `COOKIE_SECURE` | `true` | |
| `COOKIE_SAMESITE` | `lax` | |
| `FRONTEND_URL` | `https://app.tritacke.com` | |
| `CORS_ORIGINS` | `https://app.tritacke.com` | |
| `BACKEND_URL` | `https://app.tritacke.com` | read the rule above |
| `GOOGLE_ALLOWED_EMAILS` | `milicasavovic29@gmail.com,luka.savovic@lypta.ai` | |
| `DATABASE_URL` | the string from step 1 | **secret** |
| `SECRET_KEY` | `.venv/bin/python -m app.cli secret` | **secret** |
| `GOOGLE_CLIENT_ID` | from step 5 | **secret** |
| `GOOGLE_CLIENT_SECRET` | from step 5 | **secret** |
| `FAKTURIFY_ADMIN_KEY` | Fakturify's metrics admin key — see "Fakturify" below | **secret**, optional |
| `FAKTURIFY_ACCOUNT_ID` | her Fakturify account's id (skips discovery) | **secret**, optional |
| `FAKTURIFY_ACCOUNT_PIB` | her PIB, if the id is not known yet | **secret**, optional |

Then Deployments → the latest → **Redeploy**. `/health` reports the database
and the live commit.

### 4. Vercel — the front (`studio3tacke`)

1. Environment variable `NUXT_PUBLIC_API_BASE` = `/api/v1`, as a plain
   variable — *not* "Sensitive". Vercel refuses to store a secret under a
   `NUXT_PUBLIC_` name and leaves it empty without saying so; that is the bug
   that killed Positive Vibes' sign-in on day one. (`useApiBase()` falls back
   to `/api/v1` anyway.)
2. Settings → **Domains** → add `app.tritacke.com`. Vercel prints the record to
   create; at the registrar's DNS it is a **CNAME**:

   | Type | Name | Value |
   |---|---|---|
   | CNAME | `app` | the target Vercel shows (`cname.vercel-dns.com` or a project-specific `…vercel-dns-0xx.com`) |

   The certificate follows by itself once the record resolves.

### 5. Google OAuth

Google Cloud project **Studio 3 tačke**, Google Auth Platform → Clients →
**Web application**, named "Studio 3 tačke web".

Authorised redirect URIs — both, exactly:

```
https://app.tritacke.com/api/v1/auth/google/callback
http://localhost:8006/api/v1/auth/google/callback
```

Branding → Authorised domains: `tritacke.com`.

The audience is **External**: Milica's address is a personal Gmail, so Internal
(lypta.ai accounts only) would lock out the person the app is for. Keep it in
**Testing** with both addresses as test users. Later Gmail access (a
"restricted" scope) works for test users without Google's verification review;
publishing with it would need one.

### 6. Accounts

There is no public sign-up. Create the accounts first, then each person claims
theirs with Google — the callback links the two by email:

```bash
DATABASE_URL="<the studio3tacke string>" .venv/bin/python -m app.cli invite milicasavovic29@gmail.com owner
DATABASE_URL="<the studio3tacke string>" .venv/bin/python -m app.cli invite luka.savovic@lypta.ai owner
```

No password is set, so there is nothing to send and nothing to guess.
`GOOGLE_ALLOWED_EMAILS` covers the same ground from the other side: an address
listed there gets an account created on first sign-in, with the default
`member` role. Both together means Milica gets in either way, as owner.

### 7. Fakturify (invoices) — optional

Without these the Invoices page says "Connect Fakturify" and nothing else
changes. With them, the API reads her invoices from Fakturify's metrics API
(`FAKTURIFY_API_BASE`, default `https://fakturio-api.onrender.com/api/v1/metrics`,
header `X-API-Key`):

- `GET /accounts?only=all` — only to find her account by `agency_pib`, and
  only while `FAKTURIFY_ACCOUNT_ID` is unset
- `GET /accounts/{id}/invoices?since=2020-01-01` — the sync
- `GET /accounts/{id}/invoices/{invoice id}/pdf` — a PDF, streamed through

**The key is too strong for the job.** Fakturify's per-account routes refuse
its "read" key, so the weakest key that works is the metrics **admin** key —
the one that, on Fakturify's side, can also list every account (with emails)
and change or delete them. This app never does: its client
(`studio3tacke-backend/app/services/fakturify.py`) only sends GETs, only to the
three paths above, only for her one account, and refuses anything else before
a request leaves the server (checked twice; `tests/test_fakturify.py`). But
the key itself sits in a second project on Vercel Hobby. So:

- Set **`FAKTURIFY_ACCOUNT_ID`**, not just the PIB, once the first sync has
  found it — then even the account listing is refused.
- Mark all three **Sensitive** in Vercel.
- **The proper fix is on Fakturify's side:** a per-account, read-only key
  (scoped to one `user_id`, GET on its invoices and PDFs only). When it
  exists, it replaces `FAKTURIFY_ADMIN_KEY` here and nothing else changes.

A rejected key comes back as a 400 ("Fakturify rejected the key"), never a
401 — a 401 would sign her out of the app.

## Verifying a deploy

- API, direct: `curl https://studio3tacke-backend.vercel.app/health` —
  `status`, `database`, `commit`.
- API, through the front: `curl https://app.tritacke.com/api/v1/workspace` —
  proves the rewrite, which is the half that actually matters.
- Front: `curl https://app.tritacke.com/_nuxt/builds/latest.json` — the `id`
  changes with every build.
- Sign-in: open `app.tritacke.com`, press Google. The address bar should never
  show `vercel.app`.

## Known rough edges

- **`FUNCTION_INVOCATION_FAILED` on every request** means the API could not
  start — almost always a missing `DATABASE_URL` or `SECRET_KEY`. Runtime Logs
  show the pydantic error.
- **`"database": "unavailable"`** with a timeout in the logs: the firewall
  rule, or the server is stopped. With a refusal: the login or password.
- **Hobby plan.** Vercel's Hobby tier is meant for non-commercial use; a
  business app belongs on Pro when the team moves there.
