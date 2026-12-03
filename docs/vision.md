# Vision

**What is known:** an app for running **Studio 3 tačke**, the ceramics studio of
Milica Savović (Luka's sister). The goal is to digitise how the business is run
— invoices first — and it starts as an empty shell on purpose: the product is
defined from her documents and the first working session with her, not guessed
at here.

Her raw material (invoices, price lists, sheets, notes) is collected in
`~/Documents/Projekti/Milica Savovic/Studio 3 tacke/Radna dokumentacija/`.
Read that folder before proposing a module.

**Already in place around her:**

- She has an account on **Fakturify** (Lypta's invoicing app,
  `lypta-cto/Fakturify_APP`). Issuing invoices stays there; this app should read
  from it rather than re-implement invoicing. How it connects (Fakturify's API,
  or through the CTO Productivity backend that already has a Fakturify module)
  is an open question.
- Same template, hosting and idioms as Positive Vibes (`../positivevibes`) and
  the CTO Productivity App (`../cto-productivity-app`). Read them rather than
  invent.

**What is not decided yet — ask her, don't assume:**

- What does the studio actually sell? Typical candidates: workshops and
  courses (one-off, a series, kids, team-building / corporate), membership or
  open-studio hours, finished pieces (shop, fairs, consignment), custom orders
  and commissions, gift vouchers.
- How do people book and pay today (Instagram DM, phone, a form; cash, card,
  bank transfer, invoice to a company)? Which of those needs an invoice?
- What does she track today, and in what (a notebook, Excel, WhatsApp, Google
  Sheets)? The first module should replace the thing that hurts most.
- Kiln and materials: firings, glaze and clay stock, what each workshop costs
  her — does she want margins per workshop / per piece?
- Is she a paušalac / preduzetnik / DOO? That decides VAT, the KPO book and
  what the e-invoice (SEF) side needs.
- Does anyone else get an account (an assistant, another instructor)?
- Is anything needed on a phone in the studio (attendance, a quick sale)? That
  decides how dense the screens can be.

**Candidate modules** (to confirm, in her order): customers · workshops and
bookings with attendance · orders and commissions · income and costs ·
Fakturify invoices synced in · materials and firings · a Home screen of what
is due this week.

**Constraints that already hold:**

- All UI text in English unless she asks otherwise (decide with her — the
  studio's customers are Serbian).
- The UI follows `docs/style.md` — Apple's Human Interface Guidelines.
- Private workspace: no public sign-up, Google sign-in only, accounts by
  invitation.
