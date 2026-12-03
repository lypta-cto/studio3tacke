# CLAUDE.md — studio3tacke (frontend)

An app for running Studio 3 tačke, Milica's ceramics studio. This is the Nuxt frontend; the API
lives in the sibling repo `../studio3tacke-backend` (FastAPI, **port 8006**)
and must be running for anything past the login screen to work.

Created on 2026-12-03 from Positive Vibes' shell (`lypta-cto/positivevibes`
@ `6d148a4`, itself from `admin-dashboard-template-front`), stripped to **Home** and **Settings**. The modules are
**Money** (the cash book) and **Studio** (programs, sessions, participants,
bookings); every module is defined from her documents first
(`docs/vision.md`, `docs/domain.md`).

## Stack

Nuxt 4 (`ssr: false`, static build) · Nuxt UI v4 · Tailwind CSS v4 · TypeScript.

## Commands

```bash
# Backend first — see ../studio3tacke-backend/CLAUDE.md
npm run dev        # dev server; Claude Code launch config "s3t-dev" (port 3600)
npm run lint       # eslint
npm run typecheck  # vue-tsc
npm run build      # production build
```

No frontend test suite — verification is `lint` + `typecheck` + checking the
running app in the browser.

`.env`: `NUXT_PUBLIC_API_BASE=http://localhost:8006/api/v1`
(production: `/api/v1` — same origin via Vercel rewrites, read at build time).

## Layout

- `app/pages/`
  - `index.vue` — Home, empty on purpose
  - `money/index.vue` — Money: the cash book a month at a time (`?month=`,
    `?tab=year`, filters in the query); `money/settings.vue` — accounts and
    categories. Pieces in `components/money/`, API in `useMoney.ts`
  - `studio/index.vue` — Sessions: the week's agenda (`?week=` its Monday),
    new session / course schedule; `studio/sessions/[id].vue` — the roster
    (add by name, came / no-show / cancelled, paid → a Money line);
    `studio/programs.vue`; `studio/participants/index.vue` + `[id].vue` —
    the people, their visits and history. Pieces in `components/studio/`,
    API and labels in `useStudio.ts`; session times are read off the API's
    string (`timeOf`, `dayOfIso` in `utils/dates.ts`), never through `Date`
  - `invoices.vue` — Invoices: her Fakturify invoices, mirrored read-only
    (sync, filters in the query, PDF, link to a Money line in
    `components/invoices/LinkPanel.vue`). API in `useInvoices.ts`
  - `settings.vue` — profile, workspace name/tagline, appearance
  - `login.vue` — Google first, email form folded behind it
  - `auth/callback.vue` — where Google sign-in lands
- `app/utils/` — `format.ts` (`formatMoney`, `parseAmount`, `parseQuickAmount`),
  `dates.ts` (Belgrade's today, months), `api-error.ts`
- `app/composables/` — `useApi` (fetch + one retry through `/auth/refresh`),
  `useAuth` (`can(role)` mirrors the backend's `Role.can` — keep them in step),
  `useNavigation` (the sidebar), `useThemeSettings`, `useWorkspace`,
  `useConfirm`, `useCommandPalette`, `useNotifications` (empty stub feed)
- `app/components/` — the shell and its building blocks: `AppPage`,
  `AppSidebar`, `ContentCard`, `DataTable`, `SheetCard`, `FormSlideover`,
  `StatCard`, `StatePill`, `EmptyState`, `ConfirmDialog`, `AvatarUpload`
- **The mark** — `AppLogoMark.vue` is an inline SVG of three dots painted
  with `currentColor`, so `text-primary` / `text-white` tint it. A real logo
  from the studio replaces that file and `public/favicon.svg`.
- **Her documents** — the raw material for every module is in
  `~/Documents/Projekti/Milica Savovic/Studio 3 tacke/Radna dokumentacija/`.

## Conventions

- All UI text in English.
- Never `git push` unless explicitly asked; verify locally first
  (`npm run lint && npm run typecheck && npm run build`, each on its own line —
  chaining with `&&` in one shell call has hidden a failing exit code before).
- Adding a section: page under `app/pages/`, one line in `useNavigation.ts`
  (in its group: Studio, Economy — each group opens with a `type: 'label'` line).
- Lists follow `docs/style.md` (the ledger sheet) — `SheetCard`, one shared
  grid template, badges and pills, icons over words.
- Never fire `/auth/refresh` twice in parallel: refresh tokens rotate and the
  second call logs the user out.
- When a piece of work lands, add a line to `docs/changelog.md`.

## Docs

`docs/vision.md` (what this is becoming, and the questions still open),
`domain.md` (the modules' model, the decisions and the questions for Milica),
`architecture.md` (the two-repo shape), `style.md` (the UI style the owner
signed off), `deploy.md` (the runbook: Vercel ×2 + Azure), `changelog.md`.

## Deploy

Vercel static site on **app.tritacke.com**; `vercel.json` rewrites `/api/*`
and `/uploads/*` to the backend (`studio3tacke-backend.vercel.app`) so the refresh cookie stays first-party
(Safari kills `SameSite=None`). Database is Azure Postgres (Flexible
Server, Germany West Central).

Everything the browser touches is one origin, **including Google sign-in** —
the backend's `BACKEND_URL` is the app's own domain, not the `vercel.app`
host. Details and the reason in `docs/deploy.md`.
