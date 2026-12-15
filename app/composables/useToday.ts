import type { Balance } from '~/composables/useMoney'
import type { Booking, SessionDetail, StudioSession } from '~/composables/useStudio'

/**
 * Today — what the first screen needs to answer "who is coming today, who
 * still owes, what needs me" (docs/ux-milica.md). Read-only, from endpoints
 * that already exist; nothing here is new on the API:
 *
 * - `/studio/overview` from today 30 days on: today's sessions, the rest of
 *   the week, the next session when today is empty, waiting-for-payment
 *   counts and sessions below their minimum;
 * - `/studio/overview` for the 30 days before: people who came and have
 *   not paid;
 * - `/studio/sessions/{id}` for each of today's sessions: the names;
 * - `/studio/members?card_printed=false`: cards to print;
 * - `/studio/schedule/generate` as a dry run for next month: sessions the
 *   weekly schedule has and the calendar doesn't (the calendar's own check);
 * - `/money/balance`: the one money line.
 *
 * Every part fails on its own: a viewer without Money still sees the day.
 */

/** How a person on today's session stands with money */
export type TodayPayState = 'paid' | 'waiting' | 'owes' | 'block' | 'none'

export interface TodayPerson {
  /** The booking */
  id: string
  name: string
  /** "+2" for a group of three, "Make-up" for a course make-up */
  extra: string | null
  state: TodayPayState
  /** What is still to pay (owes / waiting) */
  due: number | null
  currency: string
}

export interface TodaySession {
  session: StudioSession
  people: TodayPerson[]
  /** People still missing to reach the minimum (0 when it runs) */
  short: number
  /** It has ended already */
  over: boolean
}

/** One line of "Needs you" */
export interface NeedsItem {
  id: string
  /** The figure in the badge */
  count: number
  title: string
  subtitle?: string
  to: string
  icon: string
}

const MONTH_AHEAD = 30
const LOOK_BACK = 30

/** People still missing to reach the minimum, when it is close enough to act on */
export function shortOf(session: StudioSession) {
  if (!needsPeople(session)) {
    return 0
  }
  return Math.max(1, (session.effective_min ?? session.min_people ?? 1) - session.taken)
}

/** "Needs 1 more" / "Needs 3 more" */
export function needsLabel(short: number) {
  return `Needs ${short} more`
}

/** "Wed 16 Dec, 18:00" — "Today, 18:00", "Tomorrow, 14:00" */
export function whenLabel(startsAt: string | null) {
  if (!startsAt) {
    return 'No date yet'
  }
  const day = dayOfIso(startsAt)
  return `${relativeDay(day) ?? `${weekdayOf(day)} ${shortDate(day)}`}, ${timeOf(startsAt)}`
}

