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
