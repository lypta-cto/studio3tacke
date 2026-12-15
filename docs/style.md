# Style guide — Studio 3 tačke

The back office looks like the **Lypta Clean kit** (a grey page, white sheets
with hairline rings, KPI tiles above lists, quiet type, the kit's motion and
icons) **with the studio's colour kept**: the accent she picks (terracotta by
default) is the one data colour, and the areas of the studio keep their own
colours as small tiles, dots and filled glyphs. Warm greys, never cold ones.
Colour carries meaning; it never shouts — soft tints, dots, small tiles, no
big slabs.

It is used on her phone at the wheel, on the studio's tablet at the door and
on a Mac at the desk: every screen is checked at 375 px and at 1440 px, light
and dark, and with an accent that isn't terracotta.

## Rules

1. **One accent, for data.** `--s3t-tint` (the accent picker in Settings →
   Appearance, ten colours) marks today and now, what is new or selected, the
   focus ring, the one row that acts ("Add Cost"), the walk-in tile. It is
   never a page background, never a button fill (the main button is an *ink*
   pill).
2. **Colour has a job** (table below). Everything else is warm grey.
3. **Grey page, white surfaces.** A card is white with a 1px hairline ring
   (`shadow-card`), 16px corners. Never a border plus a shadow, never a
   gradient, never a coloured card.
4. **No big titles.** The top bar's breadcrumb names the page
   (`Studio › Sessions 12`). Only Home has a heading (the greeting). A record
   page shows its name once, as `text-title-2`.
5. **Figures are tabular.** Amounts and ids in Geist Mono (`font-mono`), other
   numbers `tabular-nums`. Money: `+` green in, `−` red out, the currency
   after in a smaller grey.
6. **Status is a dot and a word** (`StatusDot`), not a coloured badge.
7. **Dense, calm.** Rows 44px on a desk (48 on a phone), 13px body on a desk,
   15px on a phone, 12px captions. Hairlines between rows, not gaps; air
   between blocks (20px on a phone, 24px on a desk).
8. **Motion is small.** Things rise 6px and fade in 0.42s, 40ms apart; KPI
   figures count up; hovers take 0.15s. Everything honours
   `prefers-reduced-motion`.
