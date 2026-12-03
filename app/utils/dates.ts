/**
 * Dates as the ledger shows them. The API speaks ISO: a day is "2026-11-20",
 * a month is "2026-11". The studio is in Belgrade, so "today" is Belgrade's.
 */

const STUDIO_TZ = 'Europe/Belgrade'

/** Today in Belgrade, as the API writes a day */
export function todayIso(): string {
  // en-CA formats a date as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: STUDIO_TZ }).format(new Date())
}

/** This month in Belgrade: "2026-12" */
export function thisMonth(): string {
  return todayIso().slice(0, 7)
}

/** "2026-11" moved by a number of months */
export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split('-').map(Number) as [number, number]
  const index = year * 12 + (number - 1) + by
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** "November 2026" */
export function monthLabel(month: string, style: 'long' | 'short' = 'long'): string {
  return new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', {
    month: style,
    ...(style === 'long' ? { year: 'numeric' } : {})
  })
}

/** "20 Nov" — the year only when it is not this one */
export function shortDate(value: string | null): string | null {
  if (!value) {
    return null
  }
  const date = new Date(`${value.slice(0, 10)}T00:00:00`)
  const sameYear = date.getFullYear() === Number(todayIso().slice(0, 4))
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: '2-digit' })
  })
}

/** "12 Apr 2027" */
export function longDate(value: string | null): string | null {
  if (!value) {
    return null
  }
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}

/** The day of the month alone, for the ledger's date badge: "20" */
export function dayOf(value: string): string {
  return String(Number(value.slice(8, 10)))
}

/** "Fri" */
export function weekdayOf(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })
}
