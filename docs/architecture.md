# Architecture

Two repos, one app.

| Part | Repo | Runs on |
|---|---|---|
| Frontend (this repo) | `lypta-cto/studio3tacke` | Vercel, static site |
| API | `studio3tacke-backend` (sibling folder) | Vercel, Python function (fra1) |
| Database | — | Azure Postgres — database `studio3tacke` on Positive Vibes' Flexible Server |

Locally: API on **8006**, Postgres on **5438** (db `studio3tacke`), dev server
on **3600**. The numbers are offset from the other stacks in `~/Personal` so
they can all run at once.

## The shell

Nuxt 4 with `ssr: false`. Everything meaningful sits behind auth that only the
client can resolve — the API's httpOnly cookie never reaches a Nuxt server, so
SSR could only render the signed-out shell and then fight hydration over the
real UI. A private workspace needs no SEO.

- `app/layouts/default.vue` — sidebar + top bar + ⌘K search, the frame every
  page renders into via `AppPage`.
- `app/layouts/auth.vue` — the sign-in screen's split layout.
- `app/composables/useNavigation.ts` — the only place the sidebar is defined.
  A new section is a page under `app/pages/` plus one line here.
- `app/composables/useApi.ts` — `$fetch` with the bearer token, the refresh
  cookie, and a single retry through `/auth/refresh` on a 401.
- `app/composables/useAuth.ts` — the session. `can(role)` mirrors the backend's
  `Role.can`; keep the two in step.
- `app/composables/useThemeSettings.ts` / `useWorkspace.ts` — live theming and
  the workspace name, both editable in Settings, both persisted server-side.

## Sessions

The access token lives **in memory only** — never localStorage, which any XSS
can read. The long-lived credential is an httpOnly cookie owned by the API,
scoped to `/api/v1/auth`, stored server-side as a SHA-256 hash in
`refresh_tokens`. That table is what makes "sign out everywhere" real.

On a full page load, the global middleware trades the cookie for a fresh access
token before any page renders.

**Never fire `/auth/refresh` twice in parallel.** Refresh tokens rotate: the
second call presents a token the first one already spent, the server treats it
as a replay, and the session is killed.

## How a new section gets built

1. Backend: model → schema → router (copy the `users` router's shape), then
   `alembic revision --autogenerate`, review, `alembic upgrade head`.
2. Frontend: a composable per domain (`useX.ts`) that talks to `useApi()`, a
   page under `app/pages/`, one line in `useNavigation.ts`.
3. Screens follow `docs/style.md` (Apple's HIG) — `AppPage`, inset grouped
   `ListSection`s of `ListRow`s, forms in sheets, the one "+".
4. A line in `docs/changelog.md`.