function personOf(booking: Booking): TodayPerson {
  const extra = booking.enrollment_id
    ? (booking.is_makeup ? 'Make-up' : null)
    : booking.seats > 1 ? `+${booking.seats - 1}` : null
  let state: TodayPayState
  if (booking.enrollment_id) {
    state = 'block'
  } else if (booking.paid) {
    state = 'paid'
  } else if (booking.confirmation === 'pending') {
    state = 'waiting'
  } else if (booking.payment.status === 'no_price' || booking.payment.due === null) {
    state = 'none'
  } else {
    state = booking.payment.due > 0 ? 'owes' : 'paid'
  }
  return {
    id: booking.id,
    name: booking.client_name,
    extra,
    state,
    due: booking.payment.due,
    currency: booking.currency
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function useToday() {
  const studio = useStudio()
  const schedule = useSchedule()
  const members = useMembers()
  const money = useMoney()
  const { can } = useAuth()

  const today = ref(todayIso())
  const upcoming = ref<StudioSession[]>([])
  const undated = ref<StudioSession[]>([])
  const past = ref<StudioSession[]>([])
  const details = ref<Record<string, SessionDetail>>({})
  const cardsToPrint = ref(0)
  const nextMonthMissing = ref(0)
  const balance = ref<Balance | null>(null)
  const loading = ref(true)
  /** The sessions could not be read at all */
  const failed = ref(false)

  const nextMonth = computed(() => shiftMonth(today.value.slice(0, 7), 1))

  async function loadNextMonth() {
    if (!can('member')) {
      nextMonthMissing.value = 0
      return
    }
    const first = `${nextMonth.value}-01`
    const last = addDays(`${shiftMonth(nextMonth.value, 1)}-01`, -1)
    try {
      const slots = await schedule.slots(false)
      if (!slots.length) {
        nextMonthMissing.value = 0
        return
      }
      const result = await schedule.generate({ from: first, to: last, dry_run: true })
      nextMonthMissing.value = result.created_count
    } catch {
      // Only a hint: Today works without it
      nextMonthMissing.value = 0
    }
  }

  async function load() {
    today.value = todayIso()
    const day = today.value
    const live = (s: StudioSession) => s.status !== 'cancelled'

    const sessions = studio.overview(day, addDays(day, MONTH_AHEAD)).then(async (overview) => {
      upcoming.value = overview.sessions
        .filter(s => s.starts_at && live(s))
        .sort((a, b) => a.starts_at!.localeCompare(b.starts_at!))
      undated.value = overview.to_schedule ?? []
      failed.value = false
      // The names: only today's sessions, one read each (a day has a few)
      const todays = upcoming.value.filter(s => dayOfIso(s.starts_at) === day)
      const read = await Promise.all(todays.map(s => studio.session(s.id).catch(() => null)))
      details.value = Object.fromEntries(read.filter((d): d is SessionDetail => !!d).map(d => [d.id, d]))
    }).catch(() => {
      failed.value = true
    })

    await Promise.all([
      sessions,
      studio.overview(addDays(day, -LOOK_BACK), addDays(day, -1)).then((overview) => {
        past.value = overview.sessions.filter(s => live(s) && s.unpaid > 0)
      }).catch(() => {
        past.value = []
      }),
      members.members({ card_printed: false }).then((list) => {
        cardsToPrint.value = list.filter(m => !m.archived).length
      }).catch(() => {
        cardsToPrint.value = 0
      }),
      loadNextMonth(),
      money.balance().then((value) => {
        balance.value = value
      }).catch(() => {
        balance.value = null
      })
    ])
    loading.value = false
  }

  /** Today's sessions, in order, with their people */
  const todays = computed<TodaySession[]>(() => {
    const nowTime = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Belgrade' })
    return upcoming.value
      .filter(s => dayOfIso(s.starts_at) === today.value)
      .map((s) => {
        const detail = details.value[s.id]
        const session = detail ?? s
        const people = (detail?.bookings ?? [])
          .filter(b => b.status !== 'cancelled')
          .map(personOf)
        return {
          session,
          people,
          short: shortOf(session),
          over: !!session.ends_at && timeOf(session.ends_at) <= nowTime
        }
      })
  })

  /** The rest of this week, after today (Monday to Sunday) */
  const restOfWeek = computed(() => {
    const end = addDays(weekStart(today.value), 6)
    return upcoming.value.filter((s) => {
      const day = dayOfIso(s.starts_at)
      return day > today.value && day <= end
    })
  })

  /** The first session after today — what Today says when the day is empty */
  const nextSession = computed(() => upcoming.value.find(s => dayOfIso(s.starts_at) > today.value) ?? null)

  /** "Needs you": what she can act on, most urgent first. Empty: the block hides */
  const needs = computed<NeedsItem[]>(() => {
    const items: NeedsItem[] = []

    // Bookings waiting for the advance payment, per session
    for (const s of upcoming.value.filter(s => (s.pending ?? 0) > 0)) {
      items.push({
        id: `pending-${s.id}`,
        count: s.pending!,
        title: `${plural(s.pending!, 'booking', 'bookings')} waiting for payment`,
        subtitle: `${sessionName(s)} · ${whenLabel(s.starts_at)}`,
        to: `/studio/sessions/${s.id}`,
        icon: 'i-lucide-hourglass'
      })
    }

    // Came and have not paid, in the last 30 days
    for (const s of [...past.value].sort((a, b) => (b.starts_at ?? '').localeCompare(a.starts_at ?? ''))) {
      items.push({
        id: `unpaid-${s.id}`,
        count: s.unpaid,
        title: `${plural(s.unpaid, 'person came', 'people came')} and didn't pay`,
        subtitle: `${sessionName(s)} · ${whenLabel(s.starts_at)}`,
        to: `/studio/sessions/${s.id}`,
        icon: 'i-lucide-hand-coins'
      })
    }

    // Below the minimum in the next 7 days (today's say it on their own
    // card): one line each for one or two, one line for the lot past that
    const short = upcoming.value.filter(s => dayOfIso(s.starts_at) > today.value && shortOf(s) > 0)
    if (short.length > 2) {
      items.push({
        id: 'short',
        count: short.length,
        title: `${short.length} sessions need people`,
        subtitle: `In the next 7 days · ${short.slice(0, 3).map(s => weekdayOf(dayOfIso(s.starts_at))).join(', ')}${short.length > 3 ? '…' : ''}`,
        to: '/studio/calendar',
        icon: 'i-lucide-users'
      })
    } else {
      for (const s of short) {
        items.push({
          id: `short-${s.id}`,
          count: shortOf(s),
          title: needsLabel(shortOf(s)),
          subtitle: `${sessionName(s)} · ${whenLabel(s.starts_at)}`,
          to: `/studio/sessions/${s.id}`,
          icon: 'i-lucide-users'
        })
      }
    }

    // Next month, not filled from the weekly schedule yet
    if (nextMonthMissing.value > 0) {
      const name = monthLabel(nextMonth.value).replace(/\s\d{4}$/, '')
      items.push({
        id: 'next-month',
        count: nextMonthMissing.value,
        title: `${name} isn't filled in yet`,
        subtitle: `${plural(nextMonthMissing.value, 'session', 'sessions')} from the weekly schedule to add`,
        to: `/studio/calendar?month=${nextMonth.value}`,
        icon: 'i-lucide-calendar-plus'
      })
    }

    // Member cards to print
    if (cardsToPrint.value > 0) {
      items.push({
        id: 'cards',
        count: cardsToPrint.value,
        title: `${plural(cardsToPrint.value, 'member card', 'member cards')} to print`,
        subtitle: 'Print them on A4, then mark them printed',
        to: '/studio/members/print',
        icon: 'i-lucide-id-card'
      })
    }

    // Sessions with no date yet
    if (undated.value.length) {
      items.push({
        id: 'undated',
        count: undated.value.length,
        title: `${plural(undated.value.length, 'session has', 'sessions have')} no date yet`,
        subtitle: 'Set a date so people can book',
        to: '/studio',
        icon: 'i-lucide-calendar-clock'
      })
    }

    return items
  })

  return { today, loading, failed, todays, restOfWeek, nextSession, needs, balance, load }
}
