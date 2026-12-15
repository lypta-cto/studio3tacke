<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab } from '~/utils/dataTable'
import type { BookingResult, Overview, StudioSession } from '~/composables/useStudio'

/**
 * Sessions — the studio's week as a list (docs/style.md → A list page):
 *
 * 1. The week: ‹ 14 – 20 Dec 2026 ›, This week; the Calendar (the month,
 *    occupancy, free places) one tap away.
 * 2. KPI tiles: sessions, places taken / max, need people (below the
 *    minimum in the next 7 days), pending (booked, waiting for the
 *    advance), came and not paid.
 * 3. One sheet, a band per day: time, the session (program colour, its
 *    name, the slot's tag when it says more than the day, type), who works
 *    it, filled / max with its state (below min in the alert colour only in
 *    the next 7 days — further out "6 free" —, full in amber), pending,
 *    paid, status. Kinds as tabs. A
 *    row opens the session; "+" books someone on it (the walk-in sheet with
 *    that session chosen); a day's "+" adds a session that day.
 * 4. Who works this week, and the sessions whose date is still to be set.
 *
 * The URL carries the week (`?week=2026-12-14`, its Monday), so the back
 * button and a shared link land on the same week.
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const { changed } = useQuickActions()

// --- Which week ----------------------------------------------------------------

const thisWeek = () => weekStart(todayIso())

const week = computed(() => {
  const value = String(route.query.week ?? '')
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? weekStart(value) : thisWeek()
})
const weekEnd = computed(() => addDays(week.value, 6))

function setWeek(value: string) {
  router.replace({ query: { ...route.query, week: value === thisWeek() ? undefined : value } })
}

// --- Data ----------------------------------------------------------------------

const overview = ref<Overview | null>(null)
const { programs, ensure, refresh: refreshLookups } = useLookups()
const loading = ref(true)

async function loadWeek() {
  loading.value = true
  try {
    overview.value = await api.overview(week.value, weekEnd.value)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the week'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(() => Promise.all([loadWeek(), ensure('programs', 'team', 'accounts')]))
watch(week, loadWeek)
watch(changed, loadWeek)

const dated = computed(() => (overview.value?.sessions ?? [])
  .filter(s => s.starts_at)
  .sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? '')))
const live = computed(() => dated.value.filter(s => s.status !== 'cancelled'))

// --- The tiles ------------------------------------------------------------------

/** Below their minimum in the next 7 days — the ones to act on */
const belowMin = computed(() => live.value.filter(needsPeople))
const pending = computed(() => live.value.reduce((sum, s) => sum + (s.pending ?? 0), 0))
const pendingSeats = computed(() => live.value.reduce((sum, s) => sum + (s.pending_seats ?? 0), 0))

// --- The sheet -------------------------------------------------------------------

const tab = ref('all')

const tabs = computed<DtTab[]>(() => {
  const n = (kind: string) => dated.value.filter(s => s.program.kind === kind).length
  return [
    { key: 'all', label: 'All', n: dated.value.length },
    { key: 'workshop', label: 'Workshops', n: n('workshop'), dot: 'var(--s3t-sys-orange)' },
    { key: 'course', label: 'Courses', n: n('course'), dot: 'var(--s3t-sys-teal)' },
    ...(n('event') ? [{ key: 'event', label: 'Events', n: n('event'), dot: 'var(--s3t-sys-pink)' }] : []),
    ...(belowMin.value.length ? [{ key: 'below', label: 'Need people', n: belowMin.value.length, dot: 'var(--ax-alert)', sep: true }] : [])
  ]
})

const visible = computed(() => {
  if (tab.value === 'all') {
    return dated.value
  }
  if (tab.value === 'below') {
    return belowMin.value
  }
  return dated.value.filter(s => s.program.kind === tab.value)
})

const groups: DtGroup<StudioSession>[] = [
  { key: 'day', label: 'Day', icon: 'i-lucide-calendar', by: s => dayOfIso(s.starts_at), rank: key => key }
]

