/**
 * The system colours an icon tile can wear (docs/style.md → IconTile). Each
 * maps to a literal class so Tailwind sees it; `tint` is the studio's
 * terracotta. Pick by meaning, the way iOS Settings does: money green,
 * people blue, calendar red, set-up gray.
 */
export type IconTileColor = 'red' | 'orange' | 'yellow' | 'green' | 'mint' | 'teal' | 'cyan' | 'blue'
  | 'indigo' | 'purple' | 'pink' | 'brown' | 'gray' | 'tint'

export const ICON_TILE_BG: Record<IconTileColor, string> = {
  red: 'bg-sys-red',
  orange: 'bg-sys-orange',
  yellow: 'bg-sys-yellow',
  green: 'bg-sys-green',
  mint: 'bg-sys-mint',
  teal: 'bg-sys-teal',
  cyan: 'bg-sys-cyan',
  blue: 'bg-sys-blue',
  indigo: 'bg-sys-indigo',
  purple: 'bg-sys-purple',
  pink: 'bg-sys-pink',
  brown: 'bg-sys-brown',
  gray: 'bg-sys-gray',
  tint: 'bg-sys-tint'
}

/** The same colours as text, for a glyph without a tile */
export const ICON_TILE_TEXT: Record<IconTileColor, string> = {
  red: 'text-sys-red',
  orange: 'text-sys-orange',
  yellow: 'text-sys-yellow',
  green: 'text-sys-green',
  mint: 'text-sys-mint',
  teal: 'text-sys-teal',
  cyan: 'text-sys-cyan',
  blue: 'text-sys-blue',
  indigo: 'text-sys-indigo',
  purple: 'text-sys-purple',
  pink: 'text-sys-pink',
  brown: 'text-sys-brown',
  gray: 'text-sys-gray',
  tint: 'text-tint'
}

/**
 * A program's / category's Tailwind palette name ("emerald", "sky") to the
 * nearest system colour, so data-driven colours sit in the same family.
 */
export function tileColorOf(name: string | null | undefined): IconTileColor {
  // Same mapping as useStudio's PROGRAM_COLORS, so a program wears one colour everywhere
  const map: Record<string, IconTileColor> = {
    red: 'red', rose: 'red', pink: 'pink', fuchsia: 'purple', purple: 'purple', violet: 'purple',
    indigo: 'indigo', blue: 'blue', sky: 'cyan', cyan: 'cyan', teal: 'teal', emerald: 'mint',
    green: 'green', lime: 'green', yellow: 'yellow', amber: 'yellow', orange: 'orange',
    stone: 'brown', brown: 'brown', gray: 'gray', neutral: 'gray', slate: 'gray', zinc: 'gray'
  }
  return map[name ?? ''] ?? 'gray'
}

/**
 * The soft tile (docs/style.md → Colour): the colour at 14 % under a glyph in
 * the colour itself, 22 % at night. Clean's "colour never shouts", the
 * studio's "colour where it means something". IconTile, QuickGrid, KpiTile.
 */
export const ICON_TILE_SOFT: Record<IconTileColor, string> = {
  red: 'bg-sys-red/14 text-sys-red dark:bg-sys-red/22',
  orange: 'bg-sys-orange/14 text-sys-orange dark:bg-sys-orange/22',
  yellow: 'bg-sys-yellow/18 text-[color-mix(in_oklab,var(--s3t-sys-yellow)_80%,#000)] dark:bg-sys-yellow/22 dark:text-sys-yellow',
  green: 'bg-sys-green/14 text-sys-green dark:bg-sys-green/22',
  mint: 'bg-sys-mint/14 text-sys-mint dark:bg-sys-mint/22',
  teal: 'bg-sys-teal/14 text-sys-teal dark:bg-sys-teal/22',
  cyan: 'bg-sys-cyan/14 text-sys-cyan dark:bg-sys-cyan/22',
  blue: 'bg-sys-blue/14 text-sys-blue dark:bg-sys-blue/22',
  indigo: 'bg-sys-indigo/14 text-sys-indigo dark:bg-sys-indigo/22',
  purple: 'bg-sys-purple/14 text-sys-purple dark:bg-sys-purple/22',
  pink: 'bg-sys-pink/14 text-sys-pink dark:bg-sys-pink/22',
  brown: 'bg-sys-brown/16 text-sys-brown dark:bg-sys-brown/24',
  gray: 'bg-sys-gray/14 text-sys-gray dark:bg-sys-gray/22',
  tint: 'bg-data-soft text-data-ink'
}

/** The colour as a CSS value, for a dot or a `--tone` (`<span class="ax-dot" :style="{ '--tone': toneVar('red') }">`) */
export function toneVar(color: IconTileColor | null | undefined): string {
  return color === 'tint' ? 'var(--s3t-tint)' : `var(--s3t-sys-${color ?? 'gray'})`
}
