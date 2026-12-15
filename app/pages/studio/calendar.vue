<script setup lang="ts">
import type { DtTab } from '~/utils/dataTable'
import type { ProgramKind } from '~/composables/useStudio'
import type { CalendarMonth, CalendarSession } from '~/composables/useSchedule'

/**
 * Calendar and occupancy (v2-spec §5) — the screen for "how do people
 * spread across the workshops": the month, every session with its time,
 * name, who works it and **filled / max**; below the minimum in the alert
 * colour ("1 / min 2") only within the next 7 days (further out it reads
 * "6 free"), full in amber, the pending bookings counted.
 *
 * 1. The period: ‹ month ›, This month; Copy free places · Print · the
 *    sessions list · Weekly schedule.
 * 2. The month's plan as KPI tiles: sessions, seats (sessions × max —
 *    "8 × 6 = 48"), booked (pending apart), free, need people in the next
 *    7 days (a filter).
 * 3. One sheet (docs/style.md → A calendar): first a quiet banner when the
 *    weekly schedule has days in this month with no session yet ("February
 *    has 21 sessions … not added yet · Add Them": a dry run of
 *    `/studio/schedule/generate` from today on, then the real one), or "Set
 *    up your weekly schedule" when there is none. Then Month (a grid of
 *    days, today ringed) or Agenda (a row per session, days and weeks as
 *    bands; the phone's view). Kinds as pills. A block opens the session;
 *    its "+" opens the walk-in sheet with that session chosen
 *    (CalendarBookFlow).
 *
 * The query keeps the month, the kind and the view (`?month=2027-01&kind=
 * workshop&view=agenda`), so back and a shared link land on the same page.
 */
const route = useRoute()
const router = useRouter()
const api = useSchedule()
const toast = useToast()
const { can } = useAuth()
const phone = usePhone()
const { changed } = useQuickActions()

// --- The query --------------------------------------------------------------------

type Kind = 'all' | 'workshop' | 'course'
type View = 'month' | 'agenda'

const month = computed(() => {
  const value = String(route.query.month ?? '')
  return /^\d{4}-\d{2}$/.test(value) ? value : thisMonth()
})
const kind = computed<Kind>(() => (['workshop', 'course'].includes(String(route.query.kind)) ? String(route.query.kind) as Kind : 'all'))
const view = computed<View>(() => {
  const value = String(route.query.view ?? '')
  return value === 'month' || value === 'agenda' ? value : phone.value ? 'agenda' : 'month'
})

function go(patch: Record<string, string | undefined>) {
  router.replace({ query: { ...route.query, ...patch } })
}

function setMonth(value: string) {
  go({ month: value === thisMonth() ? undefined : value })
}

// --- Data -------------------------------------------------------------------------

const data = ref<CalendarMonth | null>(null)
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    data.value = await api.calendar({ month: month.value, ...(kind.value === 'all' ? {} : { kind: kind.value as ProgramKind }) })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not load the calendar'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch([month, kind], load)
// A walk-in booked from the "+" moves the numbers
watch(changed, load)

const belowOnly = ref(false)

