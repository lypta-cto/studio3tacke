<script setup lang="ts">
import type { Overview, Program, StudioSession } from '~/composables/useStudio'

/**
 * Sessions — the studio's week as an agenda: every day Monday to Sunday,
 * today picked out, each session with its program's colour, time, who leads
 * it, how full it is (`5/8`), whether everyone who came has paid, and its
 * status. A row opens the session's roster.
 *
 * The URL carries the week (`?week=2026-12-07`, its Monday), so the back
 * button and a shared link land on the same week.
 */
const route = useRoute()
const router = useRouter()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()

// --- Which week ----------------------------------------------------------------

const thisWeek = () => weekStart(todayIso())

const week = computed(() => {
  const value = String(route.query.week ?? '')
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? weekStart(value) : thisWeek()
})
const weekEnd = computed(() => addDays(week.value, 6))
const days = computed(() => Array.from({ length: 7 }, (_, i) => addDays(week.value, i)))

function setWeek(value: string) {
  router.replace({ query: { ...route.query, week: value === thisWeek() ? undefined : value } })
}

// --- Data ----------------------------------------------------------------------

const overview = ref<Overview | null>(null)
const programs = ref<Program[]>([])
const leaders = ref<string[]>([])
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

async function loadHelpers() {
  try {
    const [p, l] = await Promise.all([api.programs(), api.leaders()])
    programs.value = p
    leaders.value = l
  } catch {
    // The forms say what is missing
  }
}

onMounted(() => Promise.all([loadWeek(), loadHelpers()]))
watch(week, loadWeek)

const byDay = computed(() => {
  const map = new Map<string, StudioSession[]>()
  for (const session of overview.value?.sessions ?? []) {
    const day = dayOfIso(session.starts_at)
    map.set(day, [...(map.get(day) ?? []), session])
  }
  return map
})

// --- The rows --------------------------------------------------------------------

// Time · session · led by · places · paid · status. On a phone: time ·
// session (led by under it) · places · status icon.
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[3rem_minmax(0,1fr)_3.25rem_1.75rem] '
  + 'sm:grid-cols-[3.5rem_minmax(0,1.5fr)_minmax(0,1fr)_4.5rem_4.5rem_4.5rem]'

const HEADERS = [
  { label: 'Time', align: 'center' as const },
  { label: 'Session' },
  { label: 'Led by' },
  { label: 'Places', align: 'center' as const },
  { label: 'Paid', align: 'center' as const },
  { label: 'Status', align: 'center' as const }
]

function paidPill(session: StudioSession) {
  if (session.unpaid) {
    return { icon: 'i-lucide-hand-coins', label: `${session.unpaid} to pay`, tone: 'attention' as const, title: `${session.unpaid} came and have not paid` }
  }
  if (session.paid) {
    return { icon: 'i-lucide-check', label: String(session.paid), tone: 'done' as const, title: `${session.paid} paid` }
  }
  return { icon: null, label: null, tone: 'none' as const, title: 'Nobody has paid yet' }
}

function fillTitle(session: StudioSession) {
  return session.effective_capacity
    ? `${session.taken} of ${session.effective_capacity} places taken`
    : `${session.taken} booked, no limit`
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
  await loadHelpers()
}

const noPrograms = computed(() => !loading.value && !programs.value.some(p => !p.archived))
</script>

