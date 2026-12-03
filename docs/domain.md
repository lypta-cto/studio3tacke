# Domain

What the app models, and why. One section per module; the open questions for
Milica at the end of each.

## Money — the cash book

**Source:** Milica's own notes, Jul 2025 → Dec 2026
(`~/Documents/Projekti/Milica Savovic/Studio 3 tacke/Radna dokumentacija/2026-12-03 Milicine beleske - novac jul 2025-dec 2026.md`).
She keeps money as running lines in her phone's Notes: `+8000 radionica`,
`-3100 reklame`, `9000 lara`, `podigla 10000`, `vraćeno u teglu`,
`poslato tijani`, `plaćena kirija`, `-40e reklame`, with a running `=12200`
every few lines. The module has to make *that* — dozens of lines a month,
often on the phone — faster than Notes, and do the running totals for her.

### The model

| Table | What it is |
|---|---|
| `money_accounts` | A place money sits: **Cash jar** ("tegla"), **Bank account** ("račun"), anything else (her wallet). Kind `cash` / `bank` / `other`, a currency (RSD), an **opening balance on an opening date**, archived, sort order. |
| `money_categories` | What money came in for or went out on. Direction `income` / `expense`, optional icon and colour, archived, sort order. Seeded in English from what her notes actually say; renamed freely. |
| `money_entries` | One line of the book: date, kind (`income` / `expense` / `transfer`), amount (> 0, the kind says which way), currency, account, the second account for a transfer, category (income/expense only), counterparty (free text: "Lara", "Tijana", "Mezulić"), note, **needs invoice**, who typed it. |

Balances are never stored. An account's balance at the start of a month is
its opening balance plus every entry before the month; the month adds its own
lines. The API works it out on every read (`GET /money/summary?month=`).

**Seeded on first open** (not in the migration, so tests and a fresh database
start the same way): Cash jar + Bank account, both RSD, opening 0 on
**1 Jul 2025** (the first month in her notes). Income: Workshop, Course,
Voucher, Birthday party, Team building, Product sale, Other income. Expense:
Rent, Electricity & utilities, Ads, Clay & glazes, Tools & equipment,
Furniture & shelves, Packaging & print, Supplies (dm, Pepco, Temu…), Team
payouts (Tijana, Stefan), Transport & fuel, Food & coffee, Other expense.

### Decisions

- **Transfers are not income or expense.** "Podigla 10000" (bank → jar),
  "vraćeno u teglu", "prebačeno" move her own money between accounts: one
  line, `account → to_account`, no category. They change both balances and
  cancel out in every total. Without this, every withdrawal would show up as
  income and the month would look twice as good as it was.
- **Money paid out to Tijana or Stefan is an expense** ("Team payouts"),
  with the person as counterparty — not a transfer, since they are not
  accounts of the studio. (See the questions: wage or reimbursement?)
- **Currencies are never converted.** An entry carries its own currency;
  every sum is per currency. An account has a *main* currency (its opening
  balance is in it, new lines start in it) but can hold others — the jar with
  "15000 + 50e" shows two lines, RSD and EUR. A transfer moves one currency;
  changing euros into dinars would be an expense in EUR and an income in RSD
  (not modelled further until she needs it).
- **The book of an account starts on its opening date.** Entries before it
  are refused (they would be counted on top of an opening balance that
  already includes them), and the opening date cannot be moved past existing
  entries. To back-enter older months she moves the date back in Money
  settings.
- **Archive, don't delete.** An archived account or category takes no new
  lines but keeps its history; deleting is admin-only and refused (409, with
  the count) while any line uses it. A category's direction cannot change
  while lines use it.
- **"Needs invoice"** marks income from a company ("firma vaučer",
  "tim bilding", "17k s firme") — the lines Fakturify will need an invoice
  for. Only a flag for now; cleared on anything that is not income. The
  month's total to invoice shows at the top of the page.
