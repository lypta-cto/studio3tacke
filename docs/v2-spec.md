# Version 2: what changes after the 15 Dec meeting (spec)

Sources:
- Luka and Milica's meeting on 2026-12-15, two parts.
  - Minutes: `~/Documents/Projekti/Milica Savovic/Studio 3 tacke/Radna dokumentacija/2026-12-15 Sastanak/studio-tri-tacke-zapisnik-2026-12-15.md`.
  - Transcripts (`…-deo1.txt`, `…-deo2.txt`) in the same folder. They are rough speech-to-text, in Serbian.
- `docs/v1-spec.md` still holds for everything not changed here. Where the two disagree, this file wins.

The agreed order of work, "one thing at a time, don't overcomplicate":

1. Balance.
2. Entering services.
3. Client profiles.
4. The schedule in Settings.
5. Calendar and occupancy.
6. Booking through the website.
7. Statistics and earnings per person.

**This round covers 1–5**, plus the redesign. Points 6–7 are noted at the end so the model doesn't block them.

The next working session with Milica will be her and Luka entering the workshops for the rest of December and for January, to see how people spread across them. **That session is what this round must make easy.**

## 1. Balance — the most important thing

> "Ovo što smo rekli za balans, to mi je vrlo važno jer će sve računati u tome."

**Three places money sits, each with its own +/−, and one total:**

1. **Studio 3 tačke (business account).** The sole proprietorship's ("PR") account at the bank. Kind `bank`.
2. **Milica's card.** Her private account. In the meeting she said most payments she had been writing down are not cash at all: "to su sve uplate na moj račun". Kind `other` or `bank`; label it "Milica's card".
3. **Cash jar.** The physical cash in the studio. Kind `cash`.

She wants to know "how much is on my card at any moment".

Accounts are already data (Money → Settings). v2 needs:
- the **Balance** on Home and Money showing each account as its own tile: name, balance, and the +/− of the current month. Then the **total**, with its own +/−;
- a **transactions list** under it: every line with + or −, account and category, newest first, filterable by account;
- the local seed/demo data having these three accounts;
- account kinds keep working as they are. Don't hard-code names. The tiles follow the accounts in their sort order.

**Production data (do NOT change in code or migrations).** Today prod has "Cash jar" and "Bank account". The Nov/Dec lines on "Bank account" were in fact paid to Milica's private account. Renaming "Bank account" → "Milica's card" and adding "Studio 3 tačke" is a data change Luka will confirm and run himself.

Payment method on every payment: **cash, account (bank transfer / card) or voucher.** This already exists; make sure the account picker shows all three accounts.

## 2. Entering services

These exist from v1:
- Workshop sessions.
- Courses: blocks of 4 classes.
- Events.
- Services: kiln firing and so on.
- Vouchers.
- Product sales.

v2 only needs them to be quick to reach from the dashboard. That is the "Payment in, Workshop, Booking" shortcuts on Home, because the app stays open on a tablet or laptop in the studio. The grouped quick actions and the walk-in from v1 cover this; keep them prominent in the new design.

## 3. Clients — people and companies

A client is a **person** or a **company** (`ClientKind` exists).

**Person:**
- name;
- phone;
- Instagram;
- e-mail;
- **found us**: Instagram / website / recommendation / walk-in / other. This is the existing `channel`;
- notes.

Birthday stays in the model but is **optional and tucked under "More"**. Luka wanted it for birthday messages; Milica doubted anyone would fill it in. Undecided.

**Company:**
- name;
- **PIB** (`tax_id` exists);
- **address** (new);
- **contact person**: name, phone, e-mail (new);
- notes;
- **what they come for**: team building, ordering products ("mugs for New Year"), other. Tags or a small multi-choice is enough.
- **The people of a company**: persons linked to it, typically the ones who came to its team building. A person may belong to one company (`company_id` on the person), and the company page lists them and its events.

**Membership card ("članska kartica Studija Tri tačke").** Milica wants **physical printed cards**, laminated. A guest at a workshop or course who wants to join fills in their details.
- A person can be a **member**: a member number (sequential, e.g. 0001), joined date and "card printed" yes/no.
- **Join screen** — a simple form for the tablet in the studio, on the guest's side of the counter:
  - fields: name, phone, e-mail, Instagram, found us, and "I want the membership card";
  - it creates or updates the person and gives the member number;
  - no sign-in for the guest, but it is inside the app (Milica opens it signed in and hands over the tablet);
  - big type and touch-friendly. After submit it says thank you and clears itself for the next guest. It shows nothing about other clients.
