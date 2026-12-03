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
Version 1 (`docs/v1-spec.md`) adds the balance first, a wallet, expense
groups, refunds, counting the jar, a second book for the radnja, and lines
that point at what they pay for.

### The model

| Table | What it is |
|---|---|
| `money_accounts` | A place money sits: **Cash jar** ("tegla"), **Bank account** ("račun"), a **Wallet** (cash Milica holds for the studio), anything else. Kind `cash` / `bank` / `wallet` / `other`, a currency (RSD), an **opening balance on an opening date**, archived, sort order. Accounts are physical: one jar holds both books' money. |
| `money_categories` | What money came in for or went out on. Direction `income` / `expense`; an expense has a **group** (`fixed` / `variable` / `materials` / `marketing` / `payouts` / `other`; income has none); optional icon and colour, archived, sort order. Seeded in English from what her notes actually say; renamed freely. |
| `money_entries` | One line of the book: date, kind (`income` / `expense` / `transfer` / `refund`), amount (> 0, the kind says which way), currency, account, the second account for a transfer, category (not on a transfer), counterparty (free text: "Lara", "Tijana", "Mezulić"), note, **needs invoice**, who typed it, the **book** (`studio` / `radnja`) — and what it hangs off, all optional: the client (`client_id`), what it pays for (`booking_id` / `enrollment_id` / `voucher_id` / `sale_id`, at most one, income or refund only), the session or event an expense was spent on (`session_id`), the team member a payout went to (`team_member_id`), the jar count it is the difference of (`count_id`). |
| `money_counts` | A count of an account in one currency on a day: counted, expected (what the book said the account held at the end of that day), note. A difference writes one adjustment line. |
| `team_members` | Milica, Tijana, Stefan (seeded by the migration and on first read): name, active, colour, order. Profiles, not users. Who ran a session (`studio_session_team`, many-to-many) and who a payout went to. |

Balances are never stored. An account's balance at the start of a month is
its opening balance plus every entry before the month; the month adds its own
lines. The API works it out on every read (`GET /money/summary?month=`,
`GET /money/balance?date=`).

**Seeded on first open** (not in the migration, so tests and a fresh database
start the same way): Cash jar + Bank account, both RSD, opening 0 on
**1 Jul 2025** (the first month in her notes). Income: Workshop, Course,
Voucher, Birthday party, Team building, Services (kiln firing…), Product
sale, Other income. Expense (group): Rent (fixed), Taxes & fees (fixed),
Electricity & utilities (variable), Ads (marketing), Packaging & print
(marketing), Clay & glazes, Tools & equipment, Furniture & shelves, Supplies
(dm, Pepco, Temu…) (materials), Team payouts (Tijana, Stefan), Profit split
(payouts), Transport & fuel, Food & coffee, Other expense (other). A book
already in use got the three new ones and its groups (by name) from the
migration. A "Count difference" category (income and expense) is made the
first time a count needs it.

### Decisions

- **Transfers are not income or expense.** "Podigla 10000" (bank → jar),
  "vraćeno u teglu", "prebačeno" move her own money between accounts: one
  line, `account → to_account`, no category. They change both balances and
  cancel out in every total. Without this, every withdrawal would show up as
  income and the month would look twice as good as it was.
- **Money paid out to Tijana or Stefan is an expense** (Payouts group),
  pointing at the team member (and with the name as counterparty) — not a
  transfer, since they are not accounts of the studio.
