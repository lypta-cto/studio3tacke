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
  - `index.vue` — Today: today's sessions with their people and who still
    owes, "Needs you", the rest of the week, money as one line; Add person
    as the one primary, then Payment in · Expense · New session · More
    (`docs/ux-milica.md`; pieces in `components/home/`, data in `useToday.ts`)
  - `more.vue` — the phone's More tab (Courses, Events, Vouchers, Sales,
    Invoices, Settings, Sign out)
  - `money/index.vue` — Money: the balance first (Count the Jar), this month
    (In / Out / Net, refunds, count differences, before payouts), expenses by
    group with Marketing on its own, payouts, income and expense by category,
    the ledger, balances. The book (Studio / Radnja) is in the header menu
    (`useBook`, cookie `s3t-book`); `?month=`, `?tab=year`, `?group=`,
    `?line=<id>` and the filters live in the query. `money/settings.vue` —
    accounts and categories (an expense category has a group). Pieces in
    `components/money/`, API in `useMoney.ts`
  - `studio/index.vue` — Sessions: the week's agenda (`?week=` its Monday),
    "Date to be set", new session / course schedule;
    `studio/sessions/[id].vue` — the session: group bookings, attendance,
    who ran it (team chips), cancel; `studio/bookings/[id].vue` — one
    booking: seats, people, pay, move, cancel seats with a refund, redeem a
    voucher
  - `studio/courses/index.vue` + `[id].vue` — course blocks: members, classes
    used / left, make-ups, add a member, the block's payment
  - `studio/events/index.vue` + `[id].vue` — events (birthday, team
    building…): people, price, advances, costs, result
  - `studio/vouchers/index.vue` + `[id].vue` — gift vouchers: sell, use
    (book on a session or a block), undo, payment, refund
  - `studio/sales/index.vue` + `[id].vue` — product and service sales by
    sales point and month; `studio/sales/catalogue.vue` — products and shops.
    API in `useSales.ts`
  - `studio/clients/index.vue` + `[id].vue` — People: persons and companies,
    how they found us, history, payments, vouchers; a company's people and
    contact; the Members tab (`?tab=members`). `studio/members/print.vue` —
    the membership cards on A4, then "Mark as printed". API in `useMembers.ts`
  - `studio/calendar.vue` — the month (or agenda) with occupancy: filled /
    max, below min, full, pending; planning tiles, "Copy Free Places", print.
    API in `useSchedule.ts`
  - `join.vue` — the tablet's join form (guest-facing, in Serbian, no app
    shell): finds or makes the person, gives the member number
  - `studio/programs.vue` — workshops, courses, events, services (reached
    from Settings, not the sidebar).
    Studio pieces in `components/studio/`, API and labels in `useStudio.ts`;
    session times are read off the API's string (`timeOf`, `dayOfIso` in
    `utils/dates.ts`), never through `Date`; `starts_at` can be null (date
    to be set)
  - `invoices.vue` — Invoices: her Fakturify invoices, mirrored read-only
    (sync, filters in the query, PDF, link to a Money line in
    `components/invoices/LinkPanel.vue`). API in `useInvoices.ts`
  - `settings/index.vue` — profile, studio name/tagline, appearance
    (light/dark, the accent), the team (`components/studio/TeamSection.vue`,
    API in `useTeam.ts`), the payment instructions;
    `settings/schedule.vue` — the weekly schedule's slots and "Generate
    Sessions" (`components/schedule/`)
  - `login.vue` — Google first, email form folded behind it
  - `auth/callback.vue` — where Google sign-in lands
- `app/utils/` — `format.ts` (`formatMoney`, `parseAmount`, `parseQuickAmount`),
  `dates.ts` (Belgrade's today, months), `api-error.ts`
- `app/composables/` — `useApi` (fetch + one retry through `/auth/refresh`),
  `useAuth` (`can(role)` mirrors the backend's `Role.can` — keep them in step),
  `useNavigation` (sidebar sections, phone tabs, ⌘K links), `useQuickActions`
  (the one "+" and `?add=`), `usePhone`, `useThemeSettings` (only light/dark
  is applied now), `useWorkspace`, `useConfirm`, `useCommandPalette`,
  `useNotifications` (empty stub feed)
- `app/components/` — the design system (`docs/style.md`): `AppPage`
  (breadcrumb top bar), `AppSidebar` + `AppSidebarLink` (desk), `TabBar`
  (phone), `AddButton` + `InkButton`, `KpiTile` + `WbNumber`, `DataTable`
  (`utils/dataTable.ts`), `ListSheet`, `SearchWell`, `PageChips`, `FoldRow`,
  `StatusDot`, `StatePill`, `ListSection`, `ListRow`, `IconTile`, `FieldRow`,
  `SegmentedControl`, `AppSheet`, `FormSlideover`, `ActionSheet`,
  `ConfirmDialog`, `EmptyState`, `SkeletonRows`,
  `AvatarUpload`, `UserMenu`. Tokens in `assets/css/tokens.css` (the kit's
  classes in `clean.css` / `table.css`, Tailwind theme in `main.css`), Nuxt
  UI theme in `app.config.ts`; `utils/colors.ts` maps area colours to tiles
  and `toneVar()`
- **The mark** — `AppLogoMark.vue` shows the studio's logo (`public/logo.png`).
- **Her documents** — the raw material for every module is in
  `~/Documents/Projekti/Milica Savovic/Studio 3 tacke/Radna dokumentacija/`.

## Conventions

- All UI text in English.
- Never `git push` unless explicitly asked; verify locally first
  (`npm run lint && npm run typecheck && npm run build`, each on its own line —
  chaining with `&&` in one shell call has hidden a failing exit code before).
- Adding a section: page under `app/pages/`, one line in `useNavigation.ts`
  (`sections`: the quiet "More" group unless she opens it daily; `tabs` only if it earns one of
  the phone's five tabs — otherwise it shows in More).
- The UI follows `docs/style.md` — **the Lypta Clean look with the studio's
  colour**: a warm grey page, white sheets, a breadcrumb instead of big
  titles, KPI tiles above lists, one `DataTable` sheet per list, the accent
  (`--s3t-tint`) as the one data colour, area colours as small tiles and
  dots, forms in sheets (`FormSlideover`), tokens instead of raw colours, the
  one "+" (a new form registers in `useQuickActions` and reads `?add=`).
  Check every screen at 375 px and on a wide screen, light and dark, and
  with a non-terracotta accent.
- Never fire `/auth/refresh` twice in parallel: refresh tokens rotate and the
  second call logs the user out.
- When a piece of work lands, add a line to `docs/changelog.md`.

## Docs

`docs/vision.md` (what this is becoming, and the questions still open),
`domain.md` (the modules' model, the decisions and the questions for Milica),
`architecture.md` (the two-repo shape), `style.md` (the design guide:
the Clean look, tokens and colour jobs, components, page recipes), `deploy.md` (the runbook: Vercel ×2 + Azure), `changelog.md`.

## Deploy

Vercel static site on **app.tritacke.com**; `vercel.json` rewrites `/api/*`
and `/uploads/*` to the backend (`studio3tacke-backend.vercel.app`) so the refresh cookie stays first-party
(Safari kills `SameSite=None`). Database is Azure Postgres (Flexible
Server, Germany West Central).

Everything the browser touches is one origin, **including Google sign-in** —
the backend's `BACKEND_URL` is the app's own domain, not the `vercel.app`
host. Details and the reason in `docs/deploy.md`.