const sessions = computed(() => (data.value?.sessions ?? [])
  .filter(s => !belowOnly.value || needsPeople(s))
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

// --- The tiles ----------------------------------------------------------------------

/** "8 × 6 = 48" when every session has the same max; else "Σ max of 11" */
const seatsFoot = computed(() => {
  const counted = (data.value?.sessions ?? []).filter(s => s.state !== 'cancelled' && s.max_people)
  if (!counted.length) {
    return 'no session has a max'
  }
  const maxes = new Set(counted.map(s => s.max_people))
  return maxes.size === 1
    ? `${counted.length} × ${counted[0]!.max_people} = ${summary.value?.seats ?? 0}`
    : `Σ max of ${counted.length} sessions`
})

const fullPct = computed(() => summary.value?.seats ? Math.round((summary.value.booked / summary.value.seats) * 100) : null)

const pendingCount = computed(() => (data.value?.sessions ?? []).reduce((sum, s) => sum + (s.state === 'cancelled' ? 0 : s.pending), 0))

/** Below their minimum in the next 7 days — the only ones worth the alert colour */
const needPeople = computed(() => (data.value?.sessions ?? []).filter(needsPeople).length)

// --- The sheet ------------------------------------------------------------------------

const viewTabs = computed<DtTab[]>(() => [
  { key: 'month', label: 'Month' },
  { key: 'agenda', label: 'Agenda', n: sessions.value.length }
])

const kinds = computed(() => {
  const by = summary.value?.by_kind ?? []
  const n = (k: ProgramKind) => by.find(b => b.kind === k)?.sessions
  return [
    { value: 'all' as Kind, label: 'All', icon: 'i-lucide-calendar' },
    { value: 'workshop' as Kind, label: 'Workshops', dot: 'var(--s3t-sys-orange)', n: kind.value === 'all' || kind.value === 'workshop' ? n('workshop') : undefined },
    { value: 'course' as Kind, label: 'Courses', dot: 'var(--s3t-sys-teal)', n: kind.value === 'all' || kind.value === 'course' ? n('course') : undefined }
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

/** The agenda: the month's weeks that have sessions, then their days */
const agendaWeeks = computed(() => weeks.value
  .map(days => ({
    monday: days[0]!,
    days: days.filter(d => d.slice(0, 7) === month.value && byDay.value.get(d)?.length)
  }))
  .filter(w => w.days.length))

/** On a phone in this month, the weeks before this one fold away */
const today = todayIso()
const pastOpen = ref(false)
const pastWeeks = computed(() => month.value === thisMonth() ? agendaWeeks.value.filter(w => addDays(w.monday, 6) < today) : [])
const currentWeeks = computed(() => agendaWeeks.value.filter(w => !pastWeeks.value.includes(w)))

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

// --- Booking from a block -------------------------------------------------------------

const bookFlow = useTemplateRef<{ start: (id: string) => Promise<void>, busy: string | null }>('bookFlow')
const writable = computed(() => can('member'))

function bookable(s: CalendarSession) {
  return writable.value && s.state !== 'cancelled' && s.status !== 'done' && dayOfIso(s.starts_at) >= today
}

function book(s: CalendarSession) {
  bookFlow.value?.start(s.id)
}

// --- Sessions from the weekly schedule not added yet ---------------------------------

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
  if (!writable.value || !range || !slotCount.value) {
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
watch(month, loadMissing)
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

// --- Sheets and print -----------------------------------------------------------------

const freeOpen = ref(false)

function print() {
  window.print()
}

const filterLabel = computed(() => kind.value === 'workshop' ? 'Workshops' : kind.value === 'course' ? 'Courses' : 'All sessions')
</script>

<template>
  <AppPage
    title="Calendar"
    :count="data ? data.summary.sessions : null"
  >
    <template #actions>
      <UButton
        icon="i-lucide-list"
        color="neutral"
        variant="ghost"
        :to="`/studio?week=${weekStart(month === thisMonth() ? today : first)}`"
        aria-label="Sessions as a list"
        title="Sessions as a list"
        class="max-sm:hidden"
      />
      <UButton
        icon="i-lucide-printer"
        color="neutral"
        variant="ghost"
        aria-label="Print the month"
        title="Print the month"
        class="max-sm:hidden"
        @click="print"
      />
      <UButton
        to="/settings/schedule"
        icon="i-lucide-calendar-range"
        label="Weekly schedule"
        color="neutral"
        variant="ghost"
        title="The weekly schedule the calendar fills from"
      />
    </template>

    <!-- The period · the message -->
    <template #header>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-3">
        <div class="flex min-w-0 items-center gap-0.5">
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            aria-label="Previous month"
            @click="setMonth(shiftMonth(month, -1))"
          >
            <UIcon
              name="i-lucide-chevron-left"
              class="ax-i"
            />
          </button>
          <span class="min-w-32 text-center text-[15px] font-semibold tracking-[-0.01em] tabular-nums text-ink">
            {{ monthLabel(month) }}
          </span>
          <button
            type="button"
            class="ax-icon-btn pointer-coarse:size-11"
            aria-label="Next month"
            @click="setMonth(shiftMonth(month, 1))"
          >
            <UIcon
              name="i-lucide-chevron-right"
              class="ax-i"
            />
          </button>
          <UButton
            v-if="month !== thisMonth()"
            label="This month"
            color="primary"
            variant="soft"
            size="sm"
            class="ms-1 rounded-full"
            @click="setMonth(thisMonth())"
          />
        </div>
        <div class="flex w-full items-center gap-2 sm:ms-auto sm:w-auto">
          <UButton
            label="Copy Free Places"
            icon="i-lucide-message-square-text"
            color="neutral"
            variant="outline"
            class="flex-1 justify-center sm:flex-none"
            @click="freeOpen = true"
          />
        </div>
      </div>
    </template>

    <!-- The month's plan -->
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
        :value="summary?.sessions"
        :foot="summary ? summary.by_kind.filter(b => b.sessions).map(b => `${b.sessions} ${programKindLabel(b.kind).toLowerCase()}${b.sessions === 1 ? '' : 's'}`).join(' · ') || 'none yet' : ' '"
      />
      <KpiTile
        label="Seats"
        icon="i-lucide-armchair"
        :value="summary?.seats"
        :foot="summary ? seatsFoot : ' '"
      />
      <KpiTile
        label="Booked"
        icon="i-lucide-users"
        color="tint"
        :value="summary?.booked"
        :foot="summary ? [fullPct !== null ? `${fullPct}% full` : null, summary.pending_seats ? `${summary.pending_seats} ${summary.pending_seats === 1 ? 'seat' : 'seats'} pending` : null].filter(Boolean).join(' · ') || 'nobody yet' : ' '"
      />
      <KpiTile
        label="Free"
        icon="i-lucide-circle-dashed"
        :value="summary?.free"
        :foot="summary ? (summary.full ? `${summary.full} full` : 'none full') : ' '"
      />
      <KpiTile
        label="Need people"
        icon="i-lucide-triangle-alert"
        :value="summary ? needPeople : null"
        :alert="needPeople ? 'below min' : null"
        :foot="belowOnly ? 'next 7 days · showing only these' : 'next 7 days'"
        :active="belowOnly"
        @click="belowOnly = !belowOnly"
      />
    </div>

    <ListSheet
      :tab="view"
      :tabs="viewTabs"
      tabs-label="View"
      class="ax-rise"
      style="--ax-i: 2"
      @update:tab="(value?: string) => go({ view: value })"
    >
      <template #tools>
        <button
          v-for="k in kinds"
          :key="k.value"
          type="button"
          class="dt-pill"
          :class="kind === k.value && 'dt-pill--on'"
          :aria-pressed="kind === k.value"
          @click="go({ kind: k.value === 'all' ? undefined : k.value })"
        >
          <span
            v-if="k.dot"
            class="ax-dot"
            :style="{ '--tone': k.dot }"
            aria-hidden="true"
          />
          <UIcon
            v-else-if="k.icon"
            :name="k.icon"
            class="dt-ic"
          />
          {{ k.label }}
          <span
            v-if="k.n"
            class="dt-pill__n"
          >{{ k.n }}</span>
        </button>
        <span
          v-if="pendingCount"
          class="ms-auto flex items-center gap-1.5 text-[12px] text-ink-2"
        >
          <span
            class="ax-dot"
            data-tone="data"
            aria-hidden="true"
          />{{ pendingCount }} {{ pendingCount === 1 ? 'booking' : 'bookings' }} waiting for payment
        </span>
      </template>

      <!-- The weekly schedule's sessions not added yet, or none set up -->
      <div
        v-if="missing > 0 && !belowOnly"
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

      <!-- Month: the grid of days -->
      <div
        v-if="view === 'month'"
        class="overflow-x-auto"
      >
        <div class="min-w-[44rem]">
          <div class="grid grid-cols-7 border-b border-line">
            <div
              v-for="d in WEEKDAYS"
              :key="d.value"
              class="px-2 py-1.5 text-[11px] font-medium tracking-wide text-ink-3 uppercase"
            >
              {{ d.short }}
            </div>
          </div>
          <div
            v-for="week in weeks"
            :key="week[0]"
            class="grid grid-cols-7 not-last:border-b not-last:border-line"
          >
            <div
              v-for="day in week"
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
                  @book="book"
                />
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- Agenda: a band per week, a row per session -->
      <div v-else>
        <div
          v-if="loading && !data"
          class="p-4"
        >
          <SkeletonRows :rows="5" />
        </div>
        <EmptyState
          v-else-if="!agendaWeeks.length"
          compact
          icon="i-lucide-calendar-x"
          :title="belowOnly ? 'Nobody needed in the next 7 days' : noSchedule ? 'Set up your weekly schedule' : `No sessions in ${monthLabel(month)}`"
          :description="belowOnly ? 'Every session this week can run.' : noSchedule ? 'Add the week’s slots once; the calendar fills each month from them.' : missing ? 'Add them with the button above.' : 'Nothing planned this month.'"
        >
          <UButton
            v-if="!belowOnly && writable && (noSchedule || !missing)"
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
              <span class="min-w-0 truncate text-ink-3 tabular-nums"><span class="max-sm:hidden">{{ weekFigures(w.monday).count }} sessions · </span>{{ weekFigures(w.monday).taken }} / {{ weekFigures(w.monday).seats }} seats</span>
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
                @book="book"
              />
            </template>
          </template>
        </template>
      </div>

      <template #foot>
        <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusDot
            tone="alert"
            label="Below min, next 7 days"
            bare
          />
          <StatusDot
            tone="progress"
            label="Full"
            bare
          />
          <StatusDot
            tone="quiet"
            label="Places left"
            bare
          />
          <StatusDot
            tone="data"
            label="Pending — booked, waiting for payment (counts as taken)"
            bare
          />
        </span>
      </template>
    </ListSheet>

    <CalendarBookFlow
      ref="bookFlow"
      @booked="load"
    />
    <CalendarFreeSlotsSheet
      v-model:open="freeOpen"
      :month="month"
      :kind="kind === 'all' ? null : kind"
    />
    <CalendarPrintMonth
      :month="month"
      :sessions="sessions"
      :summary="summary"
      :filter="filterLabel"
    />
  </AppPage>
</template>
