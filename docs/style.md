# Style — Apple

Since 2026-12-03 the whole app follows **Apple's Human Interface
Guidelines**; HIG is the complete guideline, this file is how it is done
here. It replaces "the ledger sheet". Luka's brief: *"cleaner and more
Apple-like"* and *"as simple as possible to use, yet intuitive, with all
the options."* Milica uses it mostly **on her iPhone**, sometimes on a Mac —
design at 375 px first, then let it breathe on a wide screen.

## Principles

1. **Clarity.** Inset grouped sections on a grey background — one column
   on a phone; on a Mac the page uses the window's width (see AppPage).
   Text is legible, icons are precise, nothing decorative competes with
   content. Big, bold page titles; everything else quiet.
2. **Deference.** The chrome (bars, sidebar, sheets) is translucent and
   steps back; the content is the interface. No hero banners, gradients,
   shadows on cards or borders around sections.
3. **Depth.** Hierarchy comes from layers: grouped background → white
   sections → sheets that slide over → alerts on top. Forms open in a
   sheet; choices in an action sheet; confirmations in an alert.
4. **One tint.** Terracotta by default (`text-primary` / `bg-primary`) marks
   what can be tapped and what is selected. The owner can swap it for another
   accent colour in Settings → Appearance (`useThemeSettings`, overrides
   `--s3t-tint`); never hard-code the terracotta hex in a component. Green and red only for money in / out
   (and destructive actions). Every other colour is a system colour on a
   small icon tile, chosen by meaning.
5. **Touch first.** 44 pt targets, no hover-only affordances, safe areas
   respected, fields at 16 px so iOS never zooms.

## Tokens (`app/assets/css/main.css`)

Three layers: Tailwind tokens (`@theme`) → raw Apple values (`--s3t-*`,
light in `:root`, dark in `.dark`) → Nuxt UI's variables (`--ui-*`)
mapped onto them. Use the utilities, never raw hex.

| What | Utility | Light / Dark |
|---|---|---|
| Page background (systemGroupedBackground) | `bg-grouped` | `#f2f2f7` / `#000` |
| Section / cell surface | `bg-default` (= `bg-cell`) | `#fff` / `#1c1c1e` (`#2c2c2e` inside a sheet) |
| Primary label | `text-highlighted` (= `text-default`) | black / white |
| Secondary label | `text-muted` | 60 % grey |
| Tertiary label (dashes, placeholders, chevrons) | `text-dimmed` | ~40 % grey |
| Hairline separator | `border-default`, `shadow-[inset_0_-0.5px_0_var(--ui-border)]`, `.s3t-hairline-t/-b` | 29 % grey |
| Fills (segmented track, soft fields, badges) | `bg-elevated`, `bg-accented` | translucent grey |
| Tint | `text-primary`, `bg-primary` | `#b05437` / `#d4693f` |
| Money in / out | `text-money-in`, `text-money-out` (`bg-money-in/14`) | `#248a3d` `#d70015` / `#30d158` `#ff453a` |
| Warning | `text-warning` | `#c93400` / `#ff9f0a` |
| System colours (icon tiles) | `bg-sys-{red,orange,yellow,green,mint,teal,cyan,blue,indigo,purple,pink,brown,gray,tint}` | Apple's light / dark values |
| Materials | `.s3t-bar` (nav bar, tab bar), `.s3t-sidebar` (Mac sidebar) | translucent + blur |

**Type scale** (the system font: SF Pro on Apple devices). iOS sizes on a
phone; from `lg` the same names shrink to macOS sizes, so never add
`lg:text-*` overrides for these:

| Utility | Phone | Mac | Use |
|---|---|---|---|
| `text-large-title` | 34 bold | 28 bold | the page title (AppPage does it) |
| `text-title-1` / `-2` / `-3` | 28 / 22 / 20 | 24 / 20 / 18 | a big number (balance), a profile name |
| `text-headline` | 17 semibold | 15 semibold | a row's emphasis, sheet titles |
| `text-body` | 17 | 15 | row titles, values |
| `text-callout` | 16 | 14 | |
| `text-subhead` | 15 | 13 | row subtitles |
| `text-footnote` | 13 | 12 | section headers / footers, hints |
| `text-caption-1` / `-2` | 12 / 11 | 11 / 10 | column headings, badges |