const columns: DtColumn<StudioSession>[] = [
  { key: 'time', label: 'Time', width: 116, locked: true, freeze: true, sort: s => s.starts_at, text: s => `${timeOf(s.starts_at)}–${timeOf(s.ends_at)}` },
  { key: 'session', label: 'Session', width: 240, flex: true, sort: s => sessionName(s), text: s => sessionName(s) },
  { key: 'team', label: 'Team', width: 110, text: s => s.team.map(t => t.name).join(', ') },
  { key: 'fill', label: 'Filled', width: 150, sort: s => s.taken, text: s => fillLabel(s) },
  { key: 'pending', label: 'Pending', width: 90, align: 'right', sort: s => s.pending ?? 0, text: s => String(s.pending ?? 0) },
  { key: 'paid', label: 'Paid', width: 110, sort: s => s.unpaid, text: s => `${s.paid}/${s.booking_count}` },
  { key: 'status', label: 'Status', width: 104, off: true, sort: s => s.status, text: s => SESSION_STATUSES[s.status].label },
  { key: 'act', label: '', width: 52, locked: true, end: true }
]

function sessionLink(s: StudioSession) {
  return s.program.kind === 'event' ? `/studio/events/${s.id}` : `/studio/sessions/${s.id}`
}

function openSession(s: StudioSession) {
  navigateTo(sessionLink(s))
}

function sub(s: StudioSession) {
  return [
    slotTag(s.slot_label, s.starts_at),
    s.title ? s.program.name : programKindLabel(s.program.kind),
    s.rescheduled_from ? 'moved' : null
  ].filter(Boolean).join(' · ')
}

function nameOf(s: StudioSession) {
  return sessionName(s)
}

function paidDot(s: StudioSession) {
  if (s.unpaid) {
    return { tone: 'progress' as const, label: `${s.unpaid} to pay`, title: `${s.unpaid} came and have not paid` }
  }
  if (s.booking_count && s.paid === s.booking_count) {
    return { tone: 'done' as const, label: 'All paid', title: `${s.paid} of ${s.booking_count} bookings paid` }
  }
  if (s.booking_count) {
    return { tone: 'quiet' as const, label: `${s.paid}/${s.booking_count}`, title: `${s.paid} of ${s.booking_count} bookings paid` }
  }
  return { tone: 'empty' as const, label: '—', title: 'Nobody booked' }
}

const STATUS_TONE = { planned: 'quiet', done: 'done', cancelled: 'alert' } as const

function dayLabel(day: string) {
  return `${weekdayLong(day)} ${shortDate(day)}`
}

function bandFigures(rows: StudioSession[]) {
  const counted = rows.filter(s => s.status !== 'cancelled')
  const seats = counted.reduce((sum, s) => sum + (s.effective_capacity ?? 0), 0)
  const taken = counted.reduce((sum, s) => sum + s.taken, 0)
  return seats ? `${taken} / ${seats} seats` : `${taken} booked`
}

// --- Booking from a row --------------------------------------------------------------

const bookFlow = useTemplateRef<{ start: (id: string) => Promise<void>, busy: string | null }>('bookFlow')

function bookable(s: StudioSession) {
  return can('member') && s.status === 'planned' && dayOfIso(s.starts_at) >= todayIso()
}

// --- New sessions -------------------------------------------------------------------

const formOpen = ref(false)
const series = ref(false)
const newDay = ref<string | undefined>(undefined)

function newSession(asSeries: boolean, day?: string) {
  series.value = asSeries
  // A day in the past is not where a new session usually goes
  newDay.value = day ?? (todayIso() >= week.value && todayIso() <= weekEnd.value ? todayIso() : week.value)
  formOpen.value = true
}

async function created(sessions: StudioSession[]) {
  const first = sessions[0]
  if (!first) {
    return
  }
  const day = dayOfIso(first.starts_at)
  toast.add({
    title: sessions.length === 1 ? 'Session added' : `${sessions.length} sessions added`,
    description: sessions.length === 1
      ? `${sessionName(first)}, ${weekdayOf(day)} ${shortDate(day)} at ${timeOf(first.starts_at)}`
      : `From ${shortDate(day)} to ${shortDate(dayOfIso(sessions.at(-1)!.starts_at))}`,
    color: 'success',
    icon: 'i-lucide-calendar-check'
  })
  if (weekStart(day) !== week.value) {
    setWeek(weekStart(day))
  } else {
    await loadWeek()
  }
  await refreshLookups('programs')
}

// --- A booking from the "+" (Payment in → Workshop booking) -------------------------

const bookingOpen = ref(false)

