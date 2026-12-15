/**
 * The weekly schedule, the calendar and booking confirmation (v2-spec §4, §5
 * and "Booking and confirmation"; the API's `docs/api-v1.md` → v2).
 *
 * - **Slots** (`/studio/schedule`): the week as Milica sets it once in
 *   Settings — "Sreda 18–20 workshop, 2–6 people, Milica + Tijana". Every
 *   field but the weekday is optional. `generate` makes the sessions of a
 *   date range from them (idempotent; `dry_run` says what it would do).
 *   Editing a slot carries what changed to its sessions ahead (`SlotSaved`:
 *   how many were updated); switching it off or deleting it removes the
 *   ones nobody booked.
 * - **Calendar** (`/studio/calendar?month=`): the month's sessions with how
 *   full each is and its state (below min / ok / full / cancelled), and the
 *   month's summary (sessions, seats = Σ max, booked, free, below min).
 * - **Free slots** (`/studio/calendar/free-slots`): the same, as a message in
 *   Serbian for the group chat ("Sreda 17.12. 18–20h — radionica, 3 slobodna
 *   mesta").
 * - **Confirmation**: a booking of someone new is `pending` ("čeka uplatu")
 *   until it is paid or confirmed by hand (`confirmBooking`).
 * - **Workspace settings**: the payment instructions copied into a message.
 */
import type { Booking, BookingResult, ProgramKind, StudioSession, TeamBrief } from '~/composables/useStudio'
import type { StatusTone } from '~/components/StatusDot.vue'

// --- The weekly schedule ----------------------------------------------------------

export interface SlotProgram {
  id: string
  name: string
  kind: ProgramKind
  color: string | null
  price: number | null
  child_price: number | null
  currency: string
  duration_minutes: number
  capacity: number | null
  archived: boolean
}

export interface ScheduleSlot {
  id: string
  /** 0 Monday … 6 Sunday */
  weekday: number
  /** "18:00", Belgrade's wall clock, or null */
  start_time: string | null
  end_time: string | null
  /** "Subota 1" */
  label: string | null
  program_id: string | null
  program: SlotProgram | null
  min_people: number | null
  max_people: number | null
  /** The slot's own; null: the program's */
  adult_price: number | null
  child_price: number | null
  effective_adult_price: number | null
  effective_child_price: number | null
  team_ids: string[]
  team: TeamBrief[]
  active: boolean
  sort_order: number
  /** Generated from it, ahead, not cancelled */
  upcoming_sessions: number
  created_at: string
}

/** What a slot's change did to its sessions ahead (not cancelled) */
export interface SessionsTouched {
  /** Took the slot's new time, program, min, max, prices or team */
  updated_sessions: number
  /** Changed by hand before: kept their own value of a field the slot changed */
  kept_own_sessions: number
  /** Deleted with the slot switched off, moved to another day or deleted — nobody booked them */
  removed_sessions: number
  /** Booked (or with money on them): stayed */
  kept_sessions: number
}

/** The answer to a slot's PATCH */
export type SlotSaved = ScheduleSlot & SessionsTouched

export interface SlotDeleted extends SessionsTouched {
  message: string
}

export interface SlotPayload {
  weekday?: number
  start_time?: string | null
  end_time?: string | null
  label?: string | null
  program_id?: string | null
  min_people?: number | null
  max_people?: number | null
  adult_price?: number | null
  child_price?: number | null
  team_ids?: string[]
  active?: boolean
  sort_order?: number
}

export type GenerateOutcome = 'created' | 'would_create' | 'skipped'

export interface GenerateItem {
  slot_id: string
  slot_label: string | null
  date: string
  outcome: GenerateOutcome
  /** "already there", "no program", "no start time", … */
  reason: string | null
  session_id: string | null
  starts_at: string | null
  ends_at: string | null
  program_id: string | null
}

