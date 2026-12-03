# Deploy

**Not deployed yet.** This runbook is Positive Vibes' (live since 2026-09-21),
adapted for Studio 3 tačke on 2026-12-03. Every `<…>` is a value still to be
decided. Domain `tritacke.com` bought 2026-12-03; the app lives on
`app.tritacke.com`.

| Part | Where | Address |
|---|---|---|
| Front (this repo) | **Vercel**, static site | `app.tritacke.com` |
| API (`studio3tacke-backend`) | **Render**, docker, Frankfurt, starter | `studio3tacke-backend.onrender.com`, reached through the app domain |
| Database | **Azure Postgres**, Flexible Server — **Positive Vibes' server** | `positivevibesdb.postgres.database.azure.com`, database `studio3tacke`, login `studio3tacke` |
| Google sign-in | Google Cloud project **Studio 3 tačke** (`<project-id>`) | client "Studio 3 tačke web" |

Azure because the account is already there and this app sits next to the others
on it. Nothing in the app depends on the provider — the day it stops fitting,
the only thing that changes is `DATABASE_URL`.

## The one rule: everything goes through `app.tritacke.com`

`NUXT_PUBLIC_API_BASE` is `/api/v1` — no host. Vercel rewrites `/api/*` and
`/uploads/*` to the Render service, so the browser only ever sees one origin
and the refresh cookie stays first-party (`SameSite=Lax`; Safari discards
`SameSite=None` by default).

**This includes Google sign-in.** `BACKEND_URL` on Render is
`https://app.tritacke.com`, *not* the `onrender.com` host, because
`BACKEND_URL` is what the Google callback URL is built from. Point it at Render
directly and the callback sets the refresh cookie on `studio3tacke-backend.
onrender.com` — a domain the frontend never talks to. The browser keeps the
cookie, the app never sees it, and sign-in fails silently with no error
anywhere. Same origin, always.

Both frontend values are read **at build time** (a static site has no server to
read them later), so changing one needs a redeploy, not a restart.

The host in `vercel.json` has to match the Render service name in `render.yaml`
(`studio3tacke-backend`). Change one, change the other.

## Order of operations

### 1. Database — Azure

**Decided 2026-12-03:** a new database on **Positive Vibes' Flexible Server**
(`positivevibesdb`), not a server of its own — no extra monthly cost. It gets
its own login, so this app's `DATABASE_URL` cannot reach PV's data and PV's
admin password never goes into a second Render service.

`../studio3tacke-backend/scripts/azure-create-db.sql` does it in one go
(role `studio3tacke`, database `studio3tacke` owned by it, CONNECT revoked from
everyone else). Run it once, as the server admin, from the backend folder:

```bash
export S3T_DB_PASSWORD="$(openssl rand -hex 24)"
psql "host=positivevibesdb.postgres.database.azure.com port=5432 dbname=postgres user=<admin> sslmode=require" \
     -v app_password="$S3T_DB_PASSWORD" -f scripts/azure-create-db.sql
```

The password is hex, so nothing in it needs URL-escaping (Positive Vibes lost an
hour to a `%`). The connection string for Render is then:

```
postgresql://studio3tacke:<S3T_DB_PASSWORD>@positivevibesdb.postgres.database.azure.com:5432/studio3tacke?sslmode=require
```

Paste it into `DATABASE_URL` exactly like that, `sslmode=require` and all.
`Settings` rewrites `postgresql://` → `postgresql+asyncpg://` and `sslmode=` →
`ssl=` on the way in.

**The firewall** is the server's, shared with Positive Vibes. A Flexible Server
refuses every address it hasn't been told about, and the failure looks like a
hang rather than a refusal. The new Render service's outbound ranges (Render →
**Connect → Outbound**) must be allowed there — if they are the same Frankfurt
ranges PV already uses, nothing to add.

**Shared server, shared limits:** both apps share its CPU, connections and
backups, and a server restart or upgrade takes both down together. Fine at this
size; the day one of them outgrows it, `pg_dump` the database to a server of its
own and change `DATABASE_URL`.

### 2. Render

New → Blueprint → the `studio3tacke-backend` repo. `render.yaml` sets
everything except the secrets, which Render asks for once:

