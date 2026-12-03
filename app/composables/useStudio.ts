/**
 * Studio — what Milica offers (programs), when it happens (sessions), who
 * comes (participants: profiles she keeps, never accounts) and who came to
 * what (bookings). The API is `/studio/*` (studio3tacke-backend,
 * `app/api/routes/studio.py`).
 *
 * Times arrive with Belgrade's offset ("2026-12-10T18:00:00+01:00"), so the
 * page reads the wall-clock time straight off the string (`utils/dates.ts`:
 * `timeOf`, `dayOfIso`) and never converts through the browser's zone.
 */

export type ProgramKind = 'workshop' | 'course'
export type SessionStatus = 'planned' | 'done' | 'cancelled'
export type BookingStatus = 'booked' | 'attended' | 'no_show' | 'cancelled'

export interface Program {
  id: string
  name: string
  kind: ProgramKind
  /** Per person: a workshop's price, a course's monthly fee */
  price: number | null
  currency: string
  capacity: number | null
  duration_minutes: number
  description: string | null
  /** A Tailwind palette name ("orange") */
  color: string | null
  archived: boolean
  sort_order: number
  session_count: number
  upcoming_count: number
  last_session: string | null
}

export type ProgramPayload = Partial<Pick<Program,
  'name' | 'kind' | 'price' | 'currency' | 'capacity' | 'duration_minutes' | 'description' | 'color' | 'archived' | 'sort_order'>>

export interface ProgramBrief {
  id: string
  name: string
  kind: ProgramKind
  color: string | null
  price: number | null
  currency: string
}

export interface StudioSession {
  id: string
  program_id: string
  program: ProgramBrief
  /** Shown instead of the program's name: "Lena's 7th birthday" */
  title: string | null
  starts_at: string
  ends_at: string
  /** As set on the session; null is the program's */
  capacity: number | null
  effective_capacity: number | null
  led_by: string | null
  note: string | null
  status: SessionStatus
  /** Places taken: every booking that is not cancelled */
  taken: number
  attended: number
  no_show: number
  paid: number
  /** Attended but not paid */
  unpaid: number
}

export interface Booking {
  id: string
  session_id: string
  participant_id: string
  participant_name: string
  participant_visits: number
  participant_regular: boolean
  status: BookingStatus
  price: number | null
  currency: string
  paid: boolean
  /** The income line in Money the payment became */
  money_entry_id: string | null
  note: string | null
  created_at: string
}

export interface SessionDetail extends StudioSession {
  bookings: Booking[]
}

export interface SessionPayload {
  program_id?: string
  title?: string | null
  starts_at?: string
  ends_at?: string
  /** New sessions: the end is the start plus this (or the program's length) */
  duration_minutes?: number
  capacity?: number | null
  led_by?: string | null
  note?: string | null
  status?: SessionStatus
}

export interface SeriesPayload {
  program_id: string
  starts_at: string
  count: number
  /** 0 = Monday … 6 = Sunday */
  weekdays?: number[]
  every_weeks?: number
  duration_minutes?: number
  capacity?: number | null
  led_by?: string | null
  note?: string | null
  title?: string | null
}

export interface Overview {
  start: string
  end: string
  sessions: StudioSession[]
  session_count: number
  taken: number
  capacity: number
  unpaid: number
}

export interface ParticipantStats {
  visits: number
  bookings: number
  no_shows: number
  upcoming: number
  first_visit: string | null
  last_visit: string | null
  next_session: string | null
  programs: string[]
  paid: { currency: string, amount: number }[]
  regular: boolean
}

export interface Participant {
  id: string
  name: string
  phone: string | null
  email: string | null
  instagram: string | null
  birthday: string | null
  notes: string | null
  tags: string[]
  source: string | null
  archived: boolean
  created_at: string
  stats: ParticipantStats
}

export interface Visit {
  booking_id: string
  session_id: string
  starts_at: string
  program_id: string
  program_name: string
  program_color: string | null
  title: string | null
  session_status: SessionStatus
  status: BookingStatus
  price: number | null
  currency: string
  paid: boolean
  money_entry_id: string | null
}

