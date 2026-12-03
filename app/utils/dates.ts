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

// --- Times of day: Studio's sessions --------------------------------------------
//
// The API sends a session's times with Belgrade's offset
// ("2026-12-10T18:00:00+01:00"), so the wall-clock day and time are read off
// the string itself — never through `new Date()`, which would move them into
// the browser's zone.

/** "2026-12-10T18:00:00+01:00" → "18:00" */
export function timeOf(value: string | null | undefined): string {
  return value ? value.slice(11, 16) : ''
}

/** "2026-12-10T18:00:00+01:00" → "2026-12-10" */
export function dayOfIso(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : ''
}

/** A Belgrade day and time as the API reads them (no offset: Belgrade's) */
export function localDateTime(day: string, time: string): string {
  return `${day}T${time}:00`
}

/** "2026-12-10" moved by a number of days */
export function addDays(day: string, by: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + by)
  return date.toISOString().slice(0, 10)
}

/** The Monday of the week the day is in */
export function weekStart(day: string): string {
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
  return addDays(day, -weekday)
}

/** 0 = Monday … 6 = Sunday, as the API counts weekdays */
export function weekdayIndex(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
}

/** "Monday" */
export function weekdayLong(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })
}

/** "Today", "Tomorrow", "Yesterday" — or null */
export function relativeDay(day: string): string | null {
  const today = todayIso()
  if (day === today) {
    return 'Today'
  }
  if (day === addDays(today, 1)) {
    return 'Tomorrow'
  }
  if (day === addDays(today, -1)) {
    return 'Yesterday'
  }
  return null
}

/** Whole days from the day to today in Belgrade (positive in the past) */
export function daysSince(day: string): number {
  const ms = new Date(`${todayIso()}T00:00:00Z`).getTime() - new Date(`${day}T00:00:00Z`).getTime()
  return Math.round(ms / 86_400_000)
}

/** 150 → "2h 30m", 120 → "2h", 45 → "45m" */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours}h` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ') || '0m'
}

/** "8 Dec – 14 Dec 2026" — a week's range for the agenda's heading */
export function rangeLabel(start: string, end: string): string {
  const from = new Date(`${start}T00:00:00`)
  const to = new Date(`${end}T00:00:00`)
  const sameMonth = from.getMonth() === to.getMonth()
  const first = from.toLocaleDateString('en-GB', { day: 'numeric', ...(sameMonth ? {} : { month: 'short' }) })
  const last = to.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return `${first} – ${last}`
}