| | |
|---|---|
| `DATABASE_URL` | the Azure connection string from step 1 |
| `SECRET_KEY` | `python -m app.cli secret` |
| `FRONTEND_URL` | `https://app.tritacke.com` |
| `CORS_ORIGINS` | `https://app.tritacke.com` |
| `BACKEND_URL` | `https://app.tritacke.com` — read the rule above |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from step 3 |
| `GOOGLE_ALLOWED_EMAILS` | `milicasavovic29@gmail.com,luka.savovic@lypta.ai` |

Migrations run on container boot; `/health` reports the database and the live
commit hash.

### 3. Google OAuth

Google Cloud project **Studio 3 tačke** (`<project-id>`), Google Auth
Platform → Clients → **Web application**, named "Studio 3 tačke web".

Authorised redirect URIs — both, exactly:

```
https://app.tritacke.com/api/v1/auth/google/callback
http://localhost:8006/api/v1/auth/google/callback
```

The audience is **External**, not Internal: Milica's address is a personal
Gmail, so Internal — which means "lypta.ai accounts only" — would lock out the
person the app is for.

Publishing status is **Testing**, and a Testing app only admits addresses
listed as test users. Both are listed. The cost of staying in Testing is the
"Google hasn't verified this app" interstitial on first sign-in: click
*Advanced → Go to Studio 3 tačke* and it never asks again. Publishing removes
it, and needs no verification review because the app asks only for `openid`,
`email` and `profile` — but the Branding page has to be filled in first.

### 4. Accounts

There is no public sign-up. Create the account first, then the person claims it
with Google — the callback links the two by email:

```bash
DATABASE_URL="<the studio3tacke string>" python -m app.cli invite milicasavovic29@gmail.com owner
DATABASE_URL="<the studio3tacke string>" python -m app.cli invite luka.savovic@lypta.ai owner
```

Your own address has to be in the Azure firewall for this to reach the server —
see step 1.

No password is set, so there is nothing to send and nothing to guess.
`GOOGLE_ALLOWED_EMAILS` covers the same ground from the other side: an address
listed there gets an account created on first sign-in, with the default
`member` role. Both together means Milica gets in either way, as owner.

### 5. Vercel and the domain

`tritacke.com` was bought on 2026-12-03; the app is **`app.tritacke.com`**,
which leaves the bare domain free for a public studio site later.

1. Vercel → New Project → `lypta-cto/studio3tacke`. Framework preset **Nuxt**,
   build command the default (`nuxt build`; `ssr: false` makes it static).
2. Environment variable `NUXT_PUBLIC_API_BASE` = `/api/v1`, as a plain
   **Config** variable — *not* a Secret. Vercel refuses to store a Secret under
   a `NUXT_PUBLIC_` name and leaves it empty without saying so; that is the
   bug that killed Positive Vibes' sign-in on day one.
3. Project → Settings → **Domains** → add `app.tritacke.com`. Vercel prints the
   record to create; at the registrar's DNS it is a **CNAME**:

   | Type | Name | Value |
   |---|---|---|
   | CNAME | `app` | the target Vercel shows (`cname.vercel-dns.com` or a project-specific `…vercel-dns-0xx.com`) |

   The certificate follows by itself once the record resolves.
4. Google Auth Platform → **Branding** → Authorised domains: add
   `tritacke.com`, or the `https://app.tritacke.com/…` redirect URI is refused.

## Verifying a deploy

- API, direct: `curl https://studio3tacke-backend.onrender.com/health` —
  `status`, `database`, `commit` (first seven characters of the live commit).
- API, through Vercel: `curl https://app.tritacke.com/api/v1/workspace` —
  proves the rewrite, which is the half that actually matters.
- Front: `curl https://app.tritacke.com/_nuxt/builds/latest.json` — the
  `id` changes with every build, so it says whether the new bundle is live.
- Sign-in: open `app.tritacke.com`, press Google. The address bar should
  never show `onrender.com`.

## Known rough edges

- **Render starter sleeps.** The first request after an idle spell waits for a
  cold container. It looks like a hang on the login screen; it isn't.
- **The Azure firewall is the first thing to check** when the API answers
  `"database": "unavailable"` and the logs show a timeout rather than a refusal.
  A rule is missing, or Render's outbound IPs changed under you.
- **Uploads live on the Render disk** (`/var/data/uploads`, 1 GB). They survive
  deploys; they do not survive deleting the service.