- **Currencies are never converted.** An entry carries its own currency;
  every sum is per currency. An account has a *main* currency (its opening
  balance is in it, new lines start in it) but can hold others — the jar with
  "15000 + 50e" shows two lines, RSD and EUR. A transfer moves one currency;
  changing euros into dinars would be an expense in EUR and an income in RSD
  (not modelled further until she needs it). **A bank (or "other") account
  holds only its own currency**: a card charge in EUR on the RSD account is
  the RSD that left it, with the 40 EUR kept as `original_amount` /
  `original_currency` (shown, never summed). The cash jar and wallets may
  hold EUR. An account's currency is fixed once it has lines.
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
- **Counterparty stays free text**; a line can also point at a client
  profile (`client_id`) — the studio flows set both. The API suggests names
  she has typed before (most recent first, one per name however it was
  capitalised), and picking one fills in the category it was last used with.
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
- **Two books, one set of accounts** (v1). Every line carries its book:
  `studio` (the main one) or `radnja` (Milica's sole proprietorship — its
  tax, its own costs). The studio's month shows only the studio's income and
  expenses, so the radnja never changes the studio's profit; a switch shows
  the radnja's. Accounts and balances are **physical**: the jar holds both
  books' money, so an account's month shows `other_books` (what the other
  book's lines moved through it) and its closing balance is what is really
  there. Transfers belong to no book and show in both. Personal finances:
  not v1.
- **A refund is its own kind of line** (`refund`), money out, in the income
  category of what is refunded and pointing at it. It is not an expense: the
  month's income is shown **net of refunds** (Workshop 28 000 − 4 000 refund
  = 24 000), and the refunds total is shown beside it. Never a silent edit
  of the payment.
- **Paid is worked out, never stored.** A booking, a course block, a voucher
  or a sale is paid by the income lines that point at it (less refunds);
  vouchers redeemed on a booking count toward it without money. Delete the
  line in Money and the thing is unpaid again — the book is the truth. The
  first version's `studio_bookings.money_entry_id` moved onto the line
  (`money_entries.booking_id`) in the migration; a booking marked paid with
  no line keeps that as `marked_paid` ("settled outside the book").
- **Expense groups** are a column on the category, not a table: the six
  groups are fixed (Fixed, Variable, Materials, Marketing, Payouts, Other) so
  the month can show them and "how much goes into marketing" on its own.
