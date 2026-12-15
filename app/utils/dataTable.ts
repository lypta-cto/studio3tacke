/**
 * The shapes the sheet (`components/DataTable.vue`) is described with —
 * from the Lypta Clean kit (vue/dataTable.ts). docs/style.md → The sheet.
 */

export interface DtColumn<T> {
  key: string
  /** The caption over the column; empty for a column of buttons */
  label: string
  /** Width in px; a `flex` column grows from it */
  width: number
  /** Narrowest it can be dragged to (default 60) */
  min?: number
  /** Takes what the sheet has left over */
  flex?: boolean
  /** Can't be moved or switched off (the name, the buttons) */
  locked?: boolean
  /** Stays on the left while the sheet scrolls sideways (the first locked column) */
  freeze?: boolean
  /** Stays on the right while the sheet scrolls sideways (the buttons) */
  end?: boolean
  /** Off until someone switches it on in Columns */
  off?: boolean
  align?: 'left' | 'right'
  /** What it sorts by; no `sort`, no sorting */
  sort?: (row: T) => string | number | null
  /** The first click sorts this way (dates and amounts: `desc`) */
  first?: 'asc' | 'desc'
  /** The cell as plain text, when no `#cell-<key>` slot draws it */
  text?: (row: T) => string
  /** The cell in an export (default: `text`) */
  csv?: (row: T) => string
  /** Said on hover over the caption */
  hint?: string
}

export interface DtTab {
  key: string
  label: string
  /** The count in grey after the label */
  n?: number | null
  /** A dot before the label in an area colour (a period's state, a kind) */
  dot?: string
  /** A hairline before it: the quieter tabs that follow */
  sep?: boolean
}

export interface DtGroup<T> {
  key: string
  /** In the Group by menu: "Client" */
  label: string
  icon: string
  /** Which band a row falls in */
  by: (row: T) => string
  /** The bands' order, ascending (default: as the rows first meet them) */
  rank?: (key: string, rows: T[]) => number | string
}

/** A figure in the totals chip; it follows the filters */
export interface DtTotal {
  value: string
  icon?: string
  title?: string
  strong?: boolean
}

export interface DtSort {
  key: string
  dir: 'asc' | 'desc'
}

/** A band of rows when the table is grouped */
export interface DtBand<T> {
  key: string
  rows: T[]
}
