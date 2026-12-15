/**
 * Studio — what Milica offers (programs), when it happens (sessions), who
 * comes and pays (clients: people and companies, profiles she keeps), the
 * group bookings on a session, course blocks, events and the payments that
 * hang off them. The API is `/studio/*` (studio3tacke-backend,
 * `docs/api-v1.md`).
 *
 * Times arrive with Belgrade's offset ("2026-12-10T18:00:00+01:00"), so the
 * page reads the wall-clock time straight off the string (`utils/dates.ts`:
 * `timeOf`, `dayOfIso`) and never converts through the browser's zone.
 */
import type { IconTileColor } from '~/utils/colors'
import type { EntryKind } from '~/composables/useMoney'
import type { ClientV2Fields, ClientV2Payload, CompanyPerson } from '~/composables/useMembers'

export type ProgramKind = 'workshop' | 'course' | 'event' | 'service'
export type EventType = 'birthday' | 'team_building' | 'other'
export type SessionStatus = 'planned' | 'done' | 'cancelled'
export type BookingStatus = 'booked' | 'attended' | 'no_show' | 'cancelled'
export type ClientKind = 'person' | 'company'
export type Channel = 'instagram' | 'website' | 'recommendation' | 'walk_in' | 'other'
/** `no_price`: nothing agreed yet, whatever came in (an event's advance) */
export type PaymentStatus = 'unpaid' | 'partly_paid' | 'paid' | 'no_price'
export type EnrollmentStatus = 'active' | 'finished' | 'cancelled'

export interface CurrencyAmount {
  currency: string
  amount: number
}

// --- Money hanging off studio things ---------------------------------------------

/** A payment taken with the thing it pays for; `{}` = in full, cash jar, today */
export interface PaymentIn {
  amount?: number
  account_id?: string
  date?: string
  category_id?: string
  note?: string | null
  needs_invoice?: boolean
}

export interface RefundIn {
  amount: number
  account_id?: string
  date?: string
  note?: string | null
}

/** A Money line as a studio thing lists it */
export interface EntryBrief {
  id: string
  date: string
  kind: EntryKind
  amount: number
  currency: string
  account_id: string
  category_id: string | null
  note: string | null
}

export interface PaymentState {
  total: number | null
  paid: number
  refunded: number
  vouchers: number
  due: number | null
  status: PaymentStatus
}

export interface VoucherBrief {
  id: string
  code: string
  value: number
  currency: string
}

/** Someone already in the book, or someone new by name */
export interface ClientRef {
  client_id?: string
  name?: string
  phone?: string | null
  email?: string | null
  instagram?: string | null
  kind?: ClientKind
  channel?: Channel | null
}

// --- Programs ---------------------------------------------------------------------