export interface GenerateResult {
  start: string
  end: string
  dry_run: boolean
  created: StudioSession[]
  items: GenerateItem[]
  created_count: number
  skipped_count: number
}

// --- The calendar ------------------------------------------------------------------

export type SessionState = 'below_min' | 'ok' | 'full' | 'cancelled'

export interface CalendarSession {
  id: string
  starts_at: string
  ends_at: string | null
  title: string | null
  program: { id: string, name: string, kind: ProgramKind, event_type: string | null, color: string | null }
  kind: ProgramKind
  slot_label: string | null
  schedule_slot_id: string | null
  team: TeamBrief[]
  status: 'planned' | 'done' | 'cancelled'
  adults: number
  children: number
  taken: number
  pending: number
  pending_seats: number
  booking_count: number
  min_people: number | null
  effective_min: number
  max_people: number | null
  /** Null when there is no max */
  free: number | null
  state: SessionState
}

export interface CalendarKindSummary {
  kind: ProgramKind
  sessions: number
  seats: number
  booked: number
  free: number
  below_min: number
}

export interface CalendarSummary {
  sessions: number
  /** Σ max */
  seats: number
  booked: number
  pending_seats: number
  free: number
  below_min: number
  full: number
  by_kind: CalendarKindSummary[]
}

export interface CalendarMonth {
  start: string
  end: string
  sessions: CalendarSession[]
  summary: CalendarSummary
}

export interface FreeSlots {
  start: string
  end: string
  text: string
  lines: string[]
  count: number
}

// --- Workspace settings ------------------------------------------------------------

export interface WorkspaceSettings {
  name: string
  tagline: string | null
  payment_instructions: string | null
}

// --- Labels ------------------------------------------------------------------------

export const WEEKDAYS: { value: number, label: string, short: string }[] = [
  { value: 0, label: 'Monday', short: 'Mon' },
  { value: 1, label: 'Tuesday', short: 'Tue' },
  { value: 2, label: 'Wednesday', short: 'Wed' },
  { value: 3, label: 'Thursday', short: 'Thu' },
  { value: 4, label: 'Friday', short: 'Fri' },
  { value: 5, label: 'Saturday', short: 'Sat' },
  { value: 6, label: 'Sunday', short: 'Sun' }
]

export function weekdayName(index: number) {
  return WEEKDAYS[index]?.label ?? '—'
}

/** "18:00–20:00", "18:00", or null */
export function slotTime(slot: Pick<ScheduleSlot, 'start_time' | 'end_time'>) {
  if (!slot.start_time) {
    return null
  }
  return slot.end_time ? `${slot.start_time}–${slot.end_time}` : slot.start_time
}

/** "2–6 people", "up to 6", "at least 2" */
export function peopleRange(min: number | null | undefined, max: number | null | undefined) {
  if (min && max) {
    return `${min}–${max} people`
  }
  if (max) {
    return `up to ${max}`
  }
  if (min) {
    return `at least ${min}`
  }
  return null
}

/** Below the minimum is worth acting on only this close: today and the 6 days after */
export const SOON_DAYS = 7

/** The session starts today or within the next `SOON_DAYS` days (Belgrade's) */
export function isSoon(startsAt: string | null | undefined) {
  if (!startsAt) {
    return false
  }
  const day = dayOfIso(startsAt)
  const today = todayIso()
  return day >= today && day < addDays(today, SOON_DAYS)
}

/**
 * Below its minimum **and** within the next 7 days — the only time the alert
 * colour shows. Further out an empty session is just open ("6 free").
 */
export function needsPeople(session: { state?: SessionState, starts_at?: string | null, status?: string }) {
  return session.state === 'below_min' && session.status !== 'cancelled' && isSoon(session.starts_at)
}

/** The state as it is shown: below the minimum further out than 7 days reads as open ("ok") */
export function shownState(session: { state?: SessionState, starts_at?: string | null, status?: string }): SessionState | undefined {
  return session.state === 'below_min' && !needsPeople(session) ? 'ok' : session.state
}