- **Counterparty is free text**, not a link to a customers table — there is
  no customers module yet. The API suggests names she has typed before (most
  recent first, one per name however it was capitalised), and picking one
  fills in the category it was last used with.
- **Quick add reads her shorthand:** `+8000` sets Money in, `-3100` Money
  out, `40e` / `40€` sets EUR, `8k` is 8000, `12.000` is twelve thousand.
  Enter saves and keeps the form on the amount for the next line; the kind,
  account, date and last category per direction stay (remembered per
  browser).
- **"Today" is Belgrade's** (`app/core/clock.py`, `utils/dates.ts`), so a
  line typed after midnight UTC is still dated on her day.
- **Workspace-wide rows, no owner column.** One studio; Milica (and Luka) are
  the only accounts. Reading needs a session, writing `member`, deleting an
  account or a category `admin`.

### API

`/api/v1/money/…` — `accounts`, `categories` (CRUD), `entries` (CRUD;
`GET ?month=YYYY-MM&account_id=&category_id=&kind=&q=`), `summary?month=`
(per account and currency: opening, in, out, transfers in/out, closing; totals
per currency; income and expense by category with share; to invoice),
`summary/year?year=` (12 months of in / out / net per currency),
`counterparties?q=`. Rules and sums: `studio3tacke-backend/app/services/money.py`.

### Questions for Milica

1. **"marijana 2500"** comes back almost every few days in May–Oct, and
   "-10498 marijana", "14960 marijana", "-11 marijana" later. Who is Marijana
   — a regular course member paying in instalments, a teacher being paid,
   or a supplier? Should she be a recurring line?
2. **Tijana and Stefan** — "poslato tijani", "tijana 7000", "-4000 tijani za
   gorivo", "3000 stefan nucci", "1000 tijana u teglu". Which of these are
   *wages / their share of a workshop*, which are *reimbursements* for things
   they bought for the studio, and which is money *they* handed in? Do you
   want to see, per person, what they were paid in a month?
3. **Rent** — "kirija 33000 + ljiljana 15000", "22 majstor - kirija 35k",
   "kirija+struja 60800". Is rent split with someone (Ljiljana? Marija?), or
   paid partly by you personally? Should the studio's share and your share be
   separate lines?
4. **"dužna ateljeu: 3000 … dužna: 1200"** and "12000 duzna ateljeu",
   "3000 st da vrati", "4200 ja da vratim" — money you (or Stefan) owe the
   studio, or the studio owes you. Do you want to track these debts
   (who owes, how much, paid back), or is noting them enough?
5. **Your own money vs. the studio's** — "ja 14000", "27 u novcaniku",
   "uplaceno na jetel". Should your wallet be its own account, and are
   payments from the studio to you (your pay) an expense category?
6. **Opening balances** — what was in the jar and on the account on
   1 Jul 2025 (or whichever day you want the book to start)? "5.4. izbrojano
   74000" and "95 tegla" look like counts — would a "count the jar" check
   (expected vs counted) help?
7. **Deposits** — "rođendan avans uplacen 12000 novembar", "4u avans 26250 -
   potrošen". Is an advance its own thing (income now, the event later), or
   is it fine as income in the month it was paid?
8. **Euros** — "50e", "40e reklame", "u tegli 15000+50e". Are euros only for
   ads (paid by card?), and does the jar really hold euros? Would you ever
   want a rough RSD total that converts them?
9. **Company customers** — "firma vaučer", "17k s firme na yettel", "24 tim
   bilding". Does every company payment need an invoice from Fakturify, and
   does it go to the bank account always?
10. **Categories** — do the seeded ones match how you think? (E.g. is "kurs
    vaučer" a Course or a Voucher; "peć" — a kiln firing for someone, its own
    income category?)

## Studio — programs, sessions, participants

**Source:** the brief for the first version (2026-12-03): Milica runs one-off
**workshops** ("radionice", ~3500–4000 RSD a person; also kids' birthdays
and team buildings) and multi-week **courses** ("kurs", ~8000–9000 RSD a
month); Tijana and Stefan lead some sessions. She wants to see who comes, how
often, when they last came, and who is a regular. A first version to refine
with her — no data seeded; she adds her own programs.