Money and times are always `tabular-nums`. **Radii**: `rounded-section`
(12 px phone / 10 px Mac), `rounded-control` (10 px fields), `rounded-sheet`
(14 px), buttons and pills `rounded-full`. **Motion**: `ease-apple`,
150–250 ms, ease-out; everything stops under `prefers-reduced-motion`.

Nuxt UI is themed in `app/app.config.ts` so its components look iOS-like
by default: pill buttons (solid tint with white label; `neutral` +
`outline`/`soft` is a grey fill), borderless filled fields (`variant`
defaults to `soft`), green switches, floating menus and toasts. Don't
restyle a Nuxt UI component on a page; fix it in `app.config.ts`.

## Shell

- **Mac / iPad landscape (`lg` and up)** — `AppSidebar`: the CTO app's
  source list made macOS: translucent vibrancy surface, the studio's name
  on top (wraps to two lines rather than cutting off), Home, then
  **Studio** and **Economy** under quiet headings with an always-visible
  disclosure chevron (Finder): open by default, a fold is remembered in the
  cookie `s3t-nav-folded`, and a folded section opens by itself when you
  land on one of its pages. Tinted glyphs, the current page on a rounded
  **accent pill**, Settings and Sign out in the footer, collapsible to an
  icon rail (`id="main"`, so its size is remembered as
  `s3t-dashboard-sidebar-main`). Content fills the panel next to it.
- **Phone / iPad portrait (below `lg`)** — `TabBar`: Home · Sessions ·
  People · Money · More. Everything else (Programs, Invoices, Settings,
  Privacy, Terms, Sign out) is in **More** (`pages/more.vue`).
- Both come from `useNavigation()` (`sections`, `tabs`, `links`): adding a
  page is one line there.
- Home Screen: `viewport-fit=cover`, safe-area padding in the bars and
  sheets, `apple-touch-icon.png`, `manifest.webmanifest` (standalone),
  `theme-color` per light / dark.

## Components (`app/components/`)

### `AppPage` — every signed-in screen

Navigation bar + Large Title + content. The bar is see-through until
the title scrolls under it, then it turns into material with a hairline and
the title appears small in its centre. **The bar is the same on every
screen** — no page builds its own header or sticky toolbar:

- 44 px tall on a phone, 52 px on a Mac; the material spans the whole panel.
- Leading: "‹ Back" when `back` is set (the chevron's glyph sits on the
  content's edge on a Mac, a little outside it on a phone, as in iOS).
  Middle: the collapsed title. Trailing, in this order: the page's
  `#actions` (ghost tint buttons; an icon-only one is `square class="p-1.5"`),
  the "+", and on a Mac the avatar on the far right. Below `lg` the avatar
  is hidden (the account is in More).
- **Width** — the bar's items and the content share one column (`COLUMN`
  in `AppPage.vue`, the only place it is set): the panel's full width, sides
  16 px phone · 24 px `sm` · 32 px `lg` · 40 px `xl`, capped at 96rem
  (1536 px) only on a very large display, centred there. So the back
  button, the large title and the sections start on one line and the avatar
  ends where the sections end. There is no narrow or `wide` mode any more.
- A page that would be a lone list of rows stretched across a Mac lays its
  sections out in a grid itself, one column below `xl`:
  `<div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">` with a
  column wrapper per side. When the phone's order differs from the
  columns', make the wrappers `contents xl:flex xl:flex-col xl:gap-8` and
  put `order-N xl:order-none` on each section (Home, Settings).
- Controls in `#header` keep their natural width on a Mac (a search field
  `lg:max-w-sm`, a SegmentedControl `lg:w-80`), never a 1400 px slider.

```vue
<AppPage title="Programs" back="Studio" back-to="/studio" :add="false">
  <template #actions><UButton icon="i-lucide-search" color="neutral" variant="ghost" /></template>
  <template #header><SegmentedControl v-model="tab" :items="tabs" /></template>
  <ListSection>…</ListSection>
</AppPage>
```