export interface ParticipantDetail extends Participant {
  history: Visit[]
}

export type ParticipantPayload = Partial<Pick<Participant,
  'name' | 'phone' | 'email' | 'instagram' | 'birthday' | 'notes' | 'tags' | 'source' | 'archived'>>

export interface BookingResult {
  booking: Booking
  /** "Over capacity: 9 people for 8 places" — allowed, but said */
  warning: string | null
  message: string | null
}

/** Three visits make a regular (the API's REGULAR_VISITS) */
export const REGULAR_VISITS = 3

export const PROGRAM_KINDS: { value: ProgramKind, label: string, icon: string }[] = [
  { value: 'workshop', label: 'Workshop', icon: 'i-lucide-hand' },
  { value: 'course', label: 'Course', icon: 'i-lucide-graduation-cap' }
]

export function programKindIcon(kind: ProgramKind) {
  return PROGRAM_KINDS.find(k => k.value === kind)?.icon ?? 'i-lucide-hand'
}

/** One icon and one colour per answer (docs/style.md) */
export const SESSION_STATUSES: Record<SessionStatus, { label: string, icon: string, pill: string }> = {
  planned: { label: 'Planned', icon: 'i-lucide-calendar-clock', pill: 'bg-elevated text-muted' },
  done: { label: 'Done', icon: 'i-lucide-check', pill: 'bg-money-in/14 text-money-in' },
  cancelled: { label: 'Cancelled', icon: 'i-lucide-ban', pill: 'bg-money-out/12 text-money-out' }
}

