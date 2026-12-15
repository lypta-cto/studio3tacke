<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { DtTab } from '~/utils/dataTable'
import type { ProgramKind, StudioSession } from '~/composables/useStudio'
import type { CalendarMonth, CalendarSession } from '~/composables/useSchedule'

/**
 * Calendar — the one place for sessions (docs/ux-milica.md, "Fewer places"),
 * two views of the same sessions:
 *
 * - **List** — the week, a band per day (`CalendarWeekList`; what `/studio`
 *   was): who is coming, places in words ("Needs 1 more", "4 / 6", "Full"),
 *   who still has to pay. `?week=` is its Monday.
 * - **Month** — the month's grid on a desk; on a phone the same month as a
 *   list of weeks (a 7-column grid does not read at 375 px). The weekly
 *   schedule's missing sessions ("February has 20 sessions … · Add Them"),
 *   "Need people" as a filter. `?month=`, `?kind=`.
 *
 * The view is `?view=list|month` (the old `agenda` is the list), else the
 * last one she picked, else List on a phone and Month on a desk. Switching
 * keeps the period: the week's month, or the month's first (or this) week.
 * `/studio` redirects here with `view=list`, its `?week=` and `?add=` kept;
 * `?add=session|series` opens a new session, `?add=booking` Add person.
 *
 * Red ("Needs 1 more") only within the next 7 days; further out a session
 * reads "6 free".
 */
const route = useRoute()
const router = useRouter()
const api = useSchedule()
const toast = useToast()
const { can } = useAuth()
const phone = usePhone()
const { changed } = useQuickActions()
const { programs, ensure, refresh: refreshLookups } = useLookups()

// --- The query --------------------------------------------------------------------

type Kind = 'all' | 'workshop' | 'course'
type View = 'list' | 'month'

const VIEW_KEY = 's3t-calendar-view'
const lastView = ref<View | null>(null)
onMounted(() => {
  const stored = localStorage.getItem(VIEW_KEY)
  lastView.value = stored === 'list' || stored === 'month' ? stored : null
})

const view = computed<View>(() => {
  const value = String(route.query.view ?? '')
  if (value === 'month') {
    return 'month'
  }
  if (value === 'list' || value === 'agenda') {
    return 'list'
  }
  return lastView.value ?? (phone.value ? 'list' : 'month')
})

const today = todayIso()
const thisWeek = weekStart(today)

const month = computed(() => {
  const value = String(route.query.month ?? '')
  return /^\d{4}-\d{2}$/.test(value) ? value : thisMonth()
})
const week = computed(() => {
  const value = String(route.query.week ?? '')
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? weekStart(value) : thisWeek
})
const kind = computed<Kind>(() => (['workshop', 'course'].includes(String(route.query.kind)) ? String(route.query.kind) as Kind : 'all'))

function go(patch: Record<string, string | undefined>) {
  router.replace({ query: { ...route.query, ...patch } })
}

function setView(next: View) {
  localStorage.setItem(VIEW_KEY, next)
  lastView.value = next
  if (next === 'month') {
    // The week's month — its Thursday decides, as calendars do
    const m = addDays(week.value, 3).slice(0, 7)
    go({ view: 'month', month: m === thisMonth() ? undefined : m, week: undefined })
  } else {
    const w = month.value === thisMonth() ? thisWeek : weekStart(`${month.value}-01`)
    go({ view: 'list', week: w === thisWeek ? undefined : w, month: undefined })
  }
}

const viewItems = [
  { label: 'List', value: 'list' as View, icon: 'i-lucide-list' },
  { label: 'Month', value: 'month' as View, icon: 'i-lucide-calendar-days' }
]

// --- The period ---------------------------------------------------------------------

const weekEnd = computed(() => addDays(week.value, 6))

const periodLabel = computed(() => view.value === 'list' ? rangeLabel(week.value, weekEnd.value) : monthLabel(month.value))
const atNow = computed(() => view.value === 'list' ? week.value === thisWeek : month.value === thisMonth())