## Invoices — from Fakturify

**Source:** Fakturify, where Milica already issues her invoices (Lypta's own
invoicing SaaS). Company customers — team buildings, company vouchers,
"17k s firme" — need one; the Money module marks those income lines
`needs_invoice`. This module brings the invoices she issued next to the cash
book, so she (and her bookkeeper) can see which company payment is covered by
which invoice.

### The model

| Table | What it is |
|---|---|
| `studio_programs` | What she offers: name, kind `workshop` / `course`, price per person (a course's is per month) + currency, places, length in minutes, description, colour, archived, sort order. The defaults a session and a booking start from. |
| `studio_sessions` | One occurrence of a program: start and end (stored in UTC, shown on Belgrade's clock), an optional name of its own ("Lena's 7th birthday"), places (null: the program's), led by (free text, suggested: Milica, Tijana, Stefan, then whoever was typed before), note, status `planned` / `done` / `cancelled`. Not called `sessions` — that word already means a database session and a sign-in session in the code (the model is `ClassSession`). |
| `studio_participants` | Someone who comes — **a profile she keeps, never an account**: name, phone, e-mail, Instagram handle, birthday, notes, tags (a list of lower-case words: "kids", "company"), how they found the studio, archived. |
| `studio_bookings` | A participant on a session, once (unique together): status `booked` / `attended` / `no_show` / `cancelled`, price (starts from the program's), currency, paid, **`money_entry_id`** → the Money line the payment became (`SET NULL`), note. |

A participant's stats are worked out on every read, never stored:
**visits** (attended), bookings (not cancelled), no-shows, first and last
visit, the next session they are booked on, the programs they came to, what
they paid (per currency), and **regular** = 3 visits or more.

### Decisions

- **A course is a program with many sessions.** "New course schedule" makes
  them at once: the first session's day and time, how many, on which
  weekdays, every week or every other week. Each keeps the first one's time
  on Belgrade's clock, so 18:00 stays 18:00 across summer time.
- **Over capacity warns, never blocks.** Places taken = every booking that is
  not cancelled; past the limit the booking is made and the API says
  "Over capacity: 9 people for 8 places". She decides who squeezes in.
- **Adding someone to a session** picks a participant already in the book or
  makes a new profile from the name typed. The API never matches names by
  itself (two Anas are two people); the page offers the existing ones as you
  type, regulars and closest matches first.
- **"Everyone came"** marks every booking still `booked` as attended and the
  session `done`; no-shows and cancellations stay.
- **Paid → Money.** Marking a booking paid writes an **income line in Money**
  and links it: the booking's price, category **Workshop** or **Course** by the
  program's kind (found by name; the first income category if renamed or
  archived), account **Cash jar** (or the first account in use), dated on the
  session's day, the participant as counterparty, note "Studio · Wheel
  throwing · Thu 10 Dec 18:00". The line follows Money's own rules (an
  account's opening date, archived accounts). The API also takes another
  amount, account or date, or `record: false` to mark it paid with no new line
  (paid with a voucher already in the book) — the page uses the defaults for
  now.
- **Unmarking paid deletes the line it wrote.** The toggle is how a wrong tap
  is undone, and a line left behind would be counted again the next time it
  is marked paid. The page asks first and says the line goes. While the line
  exists the booking's price is fixed and the booking cannot be taken off the
  session. Deleting the line in Money instead leaves the booking paid, with
  no line.
- **Archive, don't delete** — as in Money. A program with sessions and a
  participant with bookings are archived; deleting is admin-only and refused
  (409) while anything hangs off them. A session can be deleted by a member
  while nobody is booked on it; otherwise it is cancelled (it stays on the
  agenda, crossed out). Taking someone off a roster is for mistakes; someone
  who cancelled is a status and stays in their history.
- **Times are Belgrade's.** The API sends every time with Belgrade's offset
  and reads a time without one as Belgrade's; the page shows the wall-clock
  time straight off the string.
- **Calendar later.** Google Calendar sync (a session ↔ an event in her
  calendar) will add a nullable external event id to `studio_sessions` in its
  own migration; nothing in the model stands in its way.

### API

`/api/v1/studio/…` — `programs` (CRUD, with session counts), `sessions`
(`GET ?from=&to=&program_id=&status=`, `POST`, `POST sessions/series`,
`GET/PATCH/DELETE sessions/{id}` — the GET carries the roster,
`POST sessions/{id}/attended`), `sessions/{id}/bookings` (`POST`: a
`participant_id` or a new `name`), `bookings/{id}` (`PATCH` status / price /
note, `DELETE`), `bookings/{id}/pay` (`POST` marks paid and writes the Money
line, `DELETE` unmarks it), `participants` (`GET ?q=&sort=last_visit|visits|name&include_archived=`
with stats, CRUD; `GET participants/{id}` adds the visit history),
`overview?from=&to=` (the agenda's week: sessions with fill, places taken of
places, came but unpaid), `leaders`, `tags`. Rules and stats:
`studio3tacke-backend/app/services/studio.py`.

### Questions for Milica

1. **Vouchers** — when someone comes with a gift voucher, the money came in
   when the voucher was sold. Should a booking say "paid by voucher" (and
   which voucher), so it is paid without a second line in Money? Do you want
   to track vouchers (sold, used, left)?
2. **Course fees** — a course is paid by the month (~9000 RSD), not per
   session. Is it one payment for the month (on the first session?), or per
   session? Do people pay for the whole course up front, and what happens
   with a missed lesson?
3. **Kids and adults** — kids' workshops and birthdays: is the participant
   the child, the parent, or both (who do you call, who pays)? Should a
   birthday party be one booking for the whole group at one price?
4. **Team buildings** — a company books a whole session. One booking for the
   company (with the invoice from Fakturify), or every person by name?
5. **Who leads** — do you want to see per person (Tijana, Stefan) how many
   sessions they led in a month, to work out what you owe them?
6. **Reminders** — would SMS / WhatsApp / e-mail reminders the day before
   help, or confirmations after booking? (Not built; it would need their
   consent and a sending service.)
7. **Waiting list** — when a workshop is full, do you keep a list of who to
   call if someone cancels?
8. **What counts as a regular** — three visits now. Is that right, or is it
   "came in the last two months"?
9. **Privacy** — participants' phones and birthdays are personal data. Is
   "archive" enough when someone asks to be forgotten, or should there be a
   real delete that also removes their history?

| `fakturify_invoices` | A local mirror of one Fakturify invoice: Fakturify's id (unique), number, type (`regular` / `proforma` / `credit_note` / `correction`), status (`draft` / `sent` / `paid` / `cancelled`… as Fakturify reports it), issue date, due date, paid date, client name, client PIB/MB, total, currency, PDF available, the raw JSON Fakturify sent, when a sync last saw it — and **`money_entry_id`**, the Money income line it covers (SET NULL when the line is deleted). |

Fakturify's invoice, as its metrics API sends it (and as the CTO app reads it):
`id`, `number`, `type`, `status`, `date`, `currency`, `amount`, `client`,
`paid_on`. Due date, client PIB/MB and a PDF flag are read when present under
`due_date` / `client_pib` / `client_mb` / `pdf_available`; everything is kept
in `raw` either way, so a field modelled later can be filled from it.

### Decisions

- **Fakturify is the source of truth; the app only reads.** Nothing here
  creates, changes, sends or cancels an invoice. The mirror exists so invoices
  can be filtered, searched and linked without a round trip, and so links
  survive Fakturify being down or not configured.
- **Read-only and one account, enforced in code.** The only key Fakturify's
  per-account routes accept is its metrics admin key, so the client allows
  exactly three GETs — find her account by PIB, list her invoices, fetch one
  PDF — and refuses everything else (another account, any other path, any
  other method, any extra parameter) before the request is sent, and again
  on the HTTP client itself. With `FAKTURIFY_ACCOUNT_ID` set, even the
  account listing is refused. The real fix — a per-account read-only key — is
  Fakturify's to make (`deploy.md`).
- **Her account** is found the way the CTO app finds Lypta's: the accounts
  whose company PIB is `FAKTURIFY_ACCOUNT_PIB`, and of those the one with the
  most invoices (test sign-ups can share a PIB). Or it is configured outright
  with `FAKTURIFY_ACCOUNT_ID`.
- **Sync is a button, not a schedule.** "Sync from Fakturify" reads every
  invoice since 2020 and upserts it by Fakturify's id: new, updated (anything
  Fakturify reports changed — status, paid date, amount…), unchanged. It can
  run any number of times. An invoice that left Fakturify's list is **kept**
  and only counted — a Money line may be linked to it. Fakturify's listing is
  not paged (the CTO app reads it in one call), so neither is the sync.
- **The PDF is never stored.** It is streamed from Fakturify when opened —
  nothing to keep in step, nothing on Vercel's `/tmp`.
- **One invoice → one Money line**, a nullable column on the invoice. A line
  may in principle carry more than one invoice; suggestions leave out lines
  already linked to another invoice. Only **income** lines can be linked.
- **Suggestions, not automatic linking.** For an invoice the API lists her
  income lines in the same currency from two weeks before the invoice to four
  months after it, that have the **same amount** or the **client's name** in
  the counterparty or note (distinctive words only: "Yettel d.o.o. Beograd"
  → YETTEL), ranked by those plus "marked paid that day" (±3 days of
  Fakturify's paid date) and "needs an invoice". She taps Link. The CTO
  app's matcher (invoice numbers in bank purposes, foreign charges, invoices
  paid in parts) is more than a studio's cash book needs yet.
- **Not connected is a normal state.** No `FAKTURIFY_*` settings → the page
  explains what the server needs; the sync and the PDF answer 501; the mirror
  and the links still read.
- **In Money,** an income line with an invoice linked shows the invoice icon
  in emerald (amber still means "needs an invoice, none linked").

### API

`/api/v1/invoices` — `GET` (`?year=&month=&status=&q=&linked=`), `POST /sync`
(member), `GET /{id}` (with `raw`), `PATCH /{id}` `{money_entry_id}` (member;
`null` unlinks), `GET /{id}/matches`, `GET /{id}/pdf`, `GET /links?month=`
(for the Money ledger). `GET /api/v1/integrations/fakturify/status` —
configured, what is missing, account found, last sync. Code:
`studio3tacke-backend/app/services/fakturify.py` (the guarded client),
`app/services/invoices.py` (sync, matches).

### Questions for Milica (and Luka)

1. **Whose PIB is the Fakturify account under** — yours as a *preduzetnik*
   (sole trader), or a company's? Is there exactly one Fakturify account for
   the studio, or also a test one?
2. **Does every company payment get an invoice?** Team buildings and company
   vouchers, yes — what about a company paying for one person's course, or a
   kiln firing for another studio? Is "needs invoice" on the Money line the
   right rule, or should every income line from a company (by name) ask for
   one?
3. **Cash and fiscal receipts.** Workshop money paid in cash into the jar —
   do you issue fiscal receipts (a fiscal register / e-fiskalizacija) for it?
   Those are not in Fakturify; should the app know about them at all?
4. **Proformas and advances.** Do you send a proforma first and the invoice
   after payment ("avans" for a team building)? Then the proforma and the
   final invoice both point at the same money — which one should the Money
   line link to?
5. **Paid status.** Do you mark invoices paid in Fakturify when the money
   lands? If you do, "paid that day" makes suggestions sharper; if not, the
   link from Money could be what says it was paid.
6. **(Luka)** A per-account, read-only Fakturify key — so this app no longer
   holds the metrics admin key. Worth building on Fakturify's side?
