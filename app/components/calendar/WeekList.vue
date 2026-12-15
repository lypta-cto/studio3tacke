<script setup lang="ts">
import type { DtColumn, DtGroup, DtTab } from '~/utils/dataTable'
import type { Overview, StudioSession } from '~/composables/useStudio'

/**
 * The Calendar's **List** view — the week, a band per day (what `/studio`
 * used to be; docs/style.md → A list page):
 *
 * 1. Tiles, only the ones that say something: places taken (free), "Need
 *    people" (in the next 7 days; a filter) and "Waiting for payment" — the
 *    last two only when there are any.
 * 2. One sheet: time, the session (program colour, name, the slot's tag when
 *    it says more than the day), who works it, the places in words ("Needs
 *    1 more", "4 / 6", "Full") and the payment in words ("2 waiting for
 *    payment", "All paid"). Kinds as tabs. A row opens the session; its "+"
 *    is Add person (`book`); a day's "+" adds a session that day
 *    (`new-session`).
 * 3. The sessions whose date is still to be set, and who works this week.
 *
 * The page owns the week (`?week=`, its Monday) and the sheets.
 */
const props = defineProps<{
  /** The week's Monday */
  week: string
  /** The session whose Add person sheet is opening (a spinner on its "+") */
  busy?: string | null
}>()

const emit = defineEmits<{
  'book': [id: string]
  'new-session': [day?: string]
  'loaded': [count: number]
}>()

const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const { programs, ensure } = useLookups()

const weekEnd = computed(() => addDays(props.week, 6))

const overview = ref<Overview | null>(null)
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    overview.value = await api.overview(props.week, weekEnd.value)
    emit('loaded', dated.value.length)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the week'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(() => Promise.all([load(), ensure('programs', 'team', 'accounts')]))
watch(() => props.week, load)

defineExpose({ reload: load })

const dated = computed(() => (overview.value?.sessions ?? [])
  .filter(s => s.starts_at)
  .sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? '')))
const live = computed(() => dated.value.filter(s => s.status !== 'cancelled'))

// --- The tiles ----------------------------------------------------------------------

/** Below their minimum in the next 7 days — the ones to act on */
const needPeople = computed(() => live.value.filter(needsPeople))
/** Bookings not paid yet (new guests holding a place, and those who came and still owe) */
const waiting = computed(() => live.value.reduce((sum, s) => sum + Math.max(0, s.booking_count - s.paid), 0))

// --- The sheet ------------------------------------------------------------------------

const tab = ref('all')

const tabs = computed<DtTab[]>(() => {
  const n = (kind: string) => dated.value.filter(s => s.program.kind === kind).length
  return [
    { key: 'all', label: 'All', n: dated.value.length },
    ...(n('workshop') ? [{ key: 'workshop', label: 'Workshops', n: n('workshop'), dot: 'var(--s3t-sys-orange)' }] : []),
    ...(n('course') ? [{ key: 'course', label: 'Courses', n: n('course'), dot: 'var(--s3t-sys-teal)' }] : []),
    ...(n('event') ? [{ key: 'event', label: 'Events', n: n('event'), dot: 'var(--s3t-sys-pink)' }] : []),
    ...(needPeople.value.length || tab.value === 'below' ? [{ key: 'below', label: 'Need people', n: needPeople.value.length, dot: 'var(--ax-alert)', sep: true }] : [])
  ]
})

const visible = computed(() => {
  if (tab.value === 'all') {
    return dated.value
  }
  if (tab.value === 'below') {
    return needPeople.value
  }
  return dated.value.filter(s => s.program.kind === tab.value)
})

const groups: DtGroup<StudioSession>[] = [
  { key: 'day', label: 'Day', icon: 'i-lucide-calendar', by: s => dayOfIso(s.starts_at), rank: key => key }
]

function places(s: StudioSession) {
  return s.status === 'cancelled'
    ? { tone: 'quiet' as const, short: 'Cancelled', title: 'Cancelled' }
    : stateOf({ ...s, max_people: s.effective_capacity })
}

/** The payment in words: "2 waiting for payment", "All paid", or nothing when nobody is booked */
function payment(s: StudioSession) {
  const open = Math.max(0, s.booking_count - s.paid)
  if (!s.booking_count || s.status === 'cancelled') {
    return null
  }
  return open
    ? { tone: 'progress' as const, label: `${open} waiting for payment`, title: `${s.paid} of ${s.booking_count} paid` }
    : { tone: 'done' as const, label: 'All paid', title: `${s.paid} of ${s.booking_count} paid` }
}

const columns: DtColumn<StudioSession>[] = [
  { key: 'time', label: 'Time', width: 116, locked: true, freeze: true, sort: s => s.starts_at, text: s => `${timeOf(s.starts_at)}–${timeOf(s.ends_at)}` },
  { key: 'session', label: 'Session', width: 240, flex: true, sort: s => sessionName(s), text: s => sessionName(s) },
  { key: 'team', label: 'Team', width: 110, text: s => s.team.map(t => t.name).join(', ') },
  { key: 'places', label: 'Places', width: 160, sort: s => s.taken, text: s => places(s).short },
  { key: 'payment', label: 'Payment', width: 180, sort: s => s.booking_count - s.paid, text: s => payment(s)?.label ?? '' },
  { key: 'act', label: '', width: 52, locked: true, end: true }
]

function sessionLink(s: StudioSession) {
  return s.program.kind === 'event' ? `/studio/events/${s.id}` : `/studio/sessions/${s.id}`
}