/** How many more people a session needs to run (at least 1 when it is below its minimum) */
export function needsMore(session: { taken: number, effective_min?: number, min_people?: number | null }) {
  return Math.max(1, (session.effective_min ?? session.min_people ?? 1) - session.taken)
}

/** "Needs 1 more", "Needs 2 more" — said instead of "Below" (docs/style.md → Words) */
export function needsMoreLabel(session: { taken: number, effective_min?: number, min_people?: number | null }) {
  return `Needs ${needsMore(session)} more`
}

/**
 * How a session's fill reads: "Needs 1 more" (alert, within 7 days), "Full"
 * (amber), "4 / 6" or "6 free" (quiet). A session below its minimum further
 * out reads like any open one.
 */
export function stateOf(session: {
  state?: SessionState
  starts_at?: string | null
  status?: string
  taken: number
  effective_min?: number
  max_people?: number | null
  effective_capacity?: number | null
  min_people?: number | null
}): { tone: StatusTone, label: string, short: string, title: string } {
  const max = session.max_people ?? session.effective_capacity ?? null
  const min = session.effective_min ?? session.min_people ?? 1
  const fill = max ? `${session.taken} / ${max}` : String(session.taken)
  switch (session.state) {
    case 'cancelled':
      return { tone: 'quiet', label: 'Cancelled', short: 'Cancelled', title: 'Cancelled' }
    case 'below_min':
      if (!needsPeople(session)) {
        const open = max ? (session.taken ? fill : `${max} free`) : `${session.taken} booked`
        return { tone: 'quiet', label: open, short: open, title: `${session.taken} booked — it runs from ${min}` }
      }
      return {
        tone: 'alert',
        label: needsMoreLabel(session),
        short: needsMoreLabel(session),
        title: `${session.taken} booked — it runs from ${min}`
      }
    case 'full':
      return { tone: 'progress', label: `Full · ${fill}`, short: 'Full', title: `Full: ${fill}` }
    default:
      return { tone: 'quiet', label: fill, short: fill, title: max ? `${session.taken} of ${max} places taken` : `${session.taken} booked, no limit` }
  }
}

const DAY_NAMES = [
  ['ponedeljak', 'monday'],
  ['utorak', 'tuesday'],
  ['sreda', 'wednesday'],
  ['cetvrtak', 'četvrtak', 'thursday'],
  ['petak', 'friday'],
  ['subota', 'saturday'],
  ['nedelja', 'sunday']
]

/**
 * The slot's label as a small tag next to the session's name — only when it
 * says more than the day ("Subota 1"); "Sreda" on a Wednesday is left out.
 */
export function slotTag(label: string | null | undefined, startsAt: string | null | undefined) {
  const text = label?.trim()
  if (!text) {
    return null
  }
  if (!startsAt) {
    return text
  }
  const names = DAY_NAMES[weekdayIndex(dayOfIso(startsAt))] ?? []
  return names.includes(text.toLowerCase()) ? null : text
}

/** "Saved · 4 upcoming sessions updated" and what else a slot's change did, for its toast */
export function touchedToast(result: SessionsTouched, done: string) {
  const sessions = (n: number) => `${n} upcoming ${n === 1 ? 'session' : 'sessions'}`
  const title = [
    done,
    result.updated_sessions ? `${sessions(result.updated_sessions)} updated` : null,
    result.removed_sessions ? `${sessions(result.removed_sessions)} removed` : null
  ].filter(Boolean).join(' · ')
  const description = [
    result.kept_sessions ? `${result.kept_sessions} ${result.kept_sessions === 1 ? 'session' : 'sessions'} with bookings kept` : null,
    result.kept_own_sessions ? `${result.kept_own_sessions} changed by hand kept ${result.kept_own_sessions === 1 ? 'its' : 'their'} own` : null
  ].filter(Boolean).join(' · ')
  return { title, description: description || undefined }
}

