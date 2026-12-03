# Version 1 — what the studio actually does (spec)

Source: Luka's conversation with Milica on 2026-12-03, going through her money
notes line by line. Transcript (Serbian, speech-to-text, rough):
`~/Documents/Projekti/Milica Savovic/Studio 3 tacke/Radna dokumentacija/2026-12-03 Razgovor Luka i Milica - transkript.txt`.
Her raw notes: `…/Radna dokumentacija/2026-12-03 Milicine beleske - novac jul 2025-dec 2026.md`.
Luka's words: *"the notes are only guidelines — we start keeping proper records
now"*. This file is the **single source of truth** for v1; when the code and
this disagree, this wins. Where it says "decide", pick the simplest thing that
works and write the decision in `domain.md`.

## The business in one paragraph

Studio 3 tačke is a ceramics studio in Belgrade run by **Milica** (owner; the
studio trades through her sole proprietorship, "radnja"), **Tijana** and
**Stefan**. Money comes from workshops, courses, events (team buildings,
birthday parties), extra services (kiln firing), gift vouchers and selling
pieces. Every payment is either **cash** (it goes into the studio's cash jar,
"tegla", or someone's wallet) or **to the bank account**. Only Milica (and
Luka as admin) sign in; everyone else is a profile.

## Income — what can be sold

Every income line answers: *what was sold, to whom, how much, cash or bank,
when.* The quick way to record it must stay one line (Money's quick add); the
detailed way hangs the payment off the thing it pays for.

1. **Workshop** (radionica) — one session.
   - Price per person, with an **adult price and a child price**; optional
     **discount** (per booking, amount or %).
   - **Scheduled date** and, when people move it, the **actual date** (keep
     the original: "moved from 12 Oct to 9 Nov"). Start time + duration.
   - Capacity; number of people.
   - **One person often books and pays for a group** ("Jovana Bokić came with
     3 friends, paid 20 000 = 5 × 4 000"). A booking = payer + number of seats
     (adults / children) + optional names of the others. Names are optional
     but encouraged — profiles are how she will later contact people, run a
     loyalty card, see who comes back.
   - **Cancellation of part of a group → refund** ("7 booked, one couldn't
     come, we refunded her 4 000, 6 came"). A refund is an expense-side money
     line linked to the booking (or a negative adjustment — decide), never a
     silent edit.
   - **Moving to another date keeps the payment** ("Marija and a friend paid
     8 000 in October, moved to November"). The money stays in October's
     books; the booking moves.
   - **Who ran it**: Milica / Tijana / Stefan (one or more). Matters for their
     pay later.
2. **Course** (kurs) — paid per **block of 4 weeks = 4 classes**, not per
   calendar month. A course has a start and a plan of sessions. **People
   reschedule a lot** → a block tracks classes used / left, and a missed class
   can be made up in another session of the same course. Family/group price
   is common ("Ljiljana and her two daughters: 25 000 instead of 27 000").
   Contacts matter even more than for workshops.
3. **Event** — team building or birthday party (event type), number of
   people, price, the company or person ordering. **Advances** are normal:
   paid weeks earlier, the rest later or never (the advance *is* the price).
   An advance can be **spent on the event's materials before it happens**
   ("4U (For You) team-building advance 26 250 — spent on supplies"), so
   event costs should be linkable to the event to see what it earned.
   Company customers may need an invoice (Fakturify — not now; keep the
   `needs_invoice` flag).
4. **Extra services** — kiln firing for others (uslužno pečenje, "Maja 4 000
   for 5 pieces"), and a list she can extend. One-off, price, client.
5. **Gift voucher** (vaučer) — someone writes on Instagram, pays, and gives
   the voucher to someone. Record: **buyer**, **channel** (Instagram /
   website / recommendation / walk-in / other), **who it's for**, **what it's
   for** (99 % a workshop, sometimes a course), **value**, cash/bank, date.
   The money is income when the voucher is sold. When the recipient comes,
   the voucher is **redeemed** on that booking — the seat is paid by voucher,
   no new money. Statuses: sold → redeemed (→ expired, later).
6. **Product sale** — a piece sold: product (free text or a small catalogue),
   price, quantity, **where**: in the studio, or at **another sales point**
   (a shop that sells her work; name it). Prices differ per sales point; the
   shop's commission/margin comes later — v1 stores the price it sold for and
   the sales point.

**Clients / channel.** Each income can carry the client and the channel they
came through. Client profiles (people *and* companies): name, phone, email,
Instagram, channel, notes; the profile shows every session (came / moved /
cancelled / no-show), every payment, vouchers bought and received, total
spent, first and last visit, a "regular" mark.

## Expenses

- Grouped so she can read them: **Fixed** (rent), **Variable / utilities**
  (electricity, kiln firing costs), **Materials** (clay, glazes, tools,
  supplies: dm, Pepco, Temu, Jysk…), **Marketing** (ads, promotion, business
  cards, print — she wants to see *how much goes into marketing* on its own),
  **Payouts** (money paid to Milica / Tijana / Stefan — wages for sessions
  *and* splitting the profit, "we took 30 000 each"), **Other**.
- Cash or bank, like income. Ads are sometimes paid **in EUR** by card.
- An expense can belong to an event (materials for a team building, lunch
  for a team building).
- Rent can be reduced by a repair the landlord deducts ("majstor 13 000 cash,
  rent lowered by that") — just two lines; nothing special.

## Money places and the balance

- Accounts: **Cash jar** (tegla), **Bank account**, optionally a **Wallet**
  (cash Milica holds for the studio). Transfers between them ("podigla" =
  withdrew from the bank into the jar; "vratila u teglu" = put back into the
  jar).
- **The balance is the first thing she wants**: how much is in cash now, how
  much in the bank, each with +/−, and the total. Then the month: income,
  expenses, net, by group/category.
- **Count the jar**: she counts the jar ("5 Apr: counted 74 000", "95 000 in
  the jar"); the app compares with what it expects and records the
  difference as an adjustment she can explain.
- **Two books.** The studio's book is the main one. Some costs are the
  *radnja's*, not the studio's (e.g. the sole proprietorship's tax): they
  must not change the studio's profit but must be recorded. v1: a second
  book "Radnja (Milica)" — entries carry the book; the studio views show the
  studio book, a switch shows the other. Personal finances: later, not v1.

## People who work there

Milica, Tijana, Stefan — a small **Team** list (name, active), seeded with the
three, not users. Used for "who ran this session" and for payouts.

## Simplicity rules (Luka: "as simple as possible to use, yet intuitive, with
all the options")

- One obvious **+** that asks *what happened*: Payment in · Expense ·
  Transfer · Session · Voucher. Each opens a short form with the essentials
  first and the rest behind "More".
- Defaults everywhere: today, Cash jar, last used category, the program's
  price × seats, the session's date.
- Milica enters most things **on her phone**. Every flow must be pleasant at
  375 px.
- Every number on a list is tappable down to the lines that make it.

## Not in v1 (say so in the UI only where someone would look for it)

Fakturify sync is built but not connected (skipped by Luka). Google Calendar
sync. Loyalty card. Sales-point commissions. Personal finances. Reminders.
