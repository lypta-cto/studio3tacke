# Style — the ledger sheet

The look the owner signed off on in the sibling app (CTO Productivity,
2026-09-15) and asked to keep here: **every list reads like a spreadsheet.**
Same thing in the same column on every row, small badges and pills instead of
sentences, icons where a word adds nothing. Modern, quiet, dense enough for
daily work.

Building block: `SheetCard` (already in `app/components/`). The specimens
worth copying live in `../cto-productivity-app` — `BookkeepingReadiness.vue`
(scoreboard), `StatementState.vue` (state pill), `PriorityBadge.vue`.

## Rows are a grid with one shared template

- Define the column template once per list and pass it to the header row and
  to every data row (`SheetCard :columns` + the same class on rows). Never let
  a row lay itself out with flex — values drift.
- Column widths in rem: badges `3.25–4.5rem`, amounts `7.5rem`, pills
  `4.5rem`, icons `1.75–2.25rem`, the title column `minmax(0,1fr)`.
- Row padding `px-4 sm:px-5 py-2` (dense lists `py-1.5`), `gap-x-3`,
  `divide-y divide-default` between rows, `hover:bg-elevated/60` when the row
  is a link.
- A column-heading row above the list: `text-[10px] font-semibold uppercase
  tracking-wide text-dimmed`, right-aligned over numbers, centred over pills;
  hidden below `sm`.
- On phones the secondary values stack under the title inside the title cell
  (`sm:hidden` twins); the badge and pill columns stay.

## Badges, pills, icons

- **Identity badge** (a number, a time, a short code): `rounded-md bg-elevated
  px-1 py-1 text-center text-xs font-semibold tabular-nums text-highlighted`.
  A missing/gap row uses `ring-1 ring-default` and `text-dimmed` instead of a
  fill.
- **State pill**: fixed width, `h-6 w-full rounded-md text-[11px] font-medium
  tabular-nums`, icon + `done/total`. One colour per question, used everywhere
  that question appears — done emerald (`bg-emerald-500/15 text-emerald-600
  dark:text-emerald-400`, `i-lucide-check`), nothing to do `—` in
  `text-dimmed`.
- **Attention** is amber (`text-warning`, `bg-amber-400/15`), never red,
  unless something is genuinely overdue (`bg-red-500/15 text-red-400`).
- **Status** is an icon with a `title`; the word shows only while something is
  *new* (`label="New"`, `color="info"`, `variant="subtle"`).
- Money: `tabular-nums`, right-aligned, `+` emerald `text-emerald-500`, `−`
  red `text-red-400`, currency after the number, two decimals.

## Cards and headers

- `SheetCard`: one-line header (icon · title · count pill · quiet hint ·
  arrow link on the right), then the heading row, then rows. Empty state is
  one muted sentence, not an illustration.
- Toolbars stay sticky (`sticky -top-4 sm:-top-6` inside the panel, with
  negative margins covering the panel padding) so search and filters never
  scroll away.

## Words

- English everywhere in the UI. Short labels: "Rehearsals 13/18", "5 to cast",
  "1 of 6 scenes ready". Tooltips carry the sentence.
- Counts before nouns; nouns singular/plural handled (`scene`/`scenes`).

## Don'ts

- No text rows of "· 6 scenes · 1/4 cast · 2 missing" — that is what the pills
  replaced.
- No hero blocks, big numbers without context, or charts where a row of
  numbers says the same.
- No status words on every row; no colour without meaning.