/** The occupancy as a fraction 0–1 for the tiny bar (null: no max) */
export function fillRatio(taken: number, max: number | null | undefined) {
  return max ? Math.min(1, taken / max) : null
}

/** A new guest's booking "waiting for payment" (the API's `pending`): it holds the seat until paid or confirmed */
export function isPending(booking: Pick<Booking, 'confirmation' | 'status'>) {
  return booking.confirmation === 'pending' && booking.status !== 'cancelled'
}

/**
 * The payment instructions with the booking's figures filled in. The text
 * is hers (Settings); `{amount}` / `{iznos}`, `{name}` / `{ime}` and
 * `{session}` / `{termin}` are replaced. With no `{amount}` in it, the
 * amount is added as its own line ("Iznos: 4.000 RSD").
 */
export function paymentMessage(instructions: string, fill: { amount: number | null, currency: string, name: string, session: string }) {
  const amount = fill.amount === null ? '' : `${new Intl.NumberFormat('sr-RS').format(fill.amount)} ${fill.currency}`
  const hasAmount = /\{(amount|iznos)\}/i.test(instructions)
  let text = instructions
    .replace(/\{(amount|iznos)\}/gi, amount)
    .replace(/\{(name|ime)\}/gi, fill.name)
    .replace(/\{(session|termin)\}/gi, fill.session)
  if (!hasAmount && amount) {
    text = `${text.trimEnd()}\n\nIznos: ${amount}`
  }
  return text
}

/** "Sreda 17.12. u 18h" — a session as the guest reads it, in Serbian */
export function sessionForMessage(startsAt: string | null | undefined) {
  if (!startsAt) {
    return ''
  }
  const day = dayOfIso(startsAt)
  const days = ['Ponedeljak', 'Utorak', 'Sreda', 'Četvrtak', 'Petak', 'Subota', 'Nedelja']
  const [, month, date] = day.split('-')
  const time = timeOf(startsAt)
  return `${days[weekdayIndex(day)]} ${Number(date)}.${Number(month)}. u ${time.endsWith(':00') ? time.slice(0, 2) : time}h`
}

/** Copies text; true when it worked */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Old Safari, an insecure origin: the hidden textarea way
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

export function useSchedule() {
  const api = useApi()
  const body = (value: object) => value as Record<string, unknown>

  return {
    slots: (includeInactive = true) => api.get<ScheduleSlot[]>('/studio/schedule', { query: { include_inactive: includeInactive } }),
    addSlot: (payload: SlotPayload) => api.post<ScheduleSlot>('/studio/schedule', body(payload)),
    updateSlot: (id: string, payload: SlotPayload) => api.patch<SlotSaved>(`/studio/schedule/${id}`, body(payload)),
    removeSlot: (id: string) => api.del<SlotDeleted>(`/studio/schedule/${id}`),
    generate: (payload: { from: string, to: string, slot_ids?: string[] | null, dry_run?: boolean }) =>
      api.post<GenerateResult>('/studio/schedule/generate', body(payload)),

    calendar: (query: { month?: string, from?: string, to?: string, kind?: ProgramKind }) =>
      api.get<CalendarMonth>('/studio/calendar', { query }),
    freeSlots: (query: { month?: string, from?: string, to?: string, kind?: ProgramKind }) =>
      api.get<FreeSlots>('/studio/calendar/free-slots', { query }),

    confirmBooking: (id: string) => api.post<BookingResult>(`/studio/bookings/${id}/confirm`),
    unconfirmBooking: (id: string) => api.patch<BookingResult>(`/studio/bookings/${id}`, { confirmation: 'pending' }),

    settings: () => api.get<WorkspaceSettings>('/workspace/settings'),
    updateSettings: (payload: Partial<WorkspaceSettings>) => api.patch<WorkspaceSettings>('/workspace/settings', body(payload))
  }
}