function shift(by: number) {
  if (view.value === 'list') {
    const w = addDays(week.value, 7 * by)
    go({ week: w === thisWeek ? undefined : w })
  } else {
    const m = shiftMonth(month.value, by)
    go({ month: m === thisMonth() ? undefined : m })
  }
}

function backToNow() {
  go(view.value === 'list' ? { week: undefined } : { month: undefined })
}

// --- The month ----------------------------------------------------------------------

const data = ref<CalendarMonth | null>(null)
const loading = ref(true)

async function load() {
  if (view.value !== 'month') {
    return
  }
  loading.value = true
  try {
    data.value = await api.calendar({ month: month.value, ...(kind.value === 'all' ? {} : { kind: kind.value as ProgramKind }) })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the calendar'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  ensure('programs')
})
watch([month, kind, view], load)

const weekList = useTemplateRef<{ reload: () => Promise<void> }>('weekList')
const listCount = ref<number | null>(null)

function reloadAll() {
  load()
  weekList.value?.reload()
}

// Someone added from the "+" moves the numbers
watch(changed, reloadAll)

const needOnly = ref(false)

const sessions = computed(() => (data.value?.sessions ?? [])
  .filter(s => !needOnly.value || needsPeople(s))
  .sort((a, b) => a.starts_at.localeCompare(b.starts_at)))

const summary = computed(() => data.value?.summary ?? null)

const byDay = computed(() => {
  const map = new Map<string, CalendarSession[]>()
  for (const s of sessions.value) {
    const day = dayOfIso(s.starts_at)
    map.set(day, [...(map.get(day) ?? []), s])
  }
  return map
})

const fullPct = computed(() => summary.value?.seats ? Math.round((summary.value.booked / summary.value.seats) * 100) : null)
const waitingCount = computed(() => (data.value?.sessions ?? []).reduce((sum, s) => sum + (s.state === 'cancelled' ? 0 : s.pending), 0))
/** Below their minimum in the next 7 days — the only ones worth the alert colour */
const needPeople = computed(() => (data.value?.sessions ?? []).filter(needsPeople).length)

const kindTabs = computed<DtTab[]>(() => {
  const by = summary.value?.by_kind ?? []
  const n = (k: ProgramKind) => by.find(b => b.kind === k)?.sessions
  return [
    { key: 'all', label: 'All', n: kind.value === 'all' ? summary.value?.sessions : undefined },
    { key: 'workshop', label: 'Workshops', dot: 'var(--s3t-sys-orange)', n: kind.value === 'all' || kind.value === 'workshop' ? n('workshop') : undefined },
    { key: 'course', label: 'Courses', dot: 'var(--s3t-sys-teal)', n: kind.value === 'all' || kind.value === 'course' ? n('course') : undefined }
  ]
})

const first = computed(() => `${month.value}-01`)
const last = computed(() => addDays(`${shiftMonth(month.value, 1)}-01`, -1))

/** The grid: whole weeks, Monday first */
const weeks = computed(() => {
  const out: string[][] = []
  for (let monday = weekStart(first.value); monday <= last.value; monday = addDays(monday, 7)) {
    out.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)))
  }
  return out
})

/** A phone's month: the weeks that have sessions, then their days */
const monthWeeks = computed(() => weeks.value
  .map(days => ({
    monday: days[0]!,
    days: days.filter(d => d.slice(0, 7) === month.value && byDay.value.get(d)?.length)
  }))
  .filter(w => w.days.length))

/** In this month, the weeks gone by fold away */
const pastOpen = ref(false)
const pastWeeks = computed(() => month.value === thisMonth() ? monthWeeks.value.filter(w => addDays(w.monday, 6) < today) : [])
const currentWeeks = computed(() => monthWeeks.value.filter(w => !pastWeeks.value.includes(w)))

/** "21 – 27 Dec" — the month is on screen, the year too */
function weekLabel(monday: string) {
  return rangeLabel(monday, addDays(monday, 6)).replace(/\s\d{4}$/, '')
}

function weekFigures(monday: string) {
  const list = Array.from({ length: 7 }, (_, i) => byDay.value.get(addDays(monday, i)) ?? []).flat().filter(s => s.state !== 'cancelled')
  const seats = list.reduce((sum, s) => sum + (s.max_people ?? 0), 0)
  const taken = list.reduce((sum, s) => sum + s.taken, 0)
  const low = list.filter(needsPeople).length
  return { count: list.length, seats, taken, low }
}