function sub(s: StudioSession) {
  return [
    slotTag(s.slot_label, s.starts_at),
    s.title ? s.program.name : programKindLabel(s.program.kind),
    s.rescheduled_from ? 'moved' : null
  ].filter(Boolean).join(' · ')
}

function bandFigures(rows: StudioSession[]) {
  const counted = rows.filter(s => s.status !== 'cancelled')
  const seats = counted.reduce((sum, s) => sum + (s.effective_capacity ?? 0), 0)
  const taken = counted.reduce((sum, s) => sum + s.taken, 0)
  return seats ? `${taken} of ${seats} places taken` : `${taken} coming`
}

function bookable(s: StudioSession) {
  return can('member') && s.status === 'planned' && s.program.kind !== 'event' && dayOfIso(s.starts_at) >= todayIso()
}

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

  <!-- The week in figures: only what says something -->
  <div
    class="ax-kpis ax-stagger"
    style="--ax-kpis: 3"
  >
    <KpiTile
      label="Places taken"
      icon="i-lucide-users"
      color="tint"
      :value="overview ? (overview.capacity ? `${overview.taken} / ${overview.capacity}` : overview.taken) : null"
      :foot="overview ? (overview.capacity ? `${Math.max(0, overview.capacity - overview.taken)} free this week` : 'this week') : ' '"
    />
    <KpiTile
      v-if="needPeople.length"
      label="Need people"
      icon="i-lucide-triangle-alert"
      :value="needPeople.length"
      alert="next 7 days"
      :foot="tab === 'below' ? 'showing only these' : null"
      :active="tab === 'below'"
      @click="tab = tab === 'below' ? 'all' : 'below'"
    />
    <KpiTile
      v-if="waiting"
      label="Not paid yet"
      icon="i-lucide-hand-coins"
      :value="waiting"
      :foot="waiting === 1 ? 'booking waiting for payment' : 'bookings waiting for payment'"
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
    storage-key="calendar-list"
    export-name="sessions"
    @open="(s: StudioSession) => navigateTo(sessionLink(s))"
  >
    <template #band="{ group, band }">
      <template v-if="group === 'day'">
        <span
          class="dt-band__title"
          :class="band.key === todayIso() && 'text-data-ink!'"
        >{{ weekdayLong(band.key) }} {{ shortDate(band.key) }}<template v-if="relativeDay(band.key)"> · {{ relativeDay(band.key) }}</template></span>
        <span class="dt-band__hint tabular-nums">{{ bandFigures(band.rows) }}</span>
        <button
          v-if="can('member')"
          type="button"
          class="ax-icon-btn ms-auto size-6! pointer-coarse:size-9!"
          :aria-label="`New session on ${weekdayLong(band.key)}`"
          :title="`New session on ${weekdayLong(band.key)}`"
          @click.stop="emit('new-session', band.key)"
        >
          <UIcon
            name="i-lucide-calendar-plus"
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
          >{{ sessionName(row) }}</span>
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
    <template #cell-places="{ row }">
      <span class="flex w-full min-w-0 items-center gap-2">
        <StatusDot
          :tone="places(row).tone"
          :label="places(row).short"
          :title="places(row).title"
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
    <template #cell-payment="{ row }">
      <StatusDot
        v-if="payment(row)"
        v-bind="payment(row)!"
        bare
      />
      <span
        v-else
        class="dt-c__none"
      >—</span>
    </template>
    <template #cell-act="{ row }">
      <button
        v-if="bookable(row)"
        type="button"
        class="ax-icon-btn"
        :aria-label="`Add a person to ${sessionName(row)}`"
        title="Add person"
        :disabled="busy === row.id"
        @click="emit('book', row.id)"
      >
        <UIcon
          :name="busy === row.id ? 'i-lucide-loader-circle' : 'i-lucide-user-plus'"
          class="ax-i"
          :class="busy === row.id && 'animate-spin'"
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
          >{{ sessionName(row) }}</span>
          <span class="block truncate text-[13px] text-ink-3">{{ [sub(row), teamLabel(row)].filter(Boolean).join(' · ') }}</span>
        </span>
        <span class="flex shrink-0 flex-col items-end gap-0.5">
          <StatusDot
            :tone="places(row).tone"
            :label="places(row).short"
            bare
          />
          <span
            v-if="payment(row)?.tone === 'progress'"
            class="text-[11.5px] font-medium text-amber"
          >{{ row.booking_count - row.paid }} to pay</span>
        </span>
        <button
          v-if="bookable(row)"
          type="button"
          class="ax-icon-btn shrink-0 pointer-coarse:size-11"
          :aria-label="`Add a person to ${sessionName(row)}`"
          :disabled="busy === row.id"
          @click="emit('book', row.id)"
        >
          <UIcon
            :name="busy === row.id ? 'i-lucide-loader-circle' : 'i-lucide-user-plus'"
            class="ax-i"
            :class="busy === row.id && 'animate-spin'"
          />
        </button>
      </span>
    </template>

    <template #empty>
      <EmptyState
        compact
        icon="i-lucide-calendar-x"
        :title="dated.length ? 'Nothing here' : 'No sessions this week'"
        :description="dated.length ? 'Pick another tab.' : 'Add them from the weekly schedule, or add one.'"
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
      <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StatusDot
          tone="alert"
          label="Needs people, next 7 days"
          bare
        />
        <StatusDot
          tone="progress"
          label="Full"
          bare
        />
      </span>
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
        :subtitle="[session.title ? session.program.name : programKindLabel(session.program.kind), teamLabel(session), session.booking_count ? `${session.booking_count} booked` : null].filter(Boolean).join(' · ')"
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
</template>