- **Payouts name the person.** A payout line (any expense, usually in the
  Payouts group) can point at a team member; the month lists payouts per
  person, and `/team?month=` shows sessions run and what was paid out.
  "We took 30 000 each" is three lines in **Profit split**, one per person
  (the import's "Owner draw" was merged into it). The month shows `payouts`
  and `net_before_payouts`, so a month they split the profit does not read
  as a loss.
- **A payment line must fit what it pays for**: in the studio's book, in
  its currency, at most what was paid when it is a refund; a course class is
  paid on its block. Paying more than it costs is allowed and said
  (`warning`). A payment category she renamed or deleted is made again
  rather than falling into another category.
- **Counting the jar writes the difference — and it is not income or
  expense.** She enters what she counted; the app compares it with what the
  book expected at the end of that day and writes the difference as a line
  in "Count difference" pointing at the count. That line moves the balance
  (so the jar reads what she counted) but is **left out of income, expense,
  net and the categories**: a missing 500 is not a cost, a found 500 is not
  a sale. The month and the year show it on its own as `adjustments`
  (signed). **Counts follow the book**: expected = opening + every line up
  to that day + earlier differences, worked out again whenever an earlier
  line or count changes, so counts entered in any order (or a forgotten
  line added later) read right. The line is locked — kind, date, book,
  amount, account, currency are the count's; only its category, note and
  counterparty change when she finds out what it was; it is removed by
  deleting the count.
- **The balance first.** `GET /money/balance` answers "how much is in cash,
  how much in the bank, in total" on any day, every book together, with the
  last count of each account.
- **The quick way stays one line.** A Money line needs none of the links;
  the studio flows write lines with the links set (the payer as client and
  counterparty, the note "Studio · Wheel throwing · Thu 10 Dec 18:00").

### API

`/api/v1/money/…` — `accounts`, `categories` (CRUD; `group` on expenses),
`entries` (CRUD; `GET ?month=YYYY-MM&book=studio|radnja|all&account_id=&category_id=&kind=&client_id=&session_id=&team_member_id=&q=`),
`summary?month=&book=` (per account and currency: opening, in (net of
refunds), refunds, out, transfers in/out, other books, closing; totals per
currency with refunds, other books and count adjustments; income and expense
by category with share; expenses by group; marketing; payouts per person; to
invoice), `summary/year?year=&book=`, `balance?date=` (per account and
currency, cash / bank / other / total, last count), `counts` (`GET`, `POST`,
`DELETE`), `counterparties?q=`. Rules and sums:
`studio3tacke-backend/app/services/money.py`; every shape in
`studio3tacke-backend/docs/api-v1.md`.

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
5. *(v1: a Wallet account kind; payouts to Milica are lines in Payouts /
   Profit split.)* **Your own money vs. the studio's** — "ja 14000", "27 u novcaniku",
   "uplaceno na jetel". Should your wallet be its own account, and are
   payments from the studio to you (your pay) an expense category?
6. *(v1: "count the jar" is built.)* **Opening balances** — what was in the jar and on the account on
   1 Jul 2025 (or whichever day you want the book to start)? "5.4. izbrojano
   74000" and "95 tegla" look like counts — would a "count the jar" check
   (expected vs counted) help?
7. *(v1: an advance is a payment of the event, income the month it was
   paid.)* **Deposits** — "rođendan avans uplacen 12000 novembar", "4u avans 26250 -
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

## Studio — programs, sessions, clients, bookings, blocks, events, sales

**Source:** the brief for the first version (2026-12-03), then
`docs/v1-spec.md` (Luka's conversation with Milica, 2026-12-03) — the single
source of truth for v1. Milica runs one-off **workshops** (~3500–4000 RSD a
person, adult and child prices), **courses** paid per **block of 4 classes**,
**events** (team buildings, birthday parties) with advances, **services**
(kiln firing for others), **gift vouchers**, and sells **pieces** in the
studio and at shops. Tijana and Stefan run sessions with her. One person
often books and pays for a group. People reschedule a lot.

### The model

| Table | What it is |
|---|---|
| `studio_programs` | What she offers: name, kind `workshop` / `course` / `event` / `service`, an **event type** for an event (`birthday` / `team_building` / `other`), an **adult price and a child price** (null: the adult's) + currency, a course's **classes per block** (4), places, length in minutes, description, colour, archived, sort order. The defaults a session and a booking start from. |
| `studio_sessions` | One occurrence of a program: start and end (stored in UTC, shown on Belgrade's clock), **`rescheduled_from`** (where it was first planned, when moved with people on it), an optional name of its own ("Lena's 7th birthday"), places (null: the program's), led by (free text, kept), **team** (`studio_session_team` → `team_members`, one or more), note, status `planned` / `done` / `cancelled`. Not called `sessions` in code — the model is `ClassSession`. |
| `studio_clients` | Someone who comes or pays — a **person or a company**, a profile she keeps, never an account: kind, name, phone, e-mail, Instagram handle, PIB (`tax_id`), birthday, notes, tags, **channel** (`instagram` / `website` / `recommendation` / `walk_in` / `other`) and free-text source, archived. (Was `studio_participants`; renamed in place, rows kept.) |
| `studio_bookings` | **A group order** on a session: the **payer** (`client_id`, unique per session), whether the payer is one of the seats, **adults / children** seats (and those cancelled), adult and child price per seat, a **discount** (amount or %), the **total**, currency, `marked_paid` (settled outside the book), status `booked` / `attended` / `no_show` / `cancelled`, note — and for a course class the **block** it belongs to (`enrollment_id`) and whether it is a **make-up**. |
| `studio_booking_attendees` | The others on a booking, by name (optional, encouraged): client, child or not, their own status (null: the booking's — one of the group can be a no-show). |
| `studio_booking_moves` | Each time a booking moved: from which session and start to which, when, note ("moved from 12 Oct to 9 Nov"). |
| `studio_enrollments` | A **course block**: the program, the payer, classes per block, price per member, discount, total, currency, starts on, status `active` / `finished` / `cancelled`, note. |
| `studio_enrollment_members` | Who the block is for (the payer, or "Ljiljana's two daughters"). |
| `studio_vouchers` | A **gift voucher**: code (`V-2026-014`), buyer, who it is for (a client or just a name), for what (a kind of program or one program), value + currency, channel, sold on, valid until, status `sold` / `redeemed` / `expired`, where it was redeemed (a booking or a block) and when. |
| `studio_sales_points` | Where pieces are sold: the **Studio** (made on first read) and shops (`kind` `studio` / `shop`). |
| `studio_products` | A small catalogue: name, price, currency (free text works too). |
| `studio_sales` | A **product sale** (product or description, quantity, unit price, total, sales point) or a **service** (a program of kind `service`); date, client, note. |

Worked out on every read, never stored: a client's **stats** (visits —
came as the payer or named on a booking —, bookings, no-shows, cancelled,
moved, upcoming, first / last visit, next session, programs, paid per
currency, vouchers bought / received, course blocks, **regular** = 3 visits
or more); a booking's subtotal, **payment state** (total, paid, refunded,
vouchers, due, `unpaid` / `partly_paid` / `paid` / `no_price`; a course
class carries its block's); a block's classes **used / left / to schedule** per member; an event's **result**.

### Decisions

- **A booking is a group order.** One payer, seats for adults and children,
  the others by name when she has them (named people must fit the seats).
  Total = adults × adult price + children × child price − discount; a
  discount is an amount or a percent. Given a **total** with a seat price,
  the discount is what it takes to get there; with **no seat price at all** (an event at one price) the total is the
  agreed lump sum. A total **above** what the seats cost raises the seat
  price (total ÷ seats, rounded up; the paras over are the discount) — she
  agreed a higher price, the app does not refuse it. The payer is one of the
  adult seats unless she says not (a parent booking a kids' party; an event
  for children with the payer not attending has no adult seat by default).
- **Payment status**: unpaid, partly paid, paid, or **no price** (nothing
  agreed — an advance with no total is not "paid"). Marked paid reads due 0.
- **The common flows are one request**: book a group with its payment and
  vouchers; sell a voucher with its payment; record an event (session,
  booking, team, advance); record a sale with its payment; cancel part of a
  booking with its refund. Each payment defaults to *what is still due, into
  the cash jar, today, in the category that fits* (Workshop, Course, Birthday
  party / Team building / Other income by event type, Services, Voucher,
  Product sale), the payer as client, **needs invoice when the payer is a
  company**. Paying later is `POST /studio/payments`.
- **Moving a booking keeps its money where it was paid.** The booking moves
  to the other session (same kind of program; a course class stays in its
  course) and a move row keeps the history; the payment line keeps its date,
  so October's books keep October's money. A booking that happened (attended
  / no-show) or was cancelled does not move. Moving a whole session that has
  people on it keeps `rescheduled_from` (moving it back clears it).
- **Cancelling part of a group:** the seats (or the named people) are
  cancelled, the total follows (not for a lump sum), and the refund — if any
  — is a `refund` line pointing at the booking, at most what was paid. With
  nothing named, the whole booking is cancelled. The first version's "unmark
  paid" is refused once there is a refund (a refund is history, not a wrong
  tap).
- **A course block** is bought by a payer for one or more members: N classes
  (the program's, 4 by default) at a price per member, less a discount ("25
  000 instead of 27 000" is a total). Each class is a booking of one member
  pointing at the block and showing the **block's** payment state (an
  unpaid block makes its classes unpaid). Someone can join a block later
  (`/members`: booked on its classes ahead, the total grows by the price per
  member). Cancelling a block cancels its classes still booked and frees its
  vouchers. **Used** = attended +
  no-shows; a class **cancelled** in time is not used and can be **made up**
  on any other session of the same course while the member has classes left
  to schedule. Pay the block, never its classes.
- **An event** is a session of an event program plus the booking of whoever
  ordered it (a company or a person). **Advances are its payments** — the
  first one in the same request, the rest whenever (or never: the advance is
  the price). Expenses spent on it point at its session, so the event shows
  what it earned: paid − costs, per currency.
- **A voucher is income when sold**, in Voucher, on the day it was sold.
  Redeemed on a booking (or a block), it covers its value there with **no new
  money**: the booking is paid by voucher. Used once; another currency or an
  expired one is refused; a voucher for another kind of program is allowed
  and said. The recipient's profile is filled from the booking when the
  voucher only had a name. Expiry is set by hand (`status: expired`), not by
  a date passing. **Only a paid voucher can be used** (a partly paid one
  neither). Refunding all of it makes it `refunded` (never usable; a used one
  is taken off first); paying it again brings it back. Cancelling the booking
  or block it was used on frees it (back to sold).
- **A session's date can be "to be set"** (a birthday booked before the day
  is agreed): no start, listed under "to schedule" on the agenda, setting the
  date later is not a reschedule. A course's sessions always have a date;
  bookings do not move to or from an undated session.
- **Cancelling a session cancels its bookings** still booked (classes can be
  made up, vouchers are freed). Money never goes back by itself: the app
  says which bookings hold money, and she refunds each.
- **Sales store what they sold for.** A product sold at a shop carries the
  sales point and the price it sold for (prices differ per point; the
  catalogue price is a default). Commissions: not v1. A kiln firing is a
  sale of a `service` program.
- **Who ran it** is the team on the session (one or more of Milica, Tijana,
  Stefan); the free-text "led by" stays for anyone else and for the first
  version's sessions (the migration matched names it found there to the
  team).
- **Clients are people and companies.** The first version's participants
  became clients (a "company" tag became the kind; the source's words became
  a channel where they were clear). The API never matches names by itself —
  two Anas are two people. The participants API was renamed to clients
  outright (no aliases); the first version's booking fields `participant_*`
  → `client_*`, `price` → `adult_price` + `total`, the stored `paid` → the
  derived `paid` + `payment`.
- **Over capacity warns, never blocks** — counted in seats.
- **"Everyone came"** marks every booking still `booked` (and every named
  attendee still `booked`) as attended and the session `done`.
- **The first version's "mark paid" still works** (`/bookings/{id}/pay`, a
  thin alias of `/studio/payments`): the income line for what is due, dated
  **today** (when the money came, not the session's day), or `record: false`
  to settle it with no line; unmarking deletes the lines it wrote.
- **A regular** has 3 or more distinct visits; all the classes of a course
  block are one visit.
- **Archive, don't delete** — as in Money. Programs, clients, products and
  sales points with anything hanging off them are archived; deleting a
  booking, a block, a voucher or a sale is for mistakes and refused while
  money hangs off it.
- **Times are Belgrade's.** The API sends every time with Belgrade's offset
  and reads a time without one as Belgrade's.
- **Calendar later.** Google Calendar sync will add a nullable external
  event id to `studio_sessions` in its own migration.

### API

`/api/v1/studio/…` — `programs`, `sessions` (+ `series`, `attended`),
`overview`, `sessions/{id}/bookings`, `bookings/{id}` (+ `attendees`, `move`,
`cancel`, `refund`, `pay`), `attendees/{id}`, `clients`, `enrollments` (+
`classes`), `events`, `vouchers` (+ `redeem`), `sales-points`, `products`,
`sales`, `payments`, `refunds`, `leaders`, `tags`; `/api/v1/team`. Every
endpoint, shape and flow: `studio3tacke-backend/docs/api-v1.md`. Rules:
`app/services/studio.py`, `payments.py`, `clients.py`, `enrollments.py`,
`events.py`, `vouchers.py`, `sales.py`.

### Questions for Milica

1. **No-shows on a course** — does a class someone missed without telling
   you count as used (now: yes), or can it be made up too?
2. **Cancellation rules** — is there a deadline for cancelling a workshop or
   a class "in time", and is a refund ever partial (a cancellation fee)?
3. **Vouchers** — how long is a voucher valid (6 months? a year?), and is a
   workshop voucher ever used for a course (the difference paid on top)?
4. **Events at one price** — is a team building or a birthday usually agreed
   per person or as one sum? (Both work; per person lets a smaller group pay
   less.)
5. **Who leads and what they are paid** — is a payout per session run (a
   fixed amount? a share of the workshop?), so the app could suggest it?
6. **Waiting list** — when a workshop is full, do you keep a list of who to
   call if someone cancels? (Not built.)
7. **What counts as a regular** — three visits now. Is that right, or "came
   in the last two months"?
8. **Privacy** — clients' phones and birthdays are personal data. Is
   "archive" enough when someone asks to be forgotten, or should there be a
   real delete that also removes their history?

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