`back` (true or the previous screen's title) shows "‹ Studio"; `add`
(default on) shows the one "+"; `description` is one quiet line under the
title. Sections in the default slot are spaced for you (`gap-7`, `gap-8`
on a Mac).

### `ListSection` + `ListRow` — the building block

```vue
<ListSection header="Accounts" footer="Archived accounts keep their lines.">
  <ListRow title="Cash jar" icon="i-lucide-coins" icon-color="green" value="74,000 RSD" numeric to="/money?account=1" />
  <ListRow title="Bank account" subtitle="Opened 1 Jul 2025" icon="i-lucide-landmark" icon-color="blue" to="…" />
  <ListRow title="Add Account" icon="i-lucide-plus" tint @click="add" />
</ListSection>
<ListSection>
  <ListRow title="Delete Program" destructive @click="remove" />
</ListSection>
```

- `ListRow` renders a NuxtLink (`to`), `<a>` (`href`), `<button>` (a click
  listener) or a plain row. The chevron appears for `to` (force with
  `:chevron`). `tint` = an action row, `destructive` = red, `selected` = a
  checkmark (a choice list), `disabled` greys it out.
- Slots: `leading` (an avatar, a custom tile), default (a custom title
  block), `subtitle`, `value`, `trailing` (a switch, a StatePill, a
  stepper).
- `IconTile` is the coloured rounded square (`color`: a system colour name;
  `size="lg"` for a 56 pt tile heading a screen). Colours by meaning: money
  green, bank blue, sessions red, programs orange, people blue, invoices
  indigo, settings grey, gifts purple. `tileColorOf(name)` maps a program's
  / category's Tailwind colour to the nearest system colour.
- A row that is not a ListRow (a grid, a chart, a total line) goes in a
  `ListSection divided` (hairlines between children) or `padded`.
- Section header/footer text is short: "Accounts", "This Week"; a "See All"
  link goes in the `#actions` slot (`ULink class="text-footnote text-primary"`).

### Forms: `AppAppSheet`, `FormSlideover`, `FieldRow`

Every form opens in a **sheet**: a bottom sheet with a grabber on a phone
(swipe down to dismiss), centred on a Mac. Header: **Cancel** · title ·
**Done/Save/Add** (bold). No footer button rows.

```vue
<FormSlideover v-model:open="open" title="Edit Line" submit-label="Save"
               :loading="saving" :disabled="!!problem"
               delete-label="Delete Line" @delete="remove" @submit="save">
  <ListSection>
    <FieldRow label="Amount">
      <UInput v-model="amount" variant="none" inputmode="decimal" class="w-full" :ui="{ base: 'px-0 text-end tabular-nums' }" />
    </FieldRow>
    <FieldRow label="Paid"><USwitch v-model="paid" /></FieldRow>
  </ListSection>
  <ListSection header="Note">
    <FieldRow label="Note" stacked><UTextarea v-model="note" variant="none" autoresize :ui="{ base: 'px-0' }" /></FieldRow>
  </ListSection>
</FormSlideover>
```

- `FormSlideover` = `AppSheet` + a `<form>` (Enter submits) + an optional red
  "Delete …" row at the bottom (`delete-label`, `@delete`). Its API is the
  old one plus `delete-label` / `@delete`; the old footer slot still renders
  under the fields but must not hold Cancel/Save buttons any more.
- `AppSheet` is the bare sheet for anything that is not a single form
  (`done-label`, `@done`, `:done-label="null"` to hide it, `size="lg"`).
- Fields: short values as `FieldRow`s (label left, control right,
  `variant="none"`, text right-aligned); long text `stacked`; a choice of 2–4
  peers as `SegmentedControl`; on/off as `USwitch`; a count (seats) as
  `UInputNumber`; a list choice as `USelect`/`USelectMenu` with
  `variant="none"`. A `UFormField` stack inside `ListSection padded` is fine
  for a long form with descriptions.
- Defaults everywhere (today, Cash jar, last used category). Essentials
  first; the rest under a "More" section or row.

### Choices: `SegmentedControl`, `ActionSheet`, `useConfirm()`

- `SegmentedControl` — 2–5 peer choices that switch a view or set a value (In / Out
  / Transfer, Month / Year, All / Regulars). `item.class` colours the chosen
  label (In `text-money-in`).
- `ActionSheet` — "what do you want to do?" from a button: choices on a
  platter, Cancel below; destructive in red; a not-yet-built choice
  `disabled` with `hint: 'Coming soon'`.
- `useConfirm().confirm({ title, description, confirmLabel, color: 'error' })`
  — an iOS alert (Cancel · action). Use it before deleting anything.

### The one "+": `AddButton` + `useQuickActions`

The tint circle in every page's navigation bar opens *What happened?*: the
same grouped tiles as Home (`QuickGrid`, groups from `useQuickActions().groups`):
**People** (Walk-in, New person) · **Sell** (Voucher, Product sale) ·
**Studio** (Session, Course block, Event, Service) · **Money** (Payment in,
Expense, Transfer, Count the jar). A choice either opens its sheet in place
(`QuickSheets`, mounted once in AddButton: the walk-in and New person) or
routes to its page with `?add=<id>`, where the page opens its sheet via
`useQuickActions().consumeAdd(['income', …], open)`. Payment in first asks
*what for*. A new form adds its action to a group in `useQuickActions.ts`
and reads `?add=` the same way — never a second "+" on a page.

**Walk-in** (`studio/WalkIn`) is the fast path for someone at the door: find
or create the person → a session today/upcoming, a course block or just the
profile → seats and total → paid now (cash / bank), voucher, or not yet →
Book. The session page's "Add Person" opens it with the session chosen.

### Domain pieces (forms share them, never copy them)

The lists every form picks from (accounts, categories, programs, team,
clients, products, sales points) come from `useLookups()` — read once,
shared; `ensure(…)` on open, `refresh(…)` after adding one.

- `money/AccountPicker` — Cash · Bank (· Wallet) as a SegmentedControl, a
  select past four accounts; the cash jar is the default.
- `money/PaymentFields` — the "Paid now" block of any sale form: switch,
  amount (empty = everything due), account, date. Its value is a `PaymentIn`
  draft (`utils/payment-draft.ts`).
- `money/EntryRows` — the money lines of a booking, block, voucher, sale or
  client as rows (+ green / − red), each opening the line.
- `money/LineForm` — one income / expense / transfer line in a sheet
  (category by group, "Charged as" for a foreign card charge under More).
- `money/Balance`, `money/CountForm`, `money/Groups` — the balance block
  (cash / bank / total per currency, then accounts, then Count the Jar), the
  jar count (the book says · counted · difference), expenses by group with
  Marketing always on its own row.
- `studio/ClientPicker` — type a name: pick someone in the book or make a
  new profile (person or company). Its value is a `ClientRef` draft
  (`utils/client-draft.ts`).
- `studio/TeamChips` — who ran it, as toggle chips.
- `studio/Attendance` — came? as a small segmented control of glyphs
  (booked · came · no-show · cancelled), for a booking or one person.

A server `warning` (over capacity, more paid than due…) is shown as the
toast's description; it never blocks the save.

### Small pieces

- `StatePill` — a capsule for a state (`tone`: done green, attention
  orange, overdue red, neutral/quiet grey, empty ring) or a status list's
  own colours (`color`). Icon + short label ("5/8", "Came").
- `EmptyState` — glyph + one sentence + one action, centred, no card
  (`compact` inside a section).
- `SheetCard` — **only** for a dense table on a wide screen (the Money
  ledger, the year): section header above, column headings in caption
  grey, rows on one grid template, hairlines between. On a phone its rows
  must collapse to ListRow-like two-line rows.
- `UserMenu`, `AppLogo`, `AppLogoMark` (the three dots, `currentColor`).

## Patterns

- **A list screen**: Large Title → (Segmented / search in `#header`) →
  sections of rows → each row opens a detail screen (`back` set) or a sheet.
- **A detail screen**: a header block (IconTile `lg` or avatar, title-2
  name, one line of facts), then sections: facts as `value` rows, related
  items as rows, actions as tint rows, delete as a destructive row last.
- **Numbers**: right-aligned `tabular-nums`, `formatMoney` (currency after),
  `+` green / `−` red only for money; a total sits on its own row in
  `text-headline`.
- **Navigation between periods** (month, week): `‹ December 2026 ›` as two
  ghost icon buttons around a `text-headline` label, plus a "Today" /
  "This Month" pill when away from now.
- **Words**: English, short, Title Case for buttons and rows that act
  ("Add Participant", "Delete Line"), sentence case for everything else.
  Counts before nouns, singular/plural right.

## Don't

- No cards with borders or shadows; no gradients or hero blocks on screens.
- No second accent colour; no colour without meaning; no green/red outside
  money and destructive actions.
- No hover-only affordances; no target under 44 pt on a phone.
- No footer button rows in sheets (Cancel / Done live in the header).
- No new "+" buttons; no `lg:text-[…]` overrides of the type scale.
- No raw hex or Tailwind palette colours (`emerald-500`) for UI; use the
  tokens above.