- **Print cards** — a print view (A4, several cards per page, credit-card size 85.6 × 54 mm) for chosen members, or for "not printed yet":
  - each card shows the studio's logo, the name, the member number and "member since";
  - after printing, mark them printed.

## 4. The schedule — set once, in Settings

> Today, workshops are Wednesday and Saturday 1; courses are Thursday, Friday and Saturday 2. Courses are mostly full.

Instead of entering sessions by hand month by month, Settings holds a **weekly schedule**: a list of **slots**. Each slot has:
- **day of the week**, **start** and **end** time;
- **kind**: workshop or course. The program, i.e. the **workshop type** or the course;
- **min** people (default 2: a workshop isn't held for one person) and **max** people (5–6);
- **price** per adult and per child. Defaults come from the program and can be overridden per slot;
- **who works it**: team members, usually two, three for a big birthday;
- a name/label, e.g. "Subota 1" / "Subota 2".

**None of the fields is required.** Milica may not know them all yet.

**Workshop types.** Today every workshop is "free theme" on purpose, so people group easily. Types are coming, e.g. "Wine & ceramics" on Mondays, the regular workshop on Wednesdays. A type is a **program of kind workshop**: they already exist with prices. Settings needs an easy list to add or rename them, plus a dropdown on the slot. The type goes into statistics later.

**Generate sessions** from the schedule for a date range, e.g. "rest of December", "January". It creates the sessions with the slot's times, capacity, min, prices and team, and skips dates that already have a session in that slot, so it is idempotent. Single generated sessions stay editable: move, cancel, change capacity. Holidays: she cancels or deletes the session.

**Mixed slots.** In practice slots mix:
- a free seat in a Friday course slot is offered to a workshop guest;
- a course member who skips their slot can make it up on a Wednesday or Saturday workshop.

Support the second through the existing make-up mechanism, if a make-up can target any session in the schedule. Support the first if cheap: a workshop booking on a course session. Otherwise note it as open.

## 5. Calendar and occupancy

A **calendar** for the month (and a week view on a phone): every session with time, type, who works it, and **filled / max**. It also shows the state:
- **below min**: the alert colour, "1 of min 2";
- **OK**;
- **full**.

Tapping a session opens it, with its people and who paid.

From the calendar:
- **Copy schedule as a message.** Plain text for the group chat or Instagram: the coming week or month's free slots, e.g. "Sreda 17.12. 18–20h — radionica, 3 slobodna mesta".
- **Print** the month.

Planning summary for the month:
- sessions;
- seats in total (sessions × max);
- booked;
- free;
- sessions below min.

This answers "8 workshops × 6 = 48 people needed".

**Who works a session** is visible on the calendar and editable from it. It feeds the earnings statistics later (point 7).

## Booking and confirmation (for this round: the status, not the website)

- **New guests**, not yet in the system, confirm their booking by **paying in advance**. Until paid, the booking is **pending** ("čeka uplatu").
- **Known guests**, including regular course members, are **confirmed automatically** and pay as they like (cash or card).
- Rule: a booking is `pending` when the client had no earlier attended or paid booking. It becomes `confirmed` when paid, or when Milica confirms it by hand. Pending bookings count towards occupancy but are marked. The session and calendar show "2 pending".
- **Payment instructions text** lives in Settings (account number, amount, reference). It can be copied into a message. E-mail confirmations come later, with the website.

## Later (don't build now, don't block)

6. **Booking through the website.** The guest picks one of the fixed slots from the schedule, not "any date". Confirmation e-mail with payment instructions. Idea: a last free seat at a discount to make a session happen.
7. **Statistics and earnings per person.** Who worked which session → how much each earned. Today they split by feel at the end of the month. Workshop types in the statistics.

Also later:
- birthday messages;
- e-mails to members;
- the Google Calendar sync.

## Open questions (for the next session with Milica)

- **Balance accounts:** is "Studio 3 tačke" the PR's account, separate from her private card? Which of the existing lines go where?
- Birthday on a person: keep or drop?
- Membership card: what does a member get (discount, every 10th workshop free)? Does the card need a QR code?
- Workshop types: which ones, and on which days? Child and adult prices per type?
- Saturday 1 / Saturday 2: exact times, and the course schedule (Thu, Fri, Sat 2)?
- Mixed slots: should a course slot's free seat be bookable as a workshop in the app, or only by hand?