<template>
  <AppPage
    title="Sessions"
    :breadcrumb="[{ icon: 'i-lucide-house', to: '/' }, { label: 'Studio' }, { label: 'Sessions' }]"
  >
    <template
      v-if="can('member')"
      #actions
    >
      <UButton
        icon="i-lucide-calendar-plus"
        label="Course schedule"
        color="neutral"
        variant="outline"
        :ui="{ label: 'hidden sm:inline' }"
        title="Create a course’s sessions at once"
        @click="newSession(true)"
      />
      <UButton
        icon="i-lucide-plus"
        label="New session"
        @click="newSession(false)"
      />
    </template>

    <!-- The week — sticky, so it never scrolls away -->
    <div class="sticky -top-4 z-20 -mx-4 -mt-2 flex flex-wrap items-center gap-2 bg-(--app-canvas) px-4 py-2 sm:-top-6 sm:-mx-6 sm:px-6">
      <div class="flex items-center gap-0.5 rounded-lg bg-elevated/70 p-0.5">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Previous week"
          @click="setWeek(addDays(week, -7))"
        />
        <span class="min-w-40 text-center text-sm font-semibold text-highlighted tabular-nums">
          {{ rangeLabel(week, weekEnd) }}
        </span>
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Next week"
          @click="setWeek(addDays(week, 7))"
        />
      </div>
      <UButton
        v-if="week !== thisWeek()"
        label="This week"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="setWeek(thisWeek())"
      />
    </div>

    <UAlert
      v-if="noPrograms"
      icon="i-lucide-shapes"
      color="neutral"
      variant="subtle"
      title="Start with what you offer"
      description="Add your workshops and courses in Programs — a session is one of them on a day and time."
      :actions="[{ label: 'Programs', to: '/studio/programs', color: 'neutral', variant: 'outline' }]"
    />

    <!-- The week at a glance -->
    <div class="app-card grid grid-cols-3 gap-3 px-4 py-3 sm:px-5">
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
          Sessions
        </p>
        <p class="text-sm font-semibold tabular-nums text-highlighted sm:text-lg">
          {{ overview?.session_count ?? '—' }}
        </p>
      </div>
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
          Places taken
        </p>
        <p class="text-sm font-semibold tabular-nums text-highlighted sm:text-lg">
          {{ overview ? (overview.capacity ? `${overview.taken}/${overview.capacity}` : overview.taken) : '—' }}
        </p>
      </div>
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
          To pay
        </p>
        <p
          class="text-sm font-semibold tabular-nums sm:text-lg"
          :class="overview?.unpaid ? 'text-warning' : 'text-highlighted'"
          :title="'People who came and have not paid yet'"
        >
          {{ overview?.unpaid ?? '—' }}
        </p>
      </div>
    </div>

    <SheetCard
      title="Week"
      icon="i-lucide-calendar-days"
      :count="overview?.sessions.length ?? null"
      :columns="COLUMNS"
      :headers="HEADERS"
      :loading="loading"
      :is-empty="false"
    >
      <template
        v-for="day in days"
        :key="day"
      >
        <!-- The day -->
        <div
          class="flex items-center gap-2 px-4 py-1.5 sm:px-5"
          :class="day === todayIso() ? 'bg-primary/10' : 'bg-elevated/40'"
        >
          <span
            class="text-xs font-semibold"
            :class="day === todayIso() ? 'text-primary' : day < todayIso() ? 'text-muted' : 'text-highlighted'"
          >{{ weekdayLong(day) }} <span class="font-normal tabular-nums">{{ shortDate(day) }}</span></span>
          <span
            v-if="relativeDay(day)"
            class="rounded px-1.5 text-[10px] font-semibold"
            :class="day === todayIso() ? 'bg-primary text-inverted' : 'bg-elevated text-muted'"
          >{{ relativeDay(day) }}</span>
          <span
            v-if="!byDay.get(day)?.length"
            class="text-xs text-dimmed"
          >—</span>
          <UButton
            v-if="can('member')"
            icon="i-lucide-plus"
            color="neutral"
            variant="ghost"
            size="xs"
            class="ml-auto"
            :aria-label="`New session on ${weekdayLong(day)}`"
            :title="`New session on ${weekdayLong(day)}`"
            @click="newSession(false, day)"
          />
        </div>

        <!-- Its sessions -->
        <NuxtLink
          v-for="session in byDay.get(day) ?? []"
          :key="session.id"
          :to="`/studio/sessions/${session.id}`"
          class="border-l-4 py-2 pr-4 pl-3 hover:bg-elevated/60 sm:pr-5 sm:pl-4"
          :class="[COLUMNS, programColor(session.program.color).edge, session.status === 'cancelled' ? 'opacity-60' : '']"
        >
          <span
            class="rounded-md bg-elevated px-1 py-1 text-center text-xs font-semibold tabular-nums text-highlighted"
            :title="`${timeOf(session.starts_at)}–${timeOf(session.ends_at)}`"
          >{{ timeOf(session.starts_at) }}</span>

          <span class="min-w-0">
            <span
              class="block truncate text-sm text-highlighted"
              :class="session.status === 'cancelled' ? 'line-through decoration-dimmed' : ''"
            >{{ sessionName(session) }}</span>
            <span class="block truncate text-xs text-dimmed">
              <span v-if="session.title">{{ session.program.name }} · </span>until {{ timeOf(session.ends_at) }}<span
                v-if="session.led_by"
                class="sm:hidden"
              > · {{ session.led_by }}</span>
            </span>
          </span>

          <span class="hidden truncate text-xs text-muted sm:block">{{ session.led_by ?? '—' }}</span>

          <StatePill
            icon="i-lucide-users"
            :label="fillLabel(session)"
            :tone="fillTone(session)"
            :title="fillTitle(session)"
          />

          <StatePill
            v-bind="paidPill(session)"
            sm-up
          />

          <StatePill
            :icon="SESSION_STATUSES[session.status].icon"
            :label="SESSION_STATUSES[session.status].label"
            :color="SESSION_STATUSES[session.status].pill"
            :title="SESSION_STATUSES[session.status].label"
            compact
          />
        </NuxtLink>
      </template>
    </SheetCard>

    <StudioSessionForm
      v-model:open="formOpen"
      :session="null"
      :series="series"
      :day="newDay"
      :programs="programs"
      :leaders="leaders"
      @created="created"
    />
  </AppPage>
</template>