export interface Program {
  id: string
  name: string
  kind: ProgramKind
  event_type: EventType | null
  /** Per person (adult); a course's price per block */
  price: number | null
  /** Null: a child pays the adult price */
  child_price: number | null
  currency: string
  classes_per_block: number | null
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
  'name' | 'kind' | 'event_type' | 'price' | 'child_price' | 'currency' | 'classes_per_block'
  | 'capacity' | 'duration_minutes' | 'description' | 'color' | 'archived' | 'sort_order'>>

export interface ProgramBrief {
  id: string
  name: string
  kind: ProgramKind
  event_type: EventType | null
  color: string | null
  price: number | null
  child_price: number | null
  currency: string
}

export interface TeamBrief {
  id: string
  name: string
  color: string | null
}

// --- Sessions ---------------------------------------------------------------------

export interface StudioSession {
  id: string
  program_id: string
  program: ProgramBrief
  /** Shown instead of the program's name: "Lena's 7th birthday" */
  title: string | null
  /** Null: the date is to be set */
  starts_at: string | null
  ends_at: string | null
  /** Minutes: end − start; with no date yet, the length planned */
  duration_minutes?: number | null
  /** Where it was first planned, when it moved with people on it */
  rescheduled_from: string | null
  capacity: number | null
  effective_capacity: number | null
  led_by: string | null
  team: TeamBrief[]
  note: string | null
  status: SessionStatus
  /** Seats of the bookings that are not cancelled */
  taken: number
  attended: number
  no_show: number
  /** Group orders, not cancelled */
  booking_count: number
  /** Bookings settled */
  paid: number
  /** Bookings that came and are not settled */
  unpaid: number
  // v2 (schedule, occupancy, confirmation): optional so older reads still type
  min_people?: number | null
  /** A null min reads as 1: an empty session is below it */
  effective_min?: number
  /** The session's own prices (null: the program's) */
  adult_price?: number | null
  child_price?: number | null
  effective_adult_price?: number | null
  effective_child_price?: number | null
  schedule_slot_id?: string | null
  slot_label?: string | null
  slot_date?: string | null
  adults?: number
  children?: number
  /** Bookings waiting for the advance payment, and their seats */
  pending?: number
  pending_seats?: number
  state?: 'below_min' | 'ok' | 'full' | 'cancelled'
}

export interface SessionMoney {
  currency: string
  income: number
  costs: number
  result: number
}

export interface Attendee {
  id: string
  client_id: string
  name: string
  child: boolean
  status: BookingStatus | null
  effective_status: BookingStatus
}

export interface BookingMove {
  id: string
  from_session_id: string | null
  to_session_id: string | null
  from_starts_at: string
  to_starts_at: string
  moved_at: string
  note: string | null
}

export interface Booking {
  id: string
  session_id: string
  client_id: string
  client_name: string
  client_kind: ClientKind
  client_visits: number
  client_regular: boolean
  payer_attends: boolean
  status: BookingStatus
  adults: number
  children: number
  seats: number
  cancelled_adults: number
  cancelled_children: number
  adult_price: number | null
  child_price: number | null
  discount_amount: number | null
  discount_percent: number | null
  subtotal: number | null
  total: number | null
  currency: string
  marked_paid: boolean
  /** Its payments need an invoice: as set, or when the payer is a company */
  needs_invoice?: boolean
  payment: PaymentState
  /** Settled: by payments and vouchers, by its block, or marked paid */
  paid: boolean
  money_entry_id: string | null
  payments: EntryBrief[]
  vouchers: VoucherBrief[]
  attendees: Attendee[]
  moves: BookingMove[]
  enrollment_id: string | null
  is_makeup: boolean
  note: string | null
  created_at: string
  /** v2: pending until paid or confirmed by hand ("čeka uplatu") */
  confirmation?: 'pending' | 'confirmed'
  /** v2: booked as this workshop on a course session (null: the session's program) */
  program_id?: string | null
  program_name?: string | null
}

export interface SessionDetail extends StudioSession {
  bookings: Booking[]
  money: SessionMoney[]
  costs: EntryBrief[]
  /** After cancelling: the bookings still holding money */
  warning?: string | null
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
  team_ids?: string[]
  note?: string | null
  status?: SessionStatus
  /** v2; null clears */
  min_people?: number | null
  adult_price?: number | null
  child_price?: number | null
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
  team_ids?: string[]
  note?: string | null
  title?: string | null
}

export interface Overview {
  start: string
  end: string
  sessions: StudioSession[]
  /** Sessions whose date is to be set (not cancelled), whatever the range */
  to_schedule?: StudioSession[]
  session_count: number
  taken: number
  capacity: number
  unpaid: number
}

export interface AttendeeIn extends ClientRef {
  child?: boolean
  status?: BookingStatus | null
}

export interface BookingCreate extends ClientRef {
  payer_attends?: boolean
  adults?: number
  children?: number
  adult_price?: number | null
  child_price?: number | null
  currency?: string
  discount_amount?: number | null
  discount_percent?: number | null
  total?: number | null
  status?: BookingStatus
  attendees?: AttendeeIn[]
  note?: string | null
  payment?: PaymentIn | null
  voucher_ids?: string[]
  /** v2: decide it yourself (default: pending for someone new) */
  confirmation?: 'pending' | 'confirmed'
  /** v2: a workshop guest on a course session */
  program_id?: string | null
}

export type BookingUpdate = Partial<Pick<Booking,
  'status' | 'payer_attends' | 'adults' | 'children' | 'adult_price' | 'child_price'
  | 'discount_amount' | 'discount_percent' | 'total' | 'currency' | 'note' | 'confirmation'>>

export interface BookingResult {
  booking: Booking
  /** "Over capacity: 9 people for 8 places" — allowed, but said */
  warning: string | null
  message: string | null
  entry: EntryBrief | null
}

// --- Clients ----------------------------------------------------------------------

export interface ClientStats {
  visits: number
  bookings: number
  no_shows: number
  cancelled: number
  moved: number
  upcoming: number
  first_visit: string | null
  last_visit: string | null
  next_session: string | null
  programs: string[]
  paid: CurrencyAmount[]
  vouchers_bought: number
  vouchers_received: number
  course_blocks: number
  regular: boolean
}

/** v2: a company's address, contact and interests; a person's company and membership card (useMembers.ts) */
export interface Client extends ClientV2Fields {
  id: string
  kind: ClientKind
  name: string
  phone: string | null
  email: string | null
  instagram: string | null
  tax_id: string | null
  birthday: string | null
  notes: string | null
  tags: string[]
  channel: Channel | null
  source: string | null
  archived: boolean
  created_at: string
  stats: ClientStats
}

export interface Visit {
  booking_id: string
  session_id: string
  /** Null: the date is to be set */
  starts_at: string | null
  program_id: string
  program_name: string
  program_kind: ProgramKind
  program_color: string | null
  title: string | null
  session_status: SessionStatus
  role: 'payer' | 'attendee'
  status: BookingStatus
  seats: number
  total: number | null
  currency: string
  payment_status: PaymentStatus
  moved: number
  enrollment_id: string | null
}

export interface ClientVoucher {
  id: string
  code: string
  role: 'bought' | 'received'
  value: number
  currency: string
  status: string
  sold_on: string
  other_name: string | null
}

export interface ClientDetail extends Client {
  /** A company: the persons linked to it, A–Z */
  people: CompanyPerson[]
  history: Visit[]
  payments: EntryBrief[]
  vouchers: ClientVoucher[]
}

export type ClientPayload = Partial<Pick<Client,
  'kind' | 'name' | 'phone' | 'email' | 'instagram' | 'tax_id' | 'birthday' | 'notes' | 'tags'
  | 'channel' | 'source' | 'archived'>> & ClientV2Payload

// --- Course blocks ----------------------------------------------------------------

export interface EnrollmentMember {
  client_id: string
  name: string
  used: number
  attended: number
  no_shows: number
  booked: number
  cancelled: number
  left: number
  to_schedule: number
}

export interface EnrollmentClass {
  booking_id: string
  session_id: string
  starts_at: string | null
  client_id: string
  status: BookingStatus
  is_makeup: boolean
}

export interface Enrollment {
  id: string
  program: ProgramBrief
  client: { id: string, name: string, kind: ClientKind }
  members: EnrollmentMember[]
  classes_per_block: number
  price: number | null
  discount_amount: number | null
  discount_percent: number | null
  total: number | null
  currency: string
  payment: PaymentState
  payments: EntryBrief[]
  vouchers: VoucherBrief[]
  classes: EnrollmentClass[]
  starts_on: string
  status: EnrollmentStatus
  note: string | null
  created_at: string
}

export interface EnrollmentResult {
  enrollment: Enrollment
  warning: string | null
  entry: EntryBrief | null
}

export interface EnrollmentCreate extends ClientRef {
  program_id: string
  members?: ClientRef[]
  classes_per_block?: number
  price?: number | null
  discount_amount?: number | null
  discount_percent?: number | null
  total?: number | null
  starts_on?: string
  first_session_id?: string
  session_ids?: string[]
  note?: string | null
  payment?: PaymentIn | null
  voucher_ids?: string[]
}

export type EnrollmentUpdate = Partial<Pick<Enrollment,
  'price' | 'discount_amount' | 'discount_percent' | 'total' | 'classes_per_block' | 'starts_on' | 'status' | 'note'>>

// --- Events -----------------------------------------------------------------------

export interface StudioEvent {
  session: StudioSession
  booking: Booking | null
  event_type: EventType | null
  agreed: number | null
  payment: PaymentState | null
  advances: EntryBrief[]
  costs: EntryBrief[]
  money: SessionMoney[]
}

export interface EventResult {
  event: StudioEvent
  warning: string | null
  entry: EntryBrief | null
}

export interface EventCreate extends ClientRef {
  /** One or the other: the type alone finds (or makes) its program */
  program_id?: string
  event_type?: EventType
  /** Left out: the date is to be set */
  starts_at?: string
  ends_at?: string
  duration_minutes?: number
  title?: string | null
  team_ids?: string[]
  adults?: number
  children?: number
  payer_attends?: boolean
  adult_price?: number | null
  child_price?: number | null
  currency?: string
  total?: number | null
  /** The people coming, by name; the seats grow to hold them */
  attendees?: AttendeeIn[]
  /** Default: when the orderer is a company */
  needs_invoice?: boolean | null
  note?: string | null
  advance?: PaymentIn | null
}

/** One edit for the whole event (`PATCH /studio/events/{id}`) */
export interface EventUpdate extends ClientRef {
  title?: string | null
  /** Null: back to "date to be set" */
  starts_at?: string | null
  duration_minutes?: number
  team_ids?: string[]
  note?: string | null
  /** done: everyone came · cancelled: the booking is off · planned: open again */
  status?: SessionStatus
  program_id?: string
  event_type?: EventType
  adults?: number
  children?: number
  payer_attends?: boolean
  adult_price?: number | null
  child_price?: number | null
  /** Null with null prices: no price at all */
  total?: number | null
  needs_invoice?: boolean | null
  /** Nothing more to pay: the advance was all */
  settled?: boolean
}

// --- Payments ----------------------------------------------------------------------

export type PaymentTarget = { booking_id: string } | { enrollment_id: string } | { voucher_id: string } | { sale_id: string }

export interface PaymentResult {
  entry: EntryBrief
  target: 'booking' | 'enrollment' | 'voucher' | 'sale'
  target_id: string
  payment: PaymentState
  /** "1 000 RSD more than this booking costs has been paid" — allowed, but said */
  warning?: string | null
}

// --- Labels ------------------------------------------------------------------------

/** Three visits make a regular (the API's REGULAR_VISITS) */
export const REGULAR_VISITS = 3

export const PROGRAM_KINDS: { value: ProgramKind, label: string, plural: string, icon: string }[] = [
  { value: 'workshop', label: 'Workshop', plural: 'Workshops', icon: 'i-lucide-hand' },
  { value: 'course', label: 'Course', plural: 'Courses', icon: 'i-lucide-graduation-cap' },
  { value: 'event', label: 'Event', plural: 'Events', icon: 'i-lucide-party-popper' },
  { value: 'service', label: 'Service', plural: 'Services', icon: 'i-lucide-flame' }
]

export function programKindIcon(kind: ProgramKind) {
  return PROGRAM_KINDS.find(k => k.value === kind)?.icon ?? 'i-lucide-hand'
}

export function programKindLabel(kind: ProgramKind) {
  return PROGRAM_KINDS.find(k => k.value === kind)?.label ?? kind
}

export const EVENT_TYPES: { value: EventType, label: string, icon: string }[] = [
  { value: 'team_building', label: 'Team building', icon: 'i-lucide-briefcase' },
  { value: 'birthday', label: 'Birthday', icon: 'i-lucide-cake' },
  { value: 'other', label: 'Other', icon: 'i-lucide-party-popper' }
]

export function eventTypeLabel(type: EventType | null | undefined) {
  return EVENT_TYPES.find(t => t.value === type)?.label ?? 'Event'
}

export const CHANNELS: { value: Channel, label: string, icon: string }[] = [
  { value: 'instagram', label: 'Instagram', icon: 'i-lucide-instagram' },
  { value: 'website', label: 'Website', icon: 'i-lucide-globe' },
  { value: 'recommendation', label: 'Recommendation', icon: 'i-lucide-message-circle-heart' },
  { value: 'walk_in', label: 'Walk-in', icon: 'i-lucide-door-open' },
  { value: 'other', label: 'Other', icon: 'i-lucide-ellipsis' }
]

export function channelLabel(channel: Channel | null | undefined) {
  return CHANNELS.find(c => c.value === channel)?.label ?? null
}

/** One icon and one colour per answer (docs/style.md) */
/** A state is a dot and a word: `tone` is a StatusDot / StatePill tone; `pill` is legacy (read by StatePill for its tone) */
export const SESSION_STATUSES: Record<SessionStatus, { label: string, icon: string, pill: string, tone: 'quiet' | 'done' | 'alert' }> = {
  planned: { label: 'Planned', icon: 'i-lucide-calendar-clock', pill: 'text-ink-2', tone: 'quiet' },
  done: { label: 'Done', icon: 'i-lucide-check', pill: 'text-money-in', tone: 'done' },
  cancelled: { label: 'Cancelled', icon: 'i-lucide-ban', pill: 'text-alert', tone: 'alert' }
}

export const BOOKING_STATUSES: Record<BookingStatus, { label: string, short: string, icon: string, pill: string, text: string, tone: 'empty' | 'done' | 'progress' | 'alert' }> = {
  booked: { label: 'Booked', short: 'Booked', icon: 'i-lucide-circle-dashed', pill: 'text-ink-2', text: 'text-ink-2', tone: 'empty' },
  attended: { label: 'Came', short: 'Came', icon: 'i-lucide-check', pill: 'text-money-in', text: 'text-money-in', tone: 'done' },
  no_show: { label: 'No-show', short: 'No-show', icon: 'i-lucide-user-x', pill: 'text-amber', text: 'text-amber', tone: 'progress' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', icon: 'i-lucide-x', pill: 'text-alert', text: 'text-money-out', tone: 'alert' }
}

export const ENROLLMENT_STATUSES: Record<EnrollmentStatus, { label: string, tone: 'done' | 'neutral' | 'quiet' | 'overdue' }> = {
  active: { label: 'Active', tone: 'neutral' },
  finished: { label: 'Finished', tone: 'quiet' },
  cancelled: { label: 'Cancelled', tone: 'overdue' }
}

/**
 * How a payment state reads in a pill: "Paid", "4,000 due", "Voucher",
 * "Block". `tone` is a StatePill tone.
 */
export function paymentPill(payment: PaymentState | null | undefined, currency: string, marked = false): {
  label: string
  icon: string
  tone: 'done' | 'attention' | 'quiet' | 'none' | 'empty'
  title: string
} {
  if (!payment) {
    return { label: '—', icon: 'i-lucide-minus', tone: 'none', title: 'No price' }
  }
  if (payment.status === 'paid' || marked) {
    const byVoucher = payment.vouchers > 0 && payment.paid <= 0
    return {
      label: byVoucher ? 'Voucher' : 'Paid',
      icon: byVoucher ? 'i-lucide-gift' : 'i-lucide-check',
      tone: 'done',
      title: marked && payment.status !== 'paid' ? 'Settled outside the book' : `Paid ${formatMoney(payment.paid + payment.vouchers, currency)}`
    }
  }
  if (payment.status === 'no_price' || payment.due === null) {
    return payment.paid > 0
      ? { label: `${formatNumber(payment.paid)} in`, icon: 'i-lucide-hand-coins', tone: 'attention', title: `${formatMoney(payment.paid, currency)} paid — no price agreed yet` }
      : { label: 'No price', icon: 'i-lucide-minus', tone: 'empty', title: 'No price set yet' }
  }
  return {
    label: `${formatNumber(payment.due)} due`,
    icon: 'i-lucide-hand-coins',
    tone: payment.status === 'partly_paid' ? 'attention' : 'empty',
    title: payment.status === 'partly_paid'
      ? `${formatMoney(payment.paid, currency)} paid, ${formatMoney(payment.due, currency)} still due`
      : `${formatMoney(payment.due, currency)} due`
  }
}

/** "3 adults · 1 child" */
export function seatsLabel(adults: number, children: number) {
  return [
    adults ? `${adults} ${adults === 1 ? 'adult' : 'adults'}` : null,
    children ? `${children} ${children === 1 ? 'child' : 'children'}` : null
  ].filter(Boolean).join(' · ') || 'No seats'
}

/** "JB" for Jovana Bokić — the monogram */
export function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join('')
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

export function programTile(program: { color: string | null }): IconTileColor {
  return tileColorOf(program.color)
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

/** "Milica, Tijana" — who ran it (the team, else the free-text name) */
export function teamLabel(session: Pick<StudioSession, 'team' | 'led_by'>) {
  return session.team?.length ? session.team.map(t => t.name).join(', ') : session.led_by
}

/** "Thu 10 Dec, 18:00" — or "To schedule" for a session with no date yet */
export function sessionWhen(startsAt: string | null | undefined) {
  if (!startsAt) {
    return 'To schedule'
  }
  const day = dayOfIso(startsAt)
  return `${weekdayOf(day)} ${shortDate(day)}, ${timeOf(startsAt)}`
}

export function useStudio() {
  const api = useApi()
  const body = (value: object) => value as Record<string, unknown>

  return {
    programs: (kind?: ProgramKind) => api.get<Program[]>('/studio/programs', { query: kind ? { kind } : {} }),
    addProgram: (payload: ProgramPayload) => api.post<Program>('/studio/programs', body(payload)),
    updateProgram: (id: string, payload: ProgramPayload) => api.patch<Program>(`/studio/programs/${id}`, body(payload)),
    removeProgram: (id: string) => api.del(`/studio/programs/${id}`),

    overview: (from: string, to: string) => api.get<Overview>('/studio/overview', { query: { from, to } }),
    sessions: (query: { from?: string, to?: string, program_id?: string, status?: SessionStatus, kind?: ProgramKind }) =>
      api.get<StudioSession[]>('/studio/sessions', { query }),
    session: (id: string) => api.get<SessionDetail>(`/studio/sessions/${id}`),
    addSession: (payload: SessionPayload) => api.post<StudioSession>('/studio/sessions', body(payload)),
    addSeries: (payload: SeriesPayload) => api.post<StudioSession[]>('/studio/sessions/series', body(payload)),
    updateSession: (id: string, payload: SessionPayload) => api.patch<SessionDetail>(`/studio/sessions/${id}`, body(payload)),
    removeSession: (id: string) => api.del(`/studio/sessions/${id}`),
    markAllAttended: (id: string) => api.post<{ session: SessionDetail, changed: number }>(`/studio/sessions/${id}/attended`),

    book: (sessionId: string, payload: BookingCreate) =>
      api.post<BookingResult>(`/studio/sessions/${sessionId}/bookings`, body(payload)),
    booking: (id: string) => api.get<BookingResult>(`/studio/bookings/${id}`),
    updateBooking: (id: string, payload: BookingUpdate) => api.patch<BookingResult>(`/studio/bookings/${id}`, body(payload)),
    removeBooking: (id: string) => api.del(`/studio/bookings/${id}`),
    addAttendees: (id: string, attendees: AttendeeIn[]) =>
      api.post<BookingResult>(`/studio/bookings/${id}/attendees`, attendees as unknown as Record<string, unknown>),
    updateAttendee: (id: string, payload: { child?: boolean, status?: BookingStatus | null }) =>
      api.patch<BookingResult>(`/studio/attendees/${id}`, body(payload)),
    removeAttendee: (id: string) => api.del<BookingResult>(`/studio/attendees/${id}`),
    move: (id: string, payload: { session_id: string, note?: string | null }) =>
      api.post<BookingResult>(`/studio/bookings/${id}/move`, body(payload)),
    cancel: (id: string, payload: { adults?: number, children?: number, attendee_ids?: string[], refund?: RefundIn | null, note?: string | null }) =>
      api.post<BookingResult>(`/studio/bookings/${id}/cancel`, body(payload)),
    refundBooking: (id: string, payload: RefundIn) => api.post<BookingResult>(`/studio/bookings/${id}/refund`, body(payload)),
    unpay: (id: string) => api.del<BookingResult>(`/studio/bookings/${id}/pay`),

    clients: (query: { q?: string, kind?: ClientKind, sort?: 'last_visit' | 'visits' | 'name', include_archived?: boolean, limit?: number } = {}) =>
      api.get<Client[]>('/studio/clients', { query }),
    client: (id: string) => api.get<ClientDetail>(`/studio/clients/${id}`),
    addClient: (payload: ClientPayload) => api.post<Client>('/studio/clients', body(payload)),
    updateClient: (id: string, payload: ClientPayload) => api.patch<ClientDetail>(`/studio/clients/${id}`, body(payload)),
    removeClient: (id: string) => api.del(`/studio/clients/${id}`),

    enrollments: (query: { program_id?: string, client_id?: string, status?: EnrollmentStatus } = {}) =>
      api.get<EnrollmentResult[]>('/studio/enrollments', { query }),
    enrollment: (id: string) => api.get<EnrollmentResult>(`/studio/enrollments/${id}`),
    addEnrollment: (payload: EnrollmentCreate) => api.post<EnrollmentResult>('/studio/enrollments', body(payload)),
    updateEnrollment: (id: string, payload: EnrollmentUpdate) => api.patch<EnrollmentResult>(`/studio/enrollments/${id}`, body(payload)),
    removeEnrollment: (id: string) => api.del(`/studio/enrollments/${id}`),
    /** A sibling joins the block: booked on its classes still booked, the total grows by the price per member */
    addMembers: (id: string, payload: { members: ClientRef[], session_ids?: string[] }) =>
      api.post<EnrollmentResult>(`/studio/enrollments/${id}/members`, body(payload)),
    addClass: (id: string, payload: { client_id: string, session_id: string, makeup?: boolean }) =>
      api.post<EnrollmentResult>(`/studio/enrollments/${id}/classes`, body(payload)),

    events: (query: { from?: string, to?: string } = {}) => api.get<StudioEvent[]>('/studio/events', { query }),
    event: (sessionId: string) => api.get<StudioEvent>(`/studio/events/${sessionId}`),
    addEvent: (payload: EventCreate) => api.post<EventResult>('/studio/events', body(payload)),
    updateEvent: (sessionId: string, payload: EventUpdate) => api.patch<EventResult>(`/studio/events/${sessionId}`, body(payload)),
    removeEvent: (sessionId: string) => api.del(`/studio/events/${sessionId}`),
    /** Names people on the event; more than the seats grows them (`warning` says so) */
    addParticipants: (sessionId: string, participants: AttendeeIn[]) =>
      api.post<EventResult>(`/studio/events/${sessionId}/participants`, body({ participants })),

    pay: (target: PaymentTarget, payment: PaymentIn = {}) =>
      api.post<PaymentResult>('/studio/payments', body({ ...payment, ...target })),
    refund: (target: PaymentTarget, refund: RefundIn) =>
      api.post<PaymentResult>('/studio/refunds', body({ ...refund, ...target })),

    leaders: () => api.get<string[]>('/studio/leaders'),
    tags: () => api.get<string[]>('/studio/tags')
  }
}

// --- Payment in words, and where "Mark paid" puts the money (docs/ux-milica.md) ----

/**
 * A booking's payment as she'd say it (docs/style.md → Words): "Paid",
 * "Paid by voucher", "Waiting for payment", "Paid 2,000 of 4,000", "No price
 * yet". A course class speaks for its block ("Paid with the block"). `owes`
 * is what is still due (0 when nothing is), for "Mark paid" and the Owes tile.
 */
export function paymentWords(booking: Pick<Booking, 'payment' | 'currency' | 'marked_paid' | 'status' | 'enrollment_id'>): {
  label: string
  tone: 'done' | 'progress' | 'quiet' | 'empty'
  title: string
  owes: number
} {
  const p = booking.payment
  const block = !!booking.enrollment_id
  const money = (n: number) => formatMoney(n, booking.currency)
  if (booking.status === 'cancelled') {
    return { label: p.refunded ? `Cancelled · ${formatNumber(p.refunded)} refunded` : 'Cancelled', tone: 'quiet', title: 'Cancelled', owes: 0 }
  }
  if (p.status === 'paid' || booking.marked_paid) {
    const byVoucher = p.vouchers > 0 && p.paid <= 0
    return {
      label: block ? 'Paid with the block' : byVoucher ? 'Paid by voucher' : 'Paid',
      tone: 'done',
      title: booking.marked_paid && p.status !== 'paid' ? 'Settled outside the book' : `${money(p.paid + p.vouchers)} paid`,
      owes: 0
    }
  }
  if (p.status === 'no_price' || p.due === null) {
    return p.paid > 0
      ? { label: `Paid ${formatNumber(p.paid)} · no price yet`, tone: 'progress', title: `${money(p.paid)} paid, no price agreed yet`, owes: 0 }
      : { label: 'No price yet', tone: 'empty', title: 'No price set yet', owes: 0 }
  }
  const total = p.paid + p.vouchers + p.due
  if (p.status === 'partly_paid' || p.paid + p.vouchers > 0) {
    return {
      label: `${block ? 'Block: paid' : 'Paid'} ${formatNumber(p.paid + p.vouchers)} of ${formatNumber(total)}`,
      tone: 'progress',
      title: `${money(p.due)} still to pay`,
      owes: p.due
    }
  }
  return {
    label: block ? 'Block waiting for payment' : 'Waiting for payment',
    tone: 'progress',
    title: `${money(p.due)} to pay`,
    owes: p.due
  }
}

const PAID_INTO_KEY = 's3t-paid-into'
const PAID_LATER_KEY = 's3t-paid-later'

function readStored(key: string) {
  try {
    return import.meta.client ? localStorage.getItem(key) : null
  } catch {
    return null
  }
}

/**
 * Where the money goes when she marks someone paid (cash jar, her card, the
 * studio's account) — the last one she used, per browser, shared by every
 * "Mark paid" on the screen and the Add person sheet's "Paid now?". `later`:
 * the Add person sheet's last answer was "Not yet".
 */
export function usePaidInto() {
  const { activeAccounts, cashJar } = useLookups()
  const stored = useState<string | null>(PAID_INTO_KEY, () => readStored(PAID_INTO_KEY))
  const later = useState<boolean>(PAID_LATER_KEY, () => readStored(PAID_LATER_KEY) === '1')

  const account = computed(() => activeAccounts.value.find(a => a.id === stored.value) ?? cashJar.value)

  function remember(accountId: string | null) {
    later.value = accountId === null
    if (accountId) {
      stored.value = accountId
    }
    try {
      localStorage.setItem(PAID_LATER_KEY, later.value ? '1' : '0')
      if (accountId) {
        localStorage.setItem(PAID_INTO_KEY, accountId)
      }
    } catch {
      // Private mode: it is only a default
    }
  }

  return { account, later, remember }
}