// --- Add person from a session ----------------------------------------------------------

const bookFlow = useTemplateRef<{ start: (id: string) => Promise<void>, busy: string | null }>('bookFlow')
const writable = computed(() => can('member'))

function bookable(s: CalendarSession) {
  return writable.value && s.state !== 'cancelled' && s.status !== 'done' && s.kind !== 'event' && dayOfIso(s.starts_at) >= today
}

function book(id: string) {
  bookFlow.value?.start(id)
}

// --- Sessions from the weekly schedule not added yet ----------------------------------

/** Active slots (null: not known yet) */
const slotCount = ref<number | null>(null)
/** The month's days from today on that the schedule has and the calendar doesn't */
const missing = ref(0)
const adding = ref(false)

/** From today (or the month's first day) to its last; null for a month gone by */
const fillRange = computed(() => {
  const from = first.value > today ? first.value : today
  return from <= last.value ? { from, to: last.value } : null
})

let asked = 0
async function loadMissing() {
  const ask = ++asked
  const range = fillRange.value
  if (view.value !== 'month' || !writable.value || !range || !slotCount.value) {
    missing.value = 0
    return
  }
  try {
    const result = await api.generate({ ...range, dry_run: true })
    if (ask === asked) {
      missing.value = result.created_count
    }
  } catch {
    // Only a hint: without it the calendar still works
    if (ask === asked) {
      missing.value = 0
    }
  }
}

async function loadSlots() {
  try {
    slotCount.value = (await api.slots(false)).length
  } catch {
    slotCount.value = null
  }
}

onMounted(async () => {
  await loadSlots()
  await loadMissing()
})
watch([month, view], loadMissing)
watch(changed, loadMissing)

/** "February", or "February 2028" when it isn't this year */
const monthName = computed(() => month.value.slice(0, 4) === today.slice(0, 4) ? monthLabel(month.value).replace(/\s\d{4}$/, '') : monthLabel(month.value))

async function addMissing() {
  const range = fillRange.value
  if (!range || adding.value) {
    return
  }
  adding.value = true
  try {
    const result = await api.generate(range)
    const n = result.created_count
    toast.add({ title: `${n} ${n === 1 ? 'session' : 'sessions'} added to ${monthName.value}`, color: 'success', icon: 'i-lucide-calendar-check' })
    await load()
    await loadMissing()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add the sessions'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    adding.value = false
  }
}

const noSchedule = computed(() => slotCount.value === 0)

// --- New sessions ------------------------------------------------------------------------

const formOpen = ref(false)
const series = ref(false)
const newDay = ref<string | undefined>(undefined)

function newSession(asSeries: boolean, day?: string) {
  series.value = asSeries
  // A day in the past is not where a new session usually goes
  const start = view.value === 'list' ? week.value : first.value
  const end = view.value === 'list' ? weekEnd.value : last.value
  newDay.value = day ?? (today >= start && today <= end ? today : start)
  formOpen.value = true
}

async function created(made: StudioSession[]) {
  const one = made[0]
  if (!one) {
    return
  }
  const day = dayOfIso(one.starts_at)
  toast.add({
    title: made.length === 1 ? 'Session added' : `${made.length} sessions added`,
    description: made.length === 1
      ? `${sessionName(one)}, ${weekdayOf(day)} ${shortDate(day)} at ${timeOf(one.starts_at)}`
      : `From ${shortDate(day)} to ${shortDate(dayOfIso(made.at(-1)!.starts_at))}`,
    color: 'success',
    icon: 'i-lucide-calendar-check'
  })
  // Show where it landed
  if (view.value === 'list' && weekStart(day) !== week.value) {
    go({ week: weekStart(day) === thisWeek ? undefined : weekStart(day) })
  } else if (view.value === 'month' && day.slice(0, 7) !== month.value) {
    go({ month: day.slice(0, 7) === thisMonth() ? undefined : day.slice(0, 7) })
  } else {
    reloadAll()
  }
  await refreshLookups('programs')
}

