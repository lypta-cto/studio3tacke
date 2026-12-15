# Changelog

Newest first. One line per piece of work that lands.

## 2026-12-15

- **Running the studio** (`docs/ux-milica.md`). *Today, navigation,
  calmer design:* Home is now **Today** (`pages/index.vue`, pieces in
  `components/home/`, data in `useToday.ts` from existing endpoints only):
  today's sessions first — the time large, the people by name, "Waiting for
  payment" / "4,000 RSD to pay" / "Paid" per person, "Needs 1 more" below
  the minimum, every row opens the session; "Nothing on today" and the next
  session when empty. Then **Needs you** (hidden when empty): bookings
  waiting for payment per session, people who came and didn't pay (last 30
  days), sessions that need people in the next 7 days, next month not filled
  from the weekly schedule (a `generate` dry run), member cards to print,
  sessions with no date. Then the rest of the week, compact, and money as
  one line (total, this month's + / −, "By account" opens the split) instead
  of four tiles. Quick actions: **Add person** is the page's one primary
  (ink pill top right on a desk, thumb-zone pill on a phone; opens the
  walk-in sheet), then Payment in · Expense · New session · More (the rest,
  grouped). The "+" sheet shows the same four on top and the rest as
  grouped rows (`components/quick/List.vue`); "Walk-in" is "Add person",
  "New person" is "New profile", Calendar left the "+". Navigation: the
  sidebar is Today · Calendar · People · Money, then a quieter group
  (Courses, Events, Vouchers, Sales, Invoices — grey glyphs, no area crumb);
  **Sessions left the nav** — Calendar is lit on `/studio`, a session and a
  booking; **Programs moved to Settings** ("Running the studio" row; its
  crumb is Settings › Programs); the phone tabs are Today · Calendar ·
  People · Money · More; ⌘K still finds Programs and Weekly Schedule.
  Design: more air (AppPage 20 / 24px between blocks), `KpiTile` `lead`
  (the one key number, larger: Money's Total) and `hide-empty` with
  `.ax-kpis--fit` (People's tiles, a profile's Member tile, an empty money
  account close up), "No change this month" and other empty counters gone,
  captions a touch darker (light and dark), every small control's hit area
  44px under a finger. Money and People: plainer empty states and footnotes.
- **Schedule → calendar, made obvious.** Editing a slot in Settings → Weekly
  Schedule now updates its upcoming sessions (time on each one's own day,
  program, min, max, prices, team; a session changed by hand keeps its own
  value) and toasts "Saved · 4 upcoming sessions updated"; switching a slot
  off, moving its day or deleting it removes its upcoming sessions nobody
  booked ("2 sessions with bookings kept"; backend `SlotSaved` /
  `SlotDeleted`). The calendar offers the month's missing sessions from the
  weekly schedule in a quiet banner ("February 2027 has 20 sessions from
  your weekly schedule not added yet · Add Them", a `dry_run` from today
  on), says "Set up your weekly schedule" when there is none, and has a
  labelled "Weekly schedule" button; Generate Sessions stays in Settings for
  custom ranges (no longer the ink pill). Below the minimum is red only in
  the next 7 days (`needsPeople`, `shownState` in `useSchedule.ts`) —
  further out a session reads "6 free" / "2 / 6"; the KPI is "Need people ·
  next 7 days" on the calendar and the sessions list, and Home, the agenda,
  the session page and the print follow. Sessions are named by their own
  title or program; the slot's label shows as a small tag only when it says
  more than the weekday ("Subota 1", not "Sreda"). A course slot's price
  reads "9,000 / block" (slot form: "Per block").
- **Running the studio: calendar, Add person, Mark paid**
  (`docs/ux-milica.md`). *Calendar:* one page, `/studio/calendar`, with
  **List** (the week as a table, what `/studio` was; `CalendarWeekList`) and
  **Month** (the grid on a desk, weeks of rows on a phone; Agenda folded
  in). `?view=list|month` (old `agenda` → list), else the last one used,
  else List on a phone and Month on a desk; switching keeps the period.
  `/studio` redirects there keeping `?week=` and `?add=`. Page buttons:
  "Copy Free Places" and a "…" menu (print the month, new course schedule,
  weekly schedule). Tiles: Places taken, Need people (only when there are
  any), Not paid yet. *Add person* (`studio/WalkIn.vue`, same name and
  props, title "Add person"): who (search the book, or a new name and an
  optional phone), which session (asked only when not given; "Just save
  the person"), "Comes for" on a course session — This class · Course block
  · Make-up (a make-up only for someone with a block with classes left) —
  how many, the price, and **Paid now?** — cash jar · card · transfer (the
  active Money accounts, `booking/PaidHow.vue`) or Not yet; the last answer
  is remembered (`usePaidInto`, localStorage). Someone new without a
  payment shows as "Waiting for payment" until they pay. Calendar's
  `?add=booking` opens it with no session. *Session page:* the name, date,
  time and team on top, then the people; one primary **Add person** (ink
  pill top right on a desk, thumb-zone pill on a phone, outline button in
  the empty state "Nobody yet"); details, team and money below; Move ·
  Done · Cancel · Delete in the "…" menu. Tiles: Coming x / max ("Needs 1
  more" / "3 free" / "Full") and Owes (only when someone does). Each
  unpaid row has **Mark paid** (`booking/MarkPaid.vue`): one tap pays what
  is left into the last account used (paying in full confirms a new
  guest's place), the arrow picks another account or "Other amount…"
  (`PayForm`) and the row's other actions; the toast has Undo (deletes the
  Money line and puts the place back to waiting if it was). Row words come
  from `paymentWords()` in `useStudio.ts`: "Paid", "Waiting for payment",
  "Paid 2,000 of 4,000". The booking page gets Mark paid in its header and
  the same words. *Plain words:* "Below min" / "1 / min 2" is "Needs 1
  more" (`needsMoreLabel`, also `stateOf`'s label), "Pending" is "Waiting
  for payment", "Book" is "Add person", empty counters are hidden
  (calendar, session page, schedule and session forms).

- **v2: balance per account, people and companies, membership, schedule,
  calendar, confirmation** (`docs/v2-spec.md` §1–5; backend migration
  `e5a1c7d3f9b2`, additive — every new column nullable or defaulted, every
  booking already there `confirmed`). Balance: a KPI tile per account with
  the month's + / − (`month_change`, all books) and the total; the Money
  ledger filters by account across every book (a transfer − on the account
  it leaves, + on the one it reaches). People: companies (PIB, address,
  contact person, what they come for) and their people (`company_id`); the
  membership card (server-given number shown `0001`, member since, card
  printed); a Members tab. New routes: **`/join`** (the tablet's join form,
  in Serbian, shows the guest nothing but their own number),
  **`/studio/members/print`** (A4 sheets of 85.6 × 54 mm cards, then "Mark
  as printed"), **`/settings/schedule`** (the weekly schedule's slots,
  workshop types, "Generate Sessions" — idempotent per slot and day),
  **`/studio/calendar`** (month grid / agenda, filled / max, below min,
  full, pending; planning tiles; "Copy Free Places" in Serbian; print the
  month). **`pages/settings.vue` → `pages/settings/index.vue`** (the URL
  `/settings` is unchanged; the payment instructions live there).
  Bookings: `pending` until a new guest pays, confirmed by paying in full or
  by hand (session, calendar and Home count the pending); a course class can
  be made up on a workshop, and a workshop guest booked on a free course
  seat. The walk-in and new bookings start from the session's own prices;
  the walk-in says when a new guest's booking will stay pending. Home's
  "This week" shows sessions below their min and pending bookings; "+" →
  Studio has Calendar. Every remaining page moved to the new design; the
  old `StudioSplit`, `StudioSummaryTiles`, `MoneyLedger`, `MoneyBalance` and
  `SheetCard` are gone.
- **Review fixes** — join matching no longer attaches "Ana Jovanović" to
  "Ana Petrović" just because the first name and a phone or e-mail match
  (every word must fit; an initial still does); the phone TabBar lights
  People on `/studio/members/*`; a transfer groups under the filtered
  account in Money; no "null" in the delete text of an undated session or
  the event picker of a money line; the Vouchers "Not used yet" tile no
  longer looks selected by default.

- **The Clean look, with the studio's colour** — the front end moves from
  Apple's HIG to the Lypta Clean kit's look (`docs/style.md` rewritten):
  warm grey page, white sheets with hairline rings, Geist + Geist Mono,
  the kit's motion (rise, stagger, count-up) and icons (Lucide 1.75 in
  content, Phosphor fill glyphs in the area colours for the sidebar, tab
  bar and crumbs). The accent picker still drives the one data colour
  (`--s3t-tint`); alert crimson, money green/red and the area colours each
  have a job. New tokens (`tokens.css`), the kit's classes (`clean.css`,
  `table.css`), Nuxt UI themed (ink-pill primary button, soft inputs).
  Shell: a Clean sidebar (logo, folding sections, user at the foot), a 44px
  top bar with a breadcrumb and the page's count instead of large titles,
  the "+ New" ink pill. New pieces: `KpiTile` + `WbNumber`, `DataTable`
  (port of the kit's sheet, `s3t-table-v1:` storage), `ListSheet`,
  `StatusDot`, `PageChips`, `SearchWell`, `FoldRow`, `InkButton`,
  `SkeletonRows`; ListSection/ListRow/FieldRow/SegmentedControl/AppSheet/
  ActionSheet/QuickGrid/EmptyState/StatePill/ConfirmDialog restyled with the
  same props. Home: date line, greeting, the balance as KPI tiles per
  account + total with the month's + / −, quick actions, This week / This
  month / Recent lines panels. Money: KPI tiles (a tile filters to its
  account) and the ledger as one sheet — kinds as tabs, accounts and
  category as tools, search well, day bands with their + / −, two-line rows
  on a phone. Other pages keep working through remapped legacy names.

## 2026-12-03

- **Quick actions, walk-in, events v2, People** — Home and the "+" share
  grouped quick actions (People · Sell · Studio · Money). Walk-in sheet: find
  or create a person, pick a session or course, seats, pay (cash, bank,
  voucher) in one sheet; also "Add Person" on a session. Events v2: kind
  instead of program, date to be set with a length, orderer, per person or
  one total, participants by name linked to profiles, advance and rest,
  costs and result, status planned / done / cancelled (backend migration
  b4d8e2a6c1f3). People: instant search, today & recent faces, contact-card
  profile with Sign Up · Voucher · Payment · Call · Instagram. Studio lists
  get a side column of totals; detail pages are two columns on a Mac. The
  studio's logo replaces the three-dot mark (sidebar, sign-in, favicon, app
  icons).

- **Full width, one bar** — AppPage uses the panel's full width (16 / 24 /
  32 / 40 px sides, capped at 1536 px on a very large display) and the bar's
  items share that column, so "+" and the avatar sit on the right edge;
  `wide` is gone. Home is two columns from xl (balance, what happened,
  recent · this month, this week), Settings two columns from xl. Sidebar:
  sections show a disclosure chevron and start open (`s3t-nav-folded`
  replaces `s3t-nav-open`, which left Studio folded with no chevron); the
  studio's name wraps instead of being cut off; the sidebar has a fixed id
  so its size cookie no longer changes per build.

- **Studio v1** — the whole v1 domain on screen. The "+" offers Payment in
  (asks what for: workshop booking, course block, event, service, voucher,
  product sale, other income), Expense (group → category → cash or bank),
  Transfer, Session, Voucher. Sessions: agenda with "Date to be set", the
  session with group bookings (adults / children, discount, total above the
  seats allowed), attendance, team chips; a booking page to pay, move,
  cancel seats with a refund and redeem a voucher. Courses: blocks with
  members, used / left, make-ups, add a member, the block's payment (a class
  carries its block's state). Events: type, people, price, advances, costs,
  result. Vouchers: sell, use on a session or block (only when paid), undo,
  refund. Sales: product and service sales per sales point, products and
  shops. People (was Participants): persons and companies, how they found
  us, history, payments, vouchers. Team in Settings. Money: the balance
  first with Count the Jar, In / Out / Net with refunds, count differences
  and "before payouts" on their own, expenses by group with Marketing on its
  own line, payouts, the Studio / Radnja book in the header menu, a line
  shows what it pays for, foreign card charges as "Charged as", count lines
  locked. Home: balance, quick actions, this month, this week. Shared pieces
  (`useLookups`, ClientPicker, PaymentFields, AccountPicker, EntryRows…) in
  `docs/style.md`. Follows the backend's "Changes after review"
  (`no_price`, null `starts_at`, `warning`s, `adjustments`, `payouts`,
  vouchers `refunded`, `/enrollments/{id}/members`).

- **Apple redesign** — the whole frontend follows Apple's Human Interface
  Guidelines (`docs/style.md`, rewritten as the design guide; the ledger
  sheet is retired). Tokens in `main.css` (grouped backgrounds, label greys,
  hairlines, the terracotta tint lifted for dark mode, money green / red,
  system colours, an iOS type scale that turns macOS-dense from `lg`) mapped
  onto Nuxt UI, which is themed iOS-like in `app.config.ts` (pill buttons,
  filled fields, green switches, floating menus). Shell: the CTO app's
  sidebar made macOS (vibrancy, foldable sections, accent pill) on a Mac, a
  tab bar with a More tab on phones, `AppPage` with a large title that
  collapses into the bar and a "‹ Back" with the previous title. The one "+"
  opens *What happened?* (Payment in, Expense, Transfer → Money's quick add
  in a sheet; Session → a new session; Voucher coming). New components:
  ListSection, ListRow, IconTile, FieldRow, SegmentedControl, AppSheet,
  ActionSheet, iOS alert. Every page restyled: Home is now a dashboard
  (balance, month, this week, recent lines), Money, Studio, Invoices,
  Settings (appearance is light / dark only — the font, corners and colour
  are the system's), sign-in (black "Sign in with Google" pill), legal.
  Home Screen ready: `viewport-fit=cover`, safe areas, touch icon, manifest.
  No behaviour or API changes.

- **Studio** — workshops, courses and who comes. Programs (workshop or
  course, price, places, length, colour), sessions on Belgrade's clock with a
  "course schedule" that makes N weekly sessions at once, participants as
  profiles (never accounts) with their visits, last visit and a regular badge
  worked out from their bookings, and bookings with booked / came / no-show /
  cancelled and a paid toggle that writes the income line in Money (Workshop
  or Course, the cash jar) and takes it back when unmarked. `/studio` is the
  week's agenda (fill `5/8`, who still has to pay), `/studio/sessions/:id` the
  roster (type a name to add someone, "Everyone came"), `/studio/programs`,
  `/studio/participants` and a profile page. Over capacity warns, never
  blocks. The sidebar is grouped: Studio, Economy. Model, decisions and
  questions for Milica in `domain.md`.

- **Invoices** — her Fakturify invoices, mirrored read-only (`/invoices`):
  "Sync from Fakturify" upserts every invoice of her account (new / updated /
  unchanged; one that left Fakturify is kept and counted), a ledger sheet of
  number, date, client, amount, status pill and a link mark, filters for year,
  month, status, linked and a search, the PDF streamed through into a new tab,
  and a slideover that links an invoice to the Money income line it covers,
  with the API's suggested lines (same amount, the client's name, paid that
  day). The Money ledger's invoice icon turns emerald on a line with an
  invoice linked. The Fakturify client is GET-only and scoped to her one
  account (an allow-list, checked twice); without `FAKTURIFY_*` settings the
  page explains what to set. Branch `fakturify` (backend migration
  `c618467a5994`, after the Studio migration). Model, decisions and questions in
  `domain.md`; the variables and the key's weakness in `deploy.md`.
- **Money** — the first module, a cash book built from Milica's Notes
  (Jul 2025 → Dec 2026): accounts (Cash jar, Bank account), categories
  seeded in English, entries in / out / transfer with a counterparty and a
  "needs invoice" flag for Fakturify later. `/money`: the month's in / out /
  net per currency and each account opening → closing, a quick-add row that
  reads her shorthand (`+8000`, `-3100`, `40e`) and stays open for the next
  line, the month's ledger with filters, balances, a breakdown by category,
  and a Year tab. `/money/settings` for accounts and categories. Transfers
  move money between accounts and are never income; currencies are never
  converted. Model, decisions and questions for Milica in `domain.md`.
  `AppPage` now keys on the path (as Positive Vibes does), so query-string
  state does not remount the page.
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
