/** The currencies the studio's money is kept in (from Positive Vibes) */
export const CURRENCIES = ['RSD', 'EUR']

/**
 * Money, the way the ledger wants it (docs/style.md): grouped thousands, no
 * decimals unless the amount has them (at most two), currency after the
 * number — "12,000 RSD", "49.9 EUR". The one money formatter in the app.
 */
export function formatMoney(amount: number, currency: string) {
  return `${formatNumber(amount)} ${currency}`
}

/** The number alone, where a heading already names the currency: "12,000" */
export function formatNumber(amount: number) {
  return new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: 0,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2
  }).format(amount)
}

/** "+8,000 RSD" / "−3,100 RSD" — a movement with its direction spelled out; no currency, "+8,000" */
export function formatSigned(amount: number, currency?: string) {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : ''
  const number = formatNumber(Math.abs(amount))
  return currency ? `${sign}${number} ${currency}` : `${sign}${number}`
}

/**
 * What a money field holds, as a number: empty is null, a comma is a decimal
 * point ("12,50"), spaces and thousand dots in "12.000" are not, anything that
 * is not a number is null too. The one parser behind every amount field.
 */
export function parseAmount(value: string | number | null | undefined): number | null {
  let text = String(value ?? '').trim().replace(/\s/g, '')
  if (text === '') {
    return null
  }
  // "12.000" or "1.250.000" — dots grouping thousands, the way she writes them
  if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, '')
  }
  const number = Number(text.replace(',', '.'))
  return Number.isFinite(number) ? number : null
}

/**
 * The quick-add amount, read the way her notes are written: "+8000" is
 * money in, "-3100" money out, "40e" or "40€" is in euros, "8k" is 8000.
 */
export function parseQuickAmount(value: string): {
  amount: number | null
  sign: '+' | '-' | null
  currency: string | null
} {
  let text = value.trim().toLowerCase().replace(/\s/g, '')
  let sign: '+' | '-' | null = null
  let currency: string | null = null

  if (text.startsWith('+') || text.startsWith('-') || text.startsWith('−')) {
    sign = text.startsWith('+') ? '+' : '-'
    text = text.slice(1)
  }
  const euro = text.match(/^(.*?)(e|€|eur)$/)
  if (euro) {
    currency = 'EUR'
    text = euro[1]!
  } else if (text.endsWith('rsd') || text.endsWith('din')) {
    currency = 'RSD'
    text = text.slice(0, -3)
  }
  let multiplier = 1
  if (text.endsWith('k')) {
    multiplier = 1000
    text = text.slice(0, -1)
  }
  const amount = parseAmount(text)
  return {
    amount: amount === null ? null : Math.round(amount * multiplier * 100) / 100,
    sign,
    currency
  }
}

/** A number as a text input holds it; nothing stays empty */
export function numberInput(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

/** 0.273 → "27%"; anything above zero shows at least "<1%" */
export function formatShare(share: number) {
  if (share > 0 && share < 0.005) {
    return '<1%'
  }
  return `${Math.round(share * 100)}%`
}