9. **Phone first-class.** The bottom TabBar, sheets that come up from the
   bottom, 16px inputs (iOS doesn't zoom), 44px targets (under `pointer:
   coarse` the kit's small controls — icon buttons, pills, chips, page
   buttons — grow their hit area past their drawn edge), nothing hover-only.
10. **Fewer things** (`docs/ux-milica.md`). One primary button per page, in
    the same place (the ink pill top right on a desk, the thumb zone on a
    phone where the page has one). Colour only for what *needs her*
    (alert: waiting for payment, still to pay, needs more people) and what
    is *paid / ok* (green) — beside the data accent and the area dots. A
    tile, counter or foot with nothing to say hides ("No change this month",
    "0 / 0 paid", "Nobody yet" are not shown). Never a bare state word:
    "Below" → "Needs 1 more", "Pending" → "Waiting for payment".

## Tokens

Three files under `app/assets/css/`:

- `tokens.css` — every value, light (`:root`) and dark (`.dark`). Change a
  colour here, nowhere else.
- `clean.css` + `table.css` — the kit's classes (`ax-*`, `dt-*`), copied from
  the kit with the studio's additions at the end of `clean.css`. Imported
  into the `components` layer, so a Tailwind utility on the same element wins.
- `main.css` — Tailwind v4 `@theme`: exposes the tokens as utilities
  (`bg-panel`, `text-ink-2`, `shadow-card`, `rounded-card`, `text-body`…),
  base styles and a few helpers (`s3t-money`, `app-card`, `s3t-bar`,
  `s3t-hairline-b`, `app-page-in`).

`app/app.config.ts` themes Nuxt UI on top (buttons, inputs, menus, sheets,
switches) and sets Lucide's stroke to 1.75. `--ui-radius` (0.3125rem) scales
Nuxt UI's radii: `rounded-lg` 10px, `-xl` 15px, `-2xl` 20px.

### Surfaces and ink

| Utility | Light | Dark | For |
| --- | --- | --- | --- |
| `bg-page` | `#f5f3f0` warm grey | `#141210` | the page, sheets' backgrounds |
| `bg-panel` | white | `#1d1b19` | cards, the sidebar, the sheet |
| `bg-subtle` | `#faf9f7` | `#232120` | a caption band, a hovered row |
| `bg-well` | `#f6f4f1` | | the KPI well, the search well |
| `bg-pill` | `#f2efeb` | | the current crumb, the active sidebar row |
| `border-line` / `border-line-strong` | `#ebe7e2` / `#dcd7d0` | | hairlines / control rings |
| `text-ink` / `-ink-2` / `-ink-3` | `#1c1917` / `#67615b` / `#948b82` | `#f5f2ee` / `#b0a9a1` / `#857d75` | text, secondary, captions |
| `bg-ink-fill` + `text-on-ink` | near-black / white | inverted | the ink pill (primary button) |

### Colour jobs

| Job | Token / utility | Where |
| --- | --- | --- |
| **Data** (the accent) | `--s3t-tint`, `--ax-data`, `text-data`, `bg-data-soft`, `text-data-ink` | today, now, new, selected, focus, an action row, the walk-in tile, the Total KPI's icon |
| **Alert** | `text-alert`, `bg-alert-soft`, `text-alert-ink` (crimson, distinct from terracotta) | what needs her: waiting for payment, still to pay (a dot), needs more people, came and didn't pay (Today's "Needs you" badges); late, destructive rows and buttons |
| **Money** | `text-money-in` (green), `text-money-out` (red); `.s3t-in` / `.s3t-out` | amounts in and out, a negative balance; nowhere else |
| **Areas** | `--s3t-sys-{red,orange,yellow,green,mint,teal,cyan,blue,indigo,purple,pink,brown,gray}`, `bg-sys-*`, `text-sys-*` | the sidebar's Phosphor glyphs, the TabBar's active glyph, icon tiles (quick actions, KPI icons, rows), program and type dots, soft tints on the calendar |
| **Warning** | `--s3t-warning` (amber ink), `text-amber` | "needs an invoice", "full" |

The area colour of a section lives in `useNavigation.ts` (`color` on each
link): Today tint, Calendar red, People blue, Money green; Courses teal,
Events pink, Vouchers purple, Sales indigo, Invoices cyan (the quiet group
shows them grey until current); Programs orange (inside Settings), Settings
grey. A program's colour comes from the program (`tileColorOf`).

`utils/colors.ts`:

- `ICON_TILE_SOFT[color]` — the soft tile (14% wash, the colour's ink), used
  by `IconTile` by default; `ICON_TILE_BG[color]` the solid one.
- `toneVar(color)` — `var(--s3t-sys-…)` or `var(--s3t-tint)` for inline
  `--tone` / `color` styles (dots, glyphs).

The accent: `useApplyTheme` writes `--s3t-tint` for light and dark; every
derived colour (`--ax-data-soft`, `--ax-data-ink`, Nuxt UI's `primary`) is a
`color-mix` of it, so all ten accents follow without more code.

### Type

Geist for everything, Geist Mono for amounts and ids (both via
`@nuxt/fonts`, self-hosted). The scale keeps the old names, re-sized:
`text-large-title` (24, Home's greeting only), `text-title-2` (20, a record's
name), `text-title-3`, `text-headline`, `text-body` (15 → 13 on a desk),
`text-callout`, `text-subhead`, `text-footnote`, `text-caption-1/2`. The
kit's own sizes (`text-[13px]`, `text-[12px]`) are fine inside a piece.

### Shape and depth

`rounded-card` 16px (cards, sheets), `rounded-[10px]` buttons,
`rounded-full` pills, chips and the ink button, 7–9px icon tiles.
`shadow-card` (the hairline ring + a hint), `shadow-lift` (a hovered tile),
`shadow-float` (menus, sheets, dialogs).

### Motion

`ax-rise` (6px up + fade, 0.42s), `ax-stagger` on a parent (its children
rise 40ms apart), `style="--ax-i: 3"` to delay one piece; `app-page-in` on
every page body; `ease-clean` for hovers and folds. All off under
`prefers-reduced-motion`.

### Icons

- **Lucide outline** (`i-lucide-*`), stroke 1.75, in content: rows, buttons,
  tiles, tools.
- **Phosphor fill** (`i-ph-*-fill`, `@iconify-json/ph`) for identity: the
  sidebar's glyphs, the TabBar's active tab, the crumb of the current area.
  Always in the area's colour.

## Shell

- **Sidebar** (`AppSidebar`, from `lg`): the logo and studio name; **Today ·
  Calendar · People · Money** (her day); then a quieter folding group "More"
  (Courses, Events, Vouchers, Sales, Invoices: `quiet` sections draw grey
  glyphs and labels until current, and are not named in the crumbs;
  `s3t-nav-folded` cookie; the current route's section unfolds itself);
  32px rows with the Phosphor glyph in the area colour, a quiet count;
  Settings (Programs and the weekly schedule live inside it); the user at
  the foot. Calendar is lit on `/studio`, a session and a booking (`also`
  on its link); Settings on `/studio/programs`.
- **Top bar** (inside `AppPage`, 44px, sticky, frosted page grey): the
  breadcrumb (area › page with its count; a record adds itself), the page's
  actions, the one ink "+ New" pill, the user's face (desk). On a phone a
  back chevron comes first when there is somewhere to go back to.
- **TabBar** (phone): Today · Calendar · People · Money · More, the active
  one a Phosphor glyph in its colour.
- The page column: `max-w-[96rem]`, sides 16 / 24 / 32 / 40 px.

## Pieces (`app/components/`)

### `AppPage` — every signed-in screen

```vue
<AppPage title="Sessions" :count="sessions.length">
  <template #actions><UButton icon="i-lucide-calendar" color="neutral" variant="ghost" /></template>
  <template #header><!-- period nav, segmented, search: above the content --></template>
  …content…
</AppPage>
```

Props: `title` (the current crumb and the tab title), `count`, `icon`,
`description` (a quiet line, or under the record's name), `back` /
`backTo` (a record or sub page: adds the crumb, shows the phone's back
chevron, shows the name as `text-title-2` — turn off with
`:heading="false"`), `crumbs` (replace the computed trail), `add` (false hides
"+ New"). Slots: `actions`, `header`, default (a `gap-4 lg:gap-5` column).
The trail comes from `useNavigation().current`.

### `KpiTile` + `WbNumber`

```vue
<div class="ax-kpis ax-stagger" :style="{ '--ax-kpis': 4 }">
  <KpiTile label="Cash jar" icon="i-lucide-coins" color="green" :value="formatMoney(74000, 'RSD')" to="/money?account=…">
    <template #foot><span class="s3t-in font-mono">+8,000</span> · <span class="s3t-out font-mono">−2,000</span> this month</template>
  </KpiTile>
  <KpiTile label="Below min" icon="i-lucide-users" value="3" alert="2 this week" />
</div>
```

`.ax-kpis` is 2 across on a phone, `--ax-kpis` across from `lg`. When the
count tile only repeats the crumb's count (`Calendar 23`), give it
`class="max-lg:hidden"`: on a phone the crumb carries it and the other four
tiles fill two rows. Props:
`label`, `icon`, `color` (the icon tile's area colour), `value` (a trailing
`RSD` / `EUR` is drawn smaller), `foot`, `alert`, `trend` (%), `negative`,
`count` (count up; default on), `to` (a link) or `@click` + `active` (a
filter tile), `lead` (the page's one key number, 34px — Money's Total),
`hide-empty` (a 0 or empty value hides the tile; an active filter tile
stays). Put tiles that may hide in `.ax-kpis.ax-kpis--fit`: from `lg` the
visible ones share the row, so no gap is left. `WbNumber :value="'12,400'"`
counts any figure up on its own.

### `DataTable` — the sheet with columns

One white sheet: underline tabs with counts → tools (pills, selects, the
totals chip, group, columns, export) → the table (sticky head, resizable and
hideable columns kept in `localStorage` under `s3t-table-v1:<storageKey>`,
sort, select, caption bands per group, pages) → `#foot`.

```vue
<DataTable
  v-model:tab="kind" :tabs="[{ key: 'all', label: 'All', n: 16 }, …]"
  :rows="lines" :columns="columns" :row-key="l => l.id"
  :groups="[{ key: 'day', label: 'Day', icon: 'i-lucide-calendar', by: l => l.date }]" default-group="day"
  :totals="[{ value: '16 lines', strong: true }]" storage-key="money-ledger" export-name="money-lines"
  @open="openLine"
>
  <template #tabs-end><SearchWell v-model="q" /></template>
  <template #tools><button class="dt-pill" :class="on && 'dt-pill--on'">Cash jar</button></template>
  <template #band="{ group, band }"><span class="dt-band__title">{{ band.key }}</span><span class="dt-band__n">{{ band.rows.length }}</span></template>
  <template #cell-amount="{ row }"><span class="font-mono s3t-in">+{{ formatNumber(row.amount) }}</span></template>
  <template #phone-row="{ row }"><!-- two lines; on a phone the table becomes these rows --></template>
</DataTable>
```

Columns (`utils/dataTable.ts`, `DtColumn`): `key`, `label`, `width`, `min`,
`flex`, `align`, `locked`, `freeze` (sticky first column), `off` (hidden by
default), `end`, `sort` (a value), `first` ('desc'), `text` (search + CSV),
`csv`. A tab may carry a `dot` (a CSS colour). With a `#phone-row` slot a
phone gets plain two-line rows (no head, no column menu). Other slots:
`search`, `actions`, `above`, `tabs-end`, `tools`, `bulk`, `band`,
`cell-<key>`, `empty`, `foot`; `v-model:selected` with `selectable`.

### `ListSheet` — the sheet without a table

The same tabs, `#tabs-end` and `#tools`, then anything: a calendar, fold
rows, list rows. `<ListSheet v-model:tab="view" :tabs="…">…</ListSheet>`.

### `ListSection` + `ListRow` + `FieldRow` — records and panels

```vue
<ListSection header="This week" :count="3" to="/studio" link-label="Sessions">
  <ListRow title="Ceramics course" subtitle="Today · 18:00" :to="…">
    <template #leading><IconTile icon="i-lucide-graduation-cap" color="teal" /></template>
  </ListRow>
  <ListRow title="Add Cost" icon="i-lucide-plus" tint @click="…" />
</ListSection>
```

`ListSection`: a white card, head inside (`header`, `count`, `#actions`, or
`to` + `linkLabel` for "View all →"), `footer` (inside, grey), `plain` (no
card). `ListRow`: `title`, `subtitle`, `icon` + `iconColor` (a soft tile) or
`#leading`, `value` / `#value`, `numeric` (tabular figures; add `font-mono`
yourself for amounts), `tint` (the action colour), `destructive`,
`selected`, `chevron`, `to` / `@click`. `FieldRow`: a label and a control on
one row inside a section.

### `StatusDot`, `StatePill`

```vue
<StatusDot tone="in" label="In" bare />
<StatusDot color="teal" label="Course" />
<StatePill icon="i-lucide-users" label="5/8" tone="progress" />
```

`StatusDot` tones: `data`, `progress`, `alert`, `quiet`, `done`, `in`, `out`,
`empty` (a ring); or `color` (an area colour). `bare` drops the pill.
`StatePill` is a **dot and a word**: a white capsule with a hairline, a 7px
dot (or a small glyph with `icon`) in the tone's colour and a short word
("Came", "5/8", "Paid") — the capsule is never coloured. Tones as
`StatusDot`: `data` (new, now), `progress` (due, pending — amber), `alert`
(late, below the minimum, cancelled — crimson), `quiet`, `done` (paid,
came), `in` / `out`, `empty` (a hollow ring), `none` (a dimmed dash, no
capsule). The old names still map (`attention` → progress, `overdue` →
alert, `neutral` → quiet). The fill of a session: `fillTone`, `fillLabel`.

### `PageChips`, `SearchWell`, `FoldRow`

```vue
<PageChips v-model="who" :items="[{ value: 'm', label: 'Milica', avatar: { text: 'M' } }]" clearable />
<SearchWell v-model="q" placeholder="Search people" />
<FoldRow v-model:open="open" title="December" :count="12" dot="var(--s3t-sys-teal)">
  <template #end><span class="font-mono">+84,000</span></template>
  …rows…
</FoldRow>
```

Chips filter a page by a person, a program, a team (`PageChip`: `value`,
`label`, `count`, `icon`, `color`, `avatar`); the search well sits at the
end of a sheet's tabs ("/" focuses it, Esc clears); fold rows group months,
stages or weeks inside one card.

### `InkButton`, `AddButton`

`InkButton` is the primary action: a near-black pill (`label`, `icon`,
`to`, `type`, `form`, `loading`, `compact` → round on a phone). `AddButton`
is the one "+ New" in the bar; it opens *What happened?* — never a second
"+" on a page. A `UButton color="primary"` (solid) is the same ink pill;
`color="neutral" variant="outline"` the white page button; `variant="soft"`
on `primary` the data-soft chip.

### `EmptyState`, `SkeletonRows`

```vue
<EmptyState compact icon="i-lucide-receipt" title="No lines this month" description="Payments show here as they come.">
  <UButton label="Add line" color="neutral" variant="outline" />
</EmptyState>
<SkeletonRows :rows="3" avatar lined />
```

### `IconTile`, `QuickGrid`, `QuickList`

`IconTile` (`icon`, `color`, `size` sm/md/lg, `variant` soft/solid): the
area colour as a small soft tile. `useQuickActions` gives `daily` — the four
she uses every day (Add person · Payment in · Expense · New session) — and
`moreGroups`, the rest grouped (People · Sell · Studio · Money); `groups` is
still every choice. `QuickGrid` draws actions as tiles (on a sheet the glyph
over the word; Add person in the data colour): the "+" sheet's top row.
`QuickList` draws groups as rows with soft tiles, two groups across from
`sm`: the lower part of the "+" and Today's More. A new form adds its action
to a group in `useQuickActions.ts` and reads `?add=` via `consumeAdd`.

### Sheets and choices

- `AppSheet` — a form sheet: Cancel (ghost) · title · Done (ink) in the head,
  the form on the page grey. A bottom sheet on a phone, a centred one on a
  desk. `FormSlideover` wraps a `UForm` in it.
- `ActionSheet` — a white platter of choices with icon tiles (destructive in
  red), Cancel apart on a phone.
- `useConfirm()` / `ConfirmDialog` — a small white card, Cancel + the action
  (ink, or red when destructive).
- `SegmentedControl` — a grey track with a white thumb (`sm` in bars).

### Domain pieces (forms share them, never copy them)

The lists every form picks from come from `useLookups()`. `money/AccountPicker`,
`money/PaymentFields`, `money/EntryRows`, `money/LineForm`, `money/CountForm`,
`money/QuickAdd`, `money/Groups`, `money/Breakdown`, `money/Balances`,
`studio/ClientPicker`, `studio/TeamChips`, `studio/Attendance`, `studio/WalkIn`.
A server `warning` is the toast's description; it never blocks the save.

## Page recipes

### A list page (Money, Sessions as a list, People)

1. `AppPage title count` — the crumb says where and how many.
2. `#header`: the period (`‹ December 2026 ›` as two `ax-icon-btn`s around a
   15px semibold label, a "This month" soft chip when away from now), a
   `SegmentedControl`, page buttons on the right.
3. KPI tiles (`.ax-kpis`): 3–5 figures that matter; a tile can filter.
4. One `DataTable` (or `ListSheet`): kinds or states as tabs, filters as
   tools, the search well at the end of the tabs, bands per day / week /
   state, a `#phone-row` for the phone.
5. Detail panels below, in a `grid gap-4 lg:grid-cols-2`.

### A record page (a session, an event, a person)

`AppPage :title="name" back="Events"` → the name (`text-title-2`) and one
line of facts → a fact strip (a white card of 3–4 label/figure cells) → two
columns from `lg` of `ListSection`s: facts as value rows, related things as
rows, actions as tint rows; the destructive action last, alone.

### Today (Home)

`AppPage title="Today" :add="false"` (it mounts `QuickSheets` itself) → the
date small → the greeting (`text-large-title`, the app's only heading) → one
plain line ("3 people coming today · 2 still to pay") → the quick row
(`HomeQuickRow`: Payment in · Expense · New session · More; four tiles on a
phone, white pills on a desk). **Add person** is the page's primary: an
`InkButton` in `#actions` from `lg`, a 52px ink pill fixed in the thumb zone
above the TabBar below `lg` (teleported to the body, no z-index of its own,
so sheets cover it). Then, on a desk in two columns (`1.35fr 1fr`), on a
phone stacked: today's sessions (`HomeTodaySession`: the start time 22px as
the anchor, the program dot and name, team and fill, "Needs N more" in the
alert colour; each person a row — "Paid" green with a check, "Waiting for
payment" in the alert colour, "4,000 RSD to pay" in ink after an alert dot,
"Course" grey; every row opens the session) or "Nothing on today" with the
next session → **Needs you** (`HomeNeedsYou`: a count in an alert-soft badge,
a plain sentence, where it happened; five lines, "Show N more"; hidden when
empty) → the rest of the week (a day column, name, time and state) → money
as one line (`HomeMoneyLine`: the total 24px mono, this month's + / −, "By
account" folds the split open in place). Data: `useToday()`.

### A form sheet

`FormSlideover` / `AppSheet` → `ListSection`s of `FieldRow`s or stacked
`UFormField`s (12px labels) → Done in the head. Inputs are soft (grey wells
that turn white with the accent ring on focus), 16px on a touch screen.

### A calendar

A `ListSheet` with Month / Week tabs, the period in the tools; days as
cells, today ringed in the data colour; a session as a soft tint of its
program's colour with a dot (`StatusDot color`), the fill as a `StatePill`;
below the minimum in the alert colour, full in amber, OK quiet.

`/studio/calendar` has two views in a `SegmentedControl`: **List** (the
week as a `DataTable`, bands per day) and **Month** (the grid of
`CalendarSessionBlock`s on a desk, weeks of `CalendarAgendaRow`s on a
phone). Page buttons: one labelled button, the rest in a "…" menu.

### A session (record page with people)

Name, date and time, team on top → at most one row of tiles (Coming x / max,
Owes only when someone owes) → the people as a `DataTable` (Coming /
Cancelled) → details, team, money below. One primary: **Add person** (ink
pill in `#actions` from `lg`, the thumb-zone pill below `lg`, teleported to
the body, hidden while a sheet is open; an outline button in the empty
state). Each unpaid row: `BookingMarkPaid` — one tap pays into the last
account, its arrow holds the other accounts, "Other amount…" and the row's
menu. Move, Cancel and Delete live in the page's "…" menu, never as
buttons.

## Words

English, short. Title Case for buttons and rows that act ("Add Cost"),
sentence case for everything else. Counts before nouns, singular/plural
right. Money as `formatMoney` (`12,000 RSD`), signs `+` / `−`.

Studio words (one name per thing, the same in a row, a toast and a tile):

- A place someone hasn't paid for: **"Waiting for payment"** (never
  "Pending"); paid part: **"Paid 2,000 of 4,000"**; done: **"Paid"**.
- Fewer people than the minimum: **"Needs 1 more"** (never "Below min" or
  "1 / min 2").
- Putting someone on a session: **"Add person"** (never "Book" or
  "Walk-in"); taking their money: **"Mark paid"**, toast "Ana paid ·
  4,000 RSD into Cash jar".
- A counter at zero is hidden, not shown as "0".

## Don't

- No big page titles, no hero blocks, no gradients, no coloured cards or
  slabs; no border plus shadow on one card.
- No second accent; no colour without a job; no green/red outside money (and
  the alert crimson outside late/destructive).
- No raw hex or Tailwind palette colours (`emerald-500`) in a page; use the
  tokens.
- No hover-only affordances; no target under 44px on a phone; no input under
  16px on a touch screen.
- No second "+" on a page; no footer button rows in sheets.

### Legacy names

Older pages still use the Apple-era names; they are remapped to the Clean
tokens and keep working: `bg-grouped`, `bg-cell`, `text-label*`,
`border-separator`, `bg-fill*`, `text-tint`, `rounded-section`,
`s3t-pressable`, `bg-sys-*`. Prefer the new names when you
touch a page.