// --- Add person with no session chosen (the "+" → Payment in → Workshop booking) ------------

const addOpen = ref(false)

// The one "+" lands here (via /studio) as ?add=session | series | booking
useQuickActions().consumeAdd(['session', 'series', 'booking'] as const, (what) => {
  if (what === 'booking') {
    addOpen.value = true
  } else {
    newSession(what === 'series')
  }
})

// --- The quiet actions ------------------------------------------------------------------------

const freeOpen = ref(false)

const filterLabel = computed(() => kind.value === 'workshop' ? 'Workshops' : kind.value === 'course' ? 'Courses' : 'All sessions')

const menu = computed<DropdownMenuItem[][]>(() => [
  [
    { label: 'Copy Free Places', icon: 'i-lucide-message-square-text', onSelect: () => { freeOpen.value = true } },
    ...(view.value === 'month' ? [{ label: 'Print the Month', icon: 'i-lucide-printer', onSelect: () => { window.print() } }] : [])
  ],
  ...(writable.value
    ? [[
        { label: 'New Course Schedule', icon: 'i-lucide-calendar-range', onSelect: () => newSession(true) },
        { label: 'Weekly Schedule', icon: 'i-lucide-repeat', to: '/settings/schedule' }
      ]]
    : [])
])
</script>

<template>
  <AppPage
    title="Calendar"
    :count="view === 'list' ? listCount : (data ? data.summary.sessions : null)"
  >
    <template #actions>
      <UButton
        icon="i-lucide-message-square-text"
        label="Copy Free Places"
        color="neutral"
        variant="ghost"
        class="max-sm:hidden"
        @click="freeOpen = true"
      />
      <UDropdownMenu
        :items="menu"
        :content="{ align: 'end', sideOffset: 8 }"
      >
        <UButton
          icon="i-lucide-ellipsis"
          color="neutral"
          variant="ghost"
          square
          aria-label="More for the calendar"
        />
      </UDropdownMenu>
    </template>

    <!-- The view · the period -->
    <template #header>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div class="flex min-w-0 items-center gap-0.5">
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            :aria-label="view === 'list' ? 'Previous week' : 'Previous month'"
            @click="shift(-1)"
          >
            <UIcon
              name="i-lucide-chevron-left"
              class="ax-i"
            />
          </button>
          <span class="min-w-36 text-center text-[15px] font-semibold tracking-[-0.01em] tabular-nums text-ink">
            {{ periodLabel }}
          </span>
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            :aria-label="view === 'list' ? 'Next week' : 'Next month'"
            @click="shift(1)"
          >
            <UIcon
              name="i-lucide-chevron-right"
              class="ax-i"
            />
          </button>
          <UButton
            v-if="!atNow"
            :label="view === 'list' ? 'This week' : 'This month'"
            color="primary"
            variant="soft"
            size="sm"
            class="ms-1 rounded-full"
            @click="backToNow"
          />
        </div>
        <div class="ms-auto w-44 max-sm:w-full">
          <SegmentedControl
            :model-value="view"
            label="View"
            size="sm"
            :items="viewItems"
            @update:model-value="setView"
          />
        </div>
      </div>
    </template>

    <!-- List: the week -->
    <CalendarWeekList
      v-if="view === 'list'"
      ref="weekList"
      :week="week"
      :busy="bookFlow?.busy"
      @book="book"
      @new-session="day => newSession(false, day)"
      @loaded="n => (listCount = n)"
    />

    <!-- Month -->
    <template v-else>
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 3"
      >
        <KpiTile
          label="Places taken"
          icon="i-lucide-users"
          color="tint"
          :value="summary ? (summary.seats ? `${summary.booked} / ${summary.seats}` : summary.booked) : null"
          :foot="summary ? [fullPct !== null ? `${fullPct}% full` : null, summary.seats ? `${summary.free} free` : null].filter(Boolean).join(' · ') || 'Nothing planned yet' : ' '"
        />
        <KpiTile
          v-if="needPeople || needOnly"
          label="Need people"
          icon="i-lucide-triangle-alert"
          :value="needPeople"
          :alert="needPeople ? 'next 7 days' : null"
          :foot="needOnly ? 'showing only these' : (needPeople ? null : 'next 7 days')"
          :active="needOnly"
          @click="needOnly = !needOnly"
        />
        <KpiTile
          v-if="waitingCount"
          label="Not paid yet"
          icon="i-lucide-hand-coins"
          :value="waitingCount"
          :foot="waitingCount === 1 ? 'new guest waiting for payment' : 'new guests waiting for payment'"
        />
      </div>

      <ListSheet
        :tab="kind"
        :tabs="kindTabs"
        tabs-label="Kind of session"
        class="ax-rise"
        style="--ax-i: 2"
        @update:tab="(value?: string) => go({ kind: value === 'all' ? undefined : value })"
      >
        <!-- The weekly schedule's sessions not added yet, or none set up -->
        <div
          v-if="missing > 0 && !needOnly"
          class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-subtle px-4 py-2.5 text-[13px]"
          role="status"
        >
          <UIcon
            name="i-lucide-calendar-plus"
            class="size-4 shrink-0 text-data-ink"
          />
          <span class="min-w-0 flex-1 text-ink-2">
            <span class="font-medium text-ink">{{ monthName }}</span> has {{ missing }} {{ missing === 1 ? 'session' : 'sessions' }} from your weekly schedule not added yet
          </span>
          <UButton
            label="Add Them"
            color="primary"
            variant="soft"
            size="sm"
            class="rounded-full max-sm:ms-6"
            :loading="adding"
            @click="addMissing"
          />
        </div>
        <div
          v-else-if="noSchedule && !loading && !data?.sessions.length"
          class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-subtle px-4 py-2.5 text-[13px]"
        >
          <UIcon
            name="i-lucide-calendar-range"
            class="size-4 shrink-0 text-ink-3"
          />
          <span class="min-w-0 flex-1 text-ink-2">
            <span class="font-medium text-ink">Set up your weekly schedule</span> — the calendar fills from it
          </span>
          <UButton
            to="/settings/schedule"
            label="Weekly Schedule"
            color="neutral"
            variant="outline"
            size="sm"
            class="rounded-full max-sm:ms-6"
          />
        </div>

        <!-- A desk: the grid of days -->
        <div
          v-if="!phone"
          class="overflow-x-auto"
        >
          <div class="min-w-[44rem]">
            <div class="grid grid-cols-7 border-b border-line">
              <div
                v-for="d in WEEKDAYS"
                :key="d.value"
                class="px-2 py-1.5 text-[12px] font-medium text-ink-3"
              >
                {{ d.short }}
              </div>
            </div>
            <div
              v-for="days in weeks"
              :key="days[0]"
              class="grid grid-cols-7 not-last:border-b not-last:border-line"
            >
              <div
                v-for="day in days"
                :key="day"
                class="flex min-h-28 min-w-0 flex-col gap-1 p-1.5 not-last:border-e not-last:border-line"
                :class="day.slice(0, 7) !== month ? 'bg-subtle' : ''"
              >
                <span class="flex items-center justify-between px-0.5">
                  <span
                    class="flex size-6 items-center justify-center rounded-full text-[12px] tabular-nums"
                    :class="day === today
                      ? 'font-semibold text-data-ink shadow-[inset_0_0_0_1.5px_var(--ax-data)]'
                      : day.slice(0, 7) !== month ? 'text-ink-3' : day < today ? 'text-ink-3' : 'font-medium text-ink'"
                    :aria-label="day === today ? 'Today' : undefined"
                  >{{ dayOf(day) }}</span>
                </span>
                <template v-if="day.slice(0, 7) === month">
                  <CalendarSessionBlock
                    v-for="s in byDay.get(day) ?? []"
                    :key="s.id"
                    :session="s"
                    :bookable="bookable(s)"
                    :busy="bookFlow?.busy === s.id"
                    @book="book(s.id)"
                  />
                </template>
              </div>
            </div>
          </div>
        </div>

        <!-- A phone: the month as weeks of rows -->
        <div v-else>
          <div
            v-if="loading && !data"
            class="p-4"
          >
            <SkeletonRows :rows="5" />
          </div>
          <EmptyState
            v-else-if="!monthWeeks.length"
            compact
            icon="i-lucide-calendar-x"
            :title="needOnly ? 'Nobody needed in the next 7 days' : noSchedule ? 'Set up your weekly schedule' : `No sessions in ${monthLabel(month)}`"
            :description="needOnly ? 'Every session this week can run.' : noSchedule ? 'Add the week’s slots once; the calendar fills each month from them.' : missing ? 'Add them with the button above.' : 'Nothing planned this month.'"
          >
            <UButton
              v-if="!needOnly && writable && (noSchedule || !missing)"
              to="/settings/schedule"
              label="Weekly Schedule"
              icon="i-lucide-calendar-range"
              color="neutral"
              variant="outline"
            />
          </EmptyState>
          <template v-else>
            <FoldRow
              v-if="pastWeeks.length"
              v-model:open="pastOpen"
              title="Earlier this month"
              :count="pastWeeks.reduce((sum, w) => sum + weekFigures(w.monday).count, 0)"
            >
              <template
                v-for="w in pastWeeks"
                :key="w.monday"
              >
                <template
                  v-for="day in w.days"
                  :key="day"
                >
                  <div class="dt-band">
                    <div class="dt-band__in">
                      <span class="dt-band__title">{{ weekdayLong(day) }} {{ shortDate(day) }}</span>
                      <span class="dt-band__n">{{ byDay.get(day)?.length }}</span>
                    </div>
                  </div>
                  <CalendarAgendaRow
                    v-for="s in byDay.get(day) ?? []"
                    :key="s.id"
                    :session="s"
                  />
                </template>
              </template>
            </FoldRow>
            <template
              v-for="w in currentWeeks"
              :key="w.monday"
            >
              <div class="flex items-center gap-2 border-b border-line bg-subtle px-4 py-2 text-[12px]">
                <span class="shrink-0 font-semibold whitespace-nowrap text-ink">{{ weekLabel(w.monday) }}</span>
                <span class="min-w-0 truncate text-ink-3 tabular-nums">{{ weekFigures(w.monday).taken }} of {{ weekFigures(w.monday).seats }} places</span>
                <span
                  v-if="weekFigures(w.monday).low"
                  class="ms-auto flex shrink-0 items-center gap-1 whitespace-nowrap text-alert-ink"
                >
                  <span
                    class="ax-dot"
                    data-tone="alert"
                    aria-hidden="true"
                  />{{ weekFigures(w.monday).low }} need people
                </span>
              </div>
              <template
                v-for="day in w.days"
                :key="day"
              >
                <div class="px-4 pt-2.5 pb-1 text-[12px] font-medium text-ink-2">
                  <span :class="day === today && 'text-data-ink'">{{ weekdayLong(day) }} {{ shortDate(day) }}</span>
                  <span
                    v-if="relativeDay(day)"
                    class="text-ink-3"
                  > · {{ relativeDay(day) }}</span>
                </div>
                <CalendarAgendaRow
                  v-for="s in byDay.get(day) ?? []"
                  :key="s.id"
                  :session="s"
                  :bookable="bookable(s)"
                  :busy="bookFlow?.busy === s.id"
                  @book="book(s.id)"
                />
              </template>
            </template>
          </template>
        </div>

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
            <StatusDot
              tone="data"
              label="Waiting for payment (the place is held)"
              bare
            />
          </span>
        </template>
      </ListSheet>

      <CalendarPrintMonth
        :month="month"
        :sessions="sessions"
        :summary="summary"
        :filter="filterLabel"
      />
    </template>

    <CalendarBookFlow
      ref="bookFlow"
      @booked="reloadAll"
    />
    <CalendarFreeSlotsSheet
      v-model:open="freeOpen"
      :month="month"
      :kind="kind === 'all' ? null : kind"
    />
    <StudioSessionForm
      v-model:open="formOpen"
      :session="null"
      :series="series"
      :day="newDay"
      :programs="programs"
      @created="created"
    />
    <StudioWalkIn
      v-model:open="addOpen"
      @saved="reloadAll"
    />
  </AppPage>
</template>