export const BOOKING_STATUSES: Record<BookingStatus, { label: string, short: string, icon: string, pill: string }> = {
  booked: { label: 'Booked', short: 'Booked', icon: 'i-lucide-circle-dashed', pill: 'bg-elevated text-muted' },
  attended: { label: 'Attended', short: 'Came', icon: 'i-lucide-check', pill: 'bg-money-in/14 text-money-in' },
  no_show: { label: 'No-show', short: 'No-show', icon: 'i-lucide-user-x', pill: 'bg-sys-orange/16 text-warning' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', icon: 'i-lucide-x', pill: 'bg-money-out/12 text-money-out' }
}

/**
 * The palette a program can wear. The keys are what the API stores (Tailwind
 * palette names); each is drawn as the nearest Apple system colour
 * (docs/style.md). Written out in full so Tailwind sees every class: the
 * fill (dot, icon tile), the left edge, and the text tint.
 */
export const PROGRAM_COLORS: Record<string, { dot: string, edge: string, text: string }> = {
  orange: { dot: 'bg-sys-orange', edge: 'border-l-sys-orange', text: 'text-sys-orange' },
  amber: { dot: 'bg-sys-yellow', edge: 'border-l-sys-yellow', text: 'text-sys-yellow' },
  lime: { dot: 'bg-sys-green', edge: 'border-l-sys-green', text: 'text-sys-green' },
  emerald: { dot: 'bg-sys-mint', edge: 'border-l-sys-mint', text: 'text-sys-mint' },
  teal: { dot: 'bg-sys-teal', edge: 'border-l-sys-teal', text: 'text-sys-teal' },
  sky: { dot: 'bg-sys-cyan', edge: 'border-l-sys-cyan', text: 'text-sys-cyan' },
  indigo: { dot: 'bg-sys-indigo', edge: 'border-l-sys-indigo', text: 'text-sys-indigo' },
  violet: { dot: 'bg-sys-purple', edge: 'border-l-sys-purple', text: 'text-sys-purple' },
  pink: { dot: 'bg-sys-pink', edge: 'border-l-sys-pink', text: 'text-sys-pink' },
  rose: { dot: 'bg-sys-red', edge: 'border-l-sys-red', text: 'text-sys-red' },
  stone: { dot: 'bg-sys-brown', edge: 'border-l-sys-brown', text: 'text-sys-brown' }
}

export function programColor(color: string | null | undefined) {
  return PROGRAM_COLORS[color ?? ''] ?? { dot: 'bg-sys-gray', edge: 'border-l-sys-gray', text: 'text-sys-gray' }
}

/** "5/8" — or "5" when there is no capacity */
export function fillLabel(session: Pick<StudioSession, 'taken' | 'effective_capacity'>) {
  return session.effective_capacity ? `${session.taken}/${session.effective_capacity}` : String(session.taken)
}

/** Full is orange (attention), over is red, nobody yet is a ring */
export function fillTone(session: Pick<StudioSession, 'taken' | 'effective_capacity'>): 'empty' | 'neutral' | 'attention' | 'overdue' {
  if (!session.taken) {
    return 'empty'
  }
  if (session.effective_capacity && session.taken > session.effective_capacity) {
    return 'overdue'
  }
  if (session.effective_capacity && session.taken === session.effective_capacity) {
    return 'attention'
  }
  return 'neutral'
}

export function sessionName(session: { title: string | null, program: { name: string } }) {
  return session.title || session.program.name
}

export function useStudio() {
  const api = useApi()

  return {
    programs: () => api.get<Program[]>('/studio/programs'),
    addProgram: (body: ProgramPayload) => api.post<Program>('/studio/programs', body),
    updateProgram: (id: string, body: ProgramPayload) => api.patch<Program>(`/studio/programs/${id}`, body),
    removeProgram: (id: string) => api.del(`/studio/programs/${id}`),

    overview: (from: string, to: string) => api.get<Overview>('/studio/overview', { query: { from, to } }),
    sessions: (query: { from?: string, to?: string, program_id?: string, status?: SessionStatus }) =>
      api.get<StudioSession[]>('/studio/sessions', { query }),
    session: (id: string) => api.get<SessionDetail>(`/studio/sessions/${id}`),
    addSession: (body: SessionPayload) => api.post<StudioSession>('/studio/sessions', body as Record<string, unknown>),
    addSeries: (body: SeriesPayload) => api.post<StudioSession[]>('/studio/sessions/series', body as unknown as Record<string, unknown>),
    updateSession: (id: string, body: SessionPayload) => api.patch<SessionDetail>(`/studio/sessions/${id}`, body as Record<string, unknown>),
    removeSession: (id: string) => api.del(`/studio/sessions/${id}`),
    markAllAttended: (id: string) => api.post<{ session: SessionDetail, changed: number }>(`/studio/sessions/${id}/attended`),

    book: (sessionId: string, body: { participant_id?: string, name?: string, phone?: string, status?: BookingStatus }) =>
      api.post<BookingResult>(`/studio/sessions/${sessionId}/bookings`, body),
    updateBooking: (id: string, body: { status?: BookingStatus, price?: number | null, note?: string | null }) =>
      api.patch<BookingResult>(`/studio/bookings/${id}`, body),
    removeBooking: (id: string) => api.del(`/studio/bookings/${id}`),
    pay: (id: string, body: { amount?: number, account_id?: string, date?: string, record?: boolean } = {}) =>
      api.post<BookingResult>(`/studio/bookings/${id}/pay`, body),
    unpay: (id: string) => api.del<BookingResult>(`/studio/bookings/${id}/pay`),

    participants: (query: { q?: string, sort?: 'last_visit' | 'visits' | 'name', include_archived?: boolean } = {}) =>
      api.get<Participant[]>('/studio/participants', { query }),
    participant: (id: string) => api.get<ParticipantDetail>(`/studio/participants/${id}`),
    addParticipant: (body: ParticipantPayload) => api.post<Participant>('/studio/participants', body),
    updateParticipant: (id: string, body: ParticipantPayload) => api.patch<ParticipantDetail>(`/studio/participants/${id}`, body),
    removeParticipant: (id: string) => api.del(`/studio/participants/${id}`),

    leaders: () => api.get<string[]>('/studio/leaders'),
    tags: () => api.get<string[]>('/studio/tags')
  }
}
