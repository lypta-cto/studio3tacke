/**
 * The figures WbNumber counts up (docs/style.md → Motion): a formatted
 * figure ("74,000 RSD", "+25,000", "22.5%", "€1,650 + 40,000 RSD") split
 * into its numbers and the text around them, so every number can run while
 * the currency, the sign, the grouping and the decimals stay as written.
 *
 * Times ("14:30"), a year alone ("2026") and dates with a month name are
 * not figures: `figureShape` returns null and the text just shows.
 */

export interface FigureNumber {
  value: number
  decimals: number
  /** The thousands separator as written ("," or a space), '' when none */
  group: string
  /** The decimal point as written */
  point: string
}

export interface FigureShape {
  /** The text around the numbers: always one more than `numbers` */
  parts: string[]
  numbers: FigureNumber[]
}

const MONTHS = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i
const NUMBER = /\d{1,3}(?:([,\u00a0\u202f ])\d{3})+(?:\.(\d+))?|\d+(?:([.,])(\d+))?/g

export function figureShape(text: string): FigureShape | null {
  if (!text || text.includes(':') || /^\s*(19|20)\d{2}\s*$/.test(text) || MONTHS.test(text)) {
    return null
  }
  const parts: string[] = []
  const numbers: FigureNumber[] = []
  let last = 0
  for (const match of text.matchAll(NUMBER)) {
    const raw = match[0]
    const at = match.index ?? 0
    parts.push(text.slice(last, at))
    last = at + raw.length
    if (match[1] !== undefined) {
      // Grouped thousands, maybe decimals after a point
      const decimals = match[2]?.length ?? 0
      numbers.push({ value: Number(raw.split(match[1]).join('')), decimals, group: match[1], point: '.' })
    } else {
      const point = match[3] ?? '.'
      const decimals = match[4]?.length ?? 0
      numbers.push({ value: Number(raw.replace(',', '.')), decimals, group: '', point })
    }
  }
  if (!numbers.length || numbers.some(n => !Number.isFinite(n.value))) {
    return null
  }
  parts.push(text.slice(last))
  return { parts, numbers }
}

export function figureValues(shape: FigureShape): number[] {
  return shape.numbers.map(n => n.value)
}

function formatOne(number: FigureNumber, value: number): string {
  const fixed = Math.abs(value).toFixed(number.decimals)
  const [whole = '0', fraction] = fixed.split('.')
  const grouped = number.group ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, number.group) : whole
  return fraction ? `${grouped}${number.point}${fraction}` : grouped
}

/** The figure with each number at `values` (rounded to the target's decimals) */
export function formatFigure(shape: FigureShape, values: number[]): string {
  let out = shape.parts[0] ?? ''
  shape.numbers.forEach((number, index) => {
    out += formatOne(number, values[index] ?? 0) + (shape.parts[index + 1] ?? '')
  })
  return out
}
