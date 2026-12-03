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