async function booked(result: BookingResult) {
  toast.add({
    title: `${result.booking.client_name} booked`,
    description: result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} paid — in Money.` : seatsLabel(result.booking.adults, result.booking.children),
    color: 'success',
    icon: 'i-lucide-user-plus',
    actions: [{ label: 'Open', to: `/studio/bookings/${result.booking.id}`, color: 'neutral', variant: 'outline' }]
  })
  await loadWeek()
}

// The one "+" → Session lands here as ?add=session; Payment in → Workshop booking as ?add=booking
useQuickActions().consumeAdd(['session', 'series', 'booking'] as const, (what) => {
  if (what === 'booking') {
    bookingOpen.value = true
  } else {
    newSession(what === 'series')
  }
})

/** Sessions per team member this week (cancelled ones aside), most first */
const teamWeek = computed(() => {
  const counts = new Map<string, number>()
  for (const session of live.value) {
    for (const member of session.team) {
      counts.set(member.name, (counts.get(member.name) ?? 0) + 1)
    }
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
})

const noPrograms = computed(() => !loading.value && !programs.value.some(p => !p.archived))
</script>

<template>
  <AppPage
    title="Sessions"
    :count="overview ? dated.length : null"
  >
    <template
      v-if="can('member')"
      #actions
    >
      <UTooltip text="Course schedule — create a course’s sessions at once">
        <UButton
          icon="i-lucide-calendar-range"
          color="neutral"
          variant="ghost"
          aria-label="New course schedule"
          @click="newSession(true)"
        />
      </UTooltip>
    </template>

    <!-- The week: ‹ 14 – 20 Dec 2026 › · the calendar -->
    <template #header>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div class="flex min-w-0 items-center gap-0.5">
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            aria-label="Previous week"
            @click="setWeek(addDays(week, -7))"
          >
            <UIcon
              name="i-lucide-chevron-left"
              class="ax-i"
            />
          </button>
          <span class="min-w-36 text-center text-[15px] font-semibold tracking-[-0.01em] tabular-nums text-ink">
            {{ rangeLabel(week, weekEnd) }}
          </span>
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            aria-label="Next week"
            @click="setWeek(addDays(week, 7))"
          >
            <UIcon
              name="i-lucide-chevron-right"
              class="ax-i"
            />
          </button>
          <UButton
            v-if="week !== thisWeek()"
            label="This week"
            color="primary"
            variant="soft"
            size="sm"
            class="ms-1 rounded-full"
            @click="setWeek(thisWeek())"
          />
        </div>
        <UButton
          :to="`/studio/calendar${week.slice(0, 7) === thisMonth() ? '' : `?month=${week.slice(0, 7)}`}`"
          label="Calendar"
          icon="i-lucide-calendar-days"
          color="neutral"
          variant="outline"
          class="ms-auto"
        />
      </div>
    </template>

    <!-- Nothing offered yet: where to start -->
    <ListSection
      v-if="noPrograms"
      footer="A session is one of your workshops or courses on a day and time."
    >
      <ListRow
        title="Start with what you offer"
        subtitle="Add your workshops and courses"
        icon="i-lucide-shapes"
        icon-color="orange"
        to="/studio/programs"
      />
    </ListSection>

    <!-- The week in figures -->
    <div
      class="ax-kpis ax-stagger"
      style="--ax-kpis: 5"
    >
      <!-- On a phone the count is in the title; 4 tiles fill two rows -->
      <KpiTile
        class="max-lg:hidden"
        label="Sessions"
        icon="i-lucide-calendar-days"
        color="red"
        :value="overview ? live.length : null"
        :foot="dated.length > live.length ? `${dated.length - live.length} cancelled` : 'this week'"
      />
      <KpiTile
        label="Places taken"
        icon="i-lucide-users"
        color="tint"
        :value="overview ? (overview.capacity ? `${overview.taken} / ${overview.capacity}` : overview.taken) : null"
        :foot="overview?.capacity ? `${Math.max(0, overview.capacity - overview.taken)} free` : 'no max set'"
      />
      <KpiTile
        label="Need people"
        icon="i-lucide-triangle-alert"
        :value="overview ? belowMin.length : null"
        :alert="belowMin.length ? 'below min' : null"
        foot="next 7 days"
        :active="tab === 'below'"
        @click="tab = tab === 'below' ? 'all' : 'below'"
      />
      <KpiTile
        label="Pending"
        icon="i-lucide-hourglass"
        :value="overview ? pending : null"
        :foot="pending ? `${pendingSeats} seats waiting for payment` : 'everyone confirmed'"
      />
      <KpiTile
        label="To pay"
        icon="i-lucide-hand-coins"
        color="green"
        :value="overview?.unpaid"
        foot="came and not paid"
      />
    </div>

    <DataTable
      v-model:tab="tab"
      class="ax-rise"
      style="--ax-i: 2"
      :rows="visible"
      :columns="columns"
      :row-key="(s: StudioSession) => s.id"
      :tabs="tabs"
      tabs-label="Kind of session"
      :groups="groups"
      default-group="day"
      :loading="loading && !overview"
      :row-class="(s: StudioSession) => s.status === 'cancelled' && 'opacity-60'"
      storage-key="studio-sessions"
      export-name="sessions"
      @open="openSession"
    >
      <template #band="{ group, band }">
        <template v-if="group === 'day'">
          <span
            class="dt-band__title"
            :class="band.key === todayIso() && 'text-data-ink!'"
          >{{ dayLabel(band.key) }}<template v-if="relativeDay(band.key)"> · {{ relativeDay(band.key) }}</template></span>
          <span class="dt-band__n">{{ band.rows.length }}</span>
          <span class="dt-band__hint tabular-nums">{{ bandFigures(band.rows) }}</span>
          <button
            v-if="can('member')"
            type="button"
            class="ax-icon-btn ms-auto size-6!"
            :aria-label="`New session on ${weekdayLong(band.key)}`"
            :title="`New session on ${weekdayLong(band.key)}`"
            @click.stop="newSession(false, band.key)"
          >
            <UIcon
              name="i-lucide-plus"
              class="ax-i ax-i--14"
            />
          </button>
        </template>
        <template v-else>
          <span class="dt-band__title">{{ band.key }}</span>
          <span class="dt-band__n">{{ band.rows.length }}</span>
        </template>
      </template>

      <template #cell-time="{ row }">
        <span class="whitespace-nowrap font-mono text-[12.5px] text-ink">{{ timeOf(row.starts_at) }}<span class="text-ink-3">–{{ timeOf(row.ends_at) }}</span></span>
      </template>
      <template #cell-session="{ row }">
        <span class="ax-cell">
          <span
            class="ax-dot"
            :style="{ '--tone': toneVar(tileColorOf(row.program.color)) }"
            aria-hidden="true"
          />
          <span class="min-w-0">
            <span
              class="ax-cell__title block"
              :class="row.status === 'cancelled' && 'line-through decoration-(--wb-ink-3)'"
            >{{ nameOf(row) }}</span>
            <span class="ax-cell__sub block">{{ sub(row) }}</span>
          </span>
        </span>
      </template>
      <template #cell-team="{ row }">
        <CalendarFaces
          v-if="row.team.length"
          :team="row.team"
        />
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-fill="{ row }">
        <span class="flex w-full min-w-0 items-center gap-2">
          <StatusDot
            :tone="stateOf({ ...row, max_people: row.effective_capacity }).tone"
            :label="row.status === 'cancelled' ? 'Cancelled' : stateOf({ ...row, max_people: row.effective_capacity }).short"
            :title="stateOf({ ...row, max_people: row.effective_capacity }).title"
            bare
          />
          <span
            v-if="row.effective_capacity && row.status !== 'cancelled'"
            class="w-10 shrink-0"
          ><CalendarFillBar
            :taken="row.taken"
            :max="row.effective_capacity"
            :pending="row.pending_seats"
            :state="shownState(row)"
          /></span>
        </span>
      </template>
      <template #cell-pending="{ row }">
        <span
          v-if="row.pending"
          class="font-medium tabular-nums text-data-ink"
        >{{ row.pending }}</span>
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-paid="{ row }">
        <StatusDot
          v-if="row.booking_count"
          v-bind="paidDot(row)"
          bare
        />
        <span
          v-else
          class="dt-c__none"
        >—</span>
      </template>
      <template #cell-status="{ row }">
        <StatusDot
          :tone="STATUS_TONE[row.status as keyof typeof STATUS_TONE]"
          :label="SESSION_STATUSES[row.status as keyof typeof SESSION_STATUSES].label"
          bare
        />
      </template>
      <template #cell-act="{ row }">
        <button
          v-if="bookable(row)"
          type="button"
          class="ax-icon-btn"
          :aria-label="`Book someone on ${nameOf(row)}`"
          title="Book"
          :disabled="bookFlow?.busy === row.id"
          @click="bookFlow?.start(row.id)"
        >
          <UIcon
            :name="bookFlow?.busy === row.id ? 'i-lucide-loader-circle' : 'i-lucide-user-plus'"
            class="ax-i"
            :class="bookFlow?.busy === row.id && 'animate-spin'"
          />
        </button>
      </template>

      <template #phone-row="{ row }">
        <span class="flex items-center gap-3">
          <span class="flex w-11 shrink-0 flex-col tabular-nums leading-tight">
            <span class="text-[14px] font-semibold text-ink">{{ timeOf(row.starts_at) }}</span>
            <span class="text-[12px] text-ink-3">{{ timeOf(row.ends_at) }}</span>
          </span>
          <span
            class="h-9 w-1 shrink-0 rounded-full"
            :style="{ background: toneVar(tileColorOf(row.program.color)) }"
            aria-hidden="true"
          />
          <span class="min-w-0 flex-1">
            <span
              class="block truncate text-[15px] font-medium text-ink"
              :class="row.status === 'cancelled' && 'line-through decoration-(--wb-ink-3)'"
            >{{ nameOf(row) }}</span>
            <span class="block truncate text-[13px] text-ink-3">{{ [sub(row), teamLabel(row)].filter(Boolean).join(' · ') }}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-0.5">
            <StatusDot
              :tone="stateOf({ ...row, max_people: row.effective_capacity }).tone"
              :label="row.status === 'cancelled' ? 'Cancelled' : stateOf({ ...row, max_people: row.effective_capacity }).short"
              bare
            />
            <span
              v-if="row.pending"
              class="text-[11.5px] font-medium text-data-ink"
            >{{ row.pending }} pending</span>
            <span
              v-else-if="row.unpaid"
              class="text-[11.5px] font-medium text-amber"
            >{{ row.unpaid }} to pay</span>
          </span>
          <button
            v-if="bookable(row)"
            type="button"
            class="ax-icon-btn shrink-0 pointer-coarse:size-11"
            :aria-label="`Book someone on ${nameOf(row)}`"
            :disabled="bookFlow?.busy === row.id"
            @click="bookFlow?.start(row.id)"
          >
            <UIcon
              :name="bookFlow?.busy === row.id ? 'i-lucide-loader-circle' : 'i-lucide-user-plus'"
              class="ax-i"
              :class="bookFlow?.busy === row.id && 'animate-spin'"
            />
          </button>
        </span>
      </template>

      <template #empty>
        <EmptyState
          compact
          icon="i-lucide-calendar-x"
          :title="dated.length ? 'Nothing here' : 'No sessions this week'"
          :description="dated.length ? 'Pick another tab.' : 'Generate them from the weekly schedule, or add one.'"
        >
          <UButton
            v-if="!dated.length && can('member')"
            to="/settings/schedule"
            label="Weekly Schedule"
            icon="i-lucide-calendar-range"
            color="neutral"
            variant="outline"
          />
        </EmptyState>
      </template>

      <template #foot>
        <UIcon
          name="i-lucide-info"
          class="size-3.5"
        />
        Below min in the alert colour when it is in the next 7 days, full in amber. Pending: booked by someone new, waiting for the payment — it takes the seat.
      </template>
    </DataTable>

    <div
      v-if="teamWeek.length || overview?.to_schedule?.length"
      class="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5"
    >
      <!-- Sessions with the date still to be set (an event agreed, no day yet) -->
      <ListSection
        v-if="overview?.to_schedule?.length"
        header="Date to be set"
        :count="overview.to_schedule.length"
        footer="Open one to set its day and time."
      >
        <ListRow
          v-for="session in overview.to_schedule"
          :key="session.id"
          :to="sessionLink(session)"
          :title="sessionName(session)"
          :subtitle="[session.title ? session.program.name : programKindLabel(session.program.kind), teamLabel(session), session.booking_count ? `${session.booking_count} ${session.booking_count === 1 ? 'booking' : 'bookings'}` : null].filter(Boolean).join(' · ')"
          icon="i-lucide-calendar-clock"
          :icon-color="tileColorOf(session.program.color)"
        />
      </ListSection>

      <!-- Who works this week (their pay follows it) -->
      <ListSection
        v-if="teamWeek.length"
        header="Who works this week"
      >
        <ListRow
          v-for="member in teamWeek"
          :key="member.name"
          :title="member.name"
          :value="`${member.count} ${member.count === 1 ? 'session' : 'sessions'}`"
          numeric
        >
          <template #leading>
            <span
              class="ax-face"
              aria-hidden="true"
            >{{ initialsOf(member.name) }}</span>
          </template>
        </ListRow>
      </ListSection>
    </div>

    <CalendarBookFlow
      ref="bookFlow"
      @booked="loadWeek"
    />
    <StudioSessionForm
      v-model:open="formOpen"
      :session="null"
      :series="series"
      :day="newDay"
      :programs="programs"
      @created="created"
    />
    <StudioBookingForm
      v-model:open="bookingOpen"
      pay-now
      @saved="booked"
    />
  </AppPage>
</template>
