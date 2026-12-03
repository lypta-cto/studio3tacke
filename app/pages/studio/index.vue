<script setup lang="ts">
import type { BookingResult, Overview, StudioSession } from '~/composables/useStudio'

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

const byDay = computed(() => {
  const map = new Map<string, StudioSession[]>()
  for (const session of (overview.value?.sessions ?? []).filter(s => s.starts_at)) {
    const day = dayOfIso(session.starts_at)
    map.set(day, [...(map.get(day) ?? []), session])
  }
  return map
})

// --- The rows --------------------------------------------------------------------

function paidPill(session: StudioSession) {
  if (session.unpaid) {
    return { icon: 'i-lucide-hand-coins', label: `${session.unpaid} to pay`, tone: 'attention' as const, title: `${session.unpaid} ${session.unpaid === 1 ? 'booking' : 'bookings'} came and have not paid` }
  }
  if (session.paid) {
    return { icon: 'i-lucide-check', label: `${session.paid}/${session.booking_count}`, tone: 'done' as const, title: `${session.paid} of ${session.booking_count} bookings paid` }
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
  for (const session of overview.value?.sessions ?? []) {
    if (session.status === 'cancelled') {
      continue
    }
    for (const member of session.team) {
      counts.set(member.name, (counts.get(member.name) ?? 0) + 1)
    }
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
})

/** The strip's day: scroll its section into view */
function goToDay(day: string) {
  document.getElementById(`day-${day}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const noPrograms = computed(() => !loading.value && !programs.value.some(p => !p.archived))
</script>

<template>
  <AppPage title="Sessions">
    <template
      v-if="can('member')"
      #actions
    >
      <UTooltip text="Course schedule — create a course’s sessions at once">
        <UButton
          icon="i-lucide-calendar-range"
          color="primary"
          variant="ghost"
          square
          class="p-1.5"
          aria-label="New course schedule"
          @click="newSession(true)"
        />
      </UTooltip>
    </template>

    <!-- The week: ‹ 8 – 14 Dec 2026 › -->
    <template #header>
      <div class="flex items-center gap-2">
        <div class="-ms-2 flex min-w-0 items-center">
          <UButton
            icon="i-lucide-chevron-left"
            color="primary"
            variant="ghost"
            square
            aria-label="Previous week"
            @click="setWeek(addDays(week, -7))"
          />
          <span class="min-w-0 truncate px-1 text-headline tabular-nums text-highlighted">
            {{ rangeLabel(week, weekEnd) }}
          </span>
          <UButton
            icon="i-lucide-chevron-right"
            color="primary"
            variant="ghost"
            square
            aria-label="Next week"
            @click="setWeek(addDays(week, 7))"
          />
        </div>
        <UButton
          v-if="week !== thisWeek()"
          label="This Week"
          color="primary"
          variant="soft"
          size="sm"
          class="ms-auto shrink-0"
          @click="setWeek(thisWeek())"
        />
      </div>
    </template>

    <div class="grid gap-7 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start xl:gap-8">
      <!-- The side (on top on a phone): the week at a glance, the days to agree -->
      <div class="contents xl:order-last xl:flex xl:flex-col xl:gap-8">
        <!-- Nothing offered yet: where to start -->
        <ListSection
          v-if="noPrograms"
          footer="A session is one of your workshops or courses on a day and time."
          class="order-1 xl:order-none"
        >
          <ListRow
            title="Start with what you offer"
            subtitle="Add your workshops and courses"
            icon="i-lucide-shapes"
            icon-color="orange"
            to="/studio/programs"
          />
        </ListSection>

        <!-- The week at a glance: a strip of days (tap one to go to it), then the numbers -->
        <ListSection class="order-2 xl:order-none">
          <div
            class="grid grid-cols-7 gap-1 px-2 py-2 shadow-[inset_0_-0.5px_0_var(--ui-border)]"
            role="group"
            aria-label="Days of the week"
          >
            <button
              v-for="day in days"
              :key="day"
              type="button"
              class="s3t-pressable flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[10px] py-1.5"
              :class="day === todayIso() ? 'bg-primary/10' : ''"
              :aria-label="`${weekdayLong(day)} ${shortDate(day)}: ${byDay.get(day)?.length ?? 0} sessions`"
              @click="goToDay(day)"
            >
              <span class="text-caption-2 font-medium uppercase text-muted">{{ weekdayOf(day).slice(0, 3) }}</span>
              <span
                class="text-headline tabular-nums"
                :class="day === todayIso() ? 'text-primary' : day < todayIso() ? 'text-dimmed' : 'text-highlighted'"
              >{{ dayOf(day) }}</span>
              <span
                class="flex h-1.5 items-center gap-0.5"
                aria-hidden="true"
              >
                <span
                  v-for="session in (byDay.get(day) ?? []).slice(0, 4)"
                  :key="session.id"
                  class="size-1.5 rounded-full"
                  :class="session.status === 'cancelled' ? 'bg-dimmed' : programColor(session.program.color).dot"
                />
              </span>
            </button>
          </div>
          <div class="grid grid-cols-3 gap-3 px-4 py-3">
            <div class="min-w-0">
              <p class="text-footnote text-muted">
                Sessions
              </p>
              <p class="truncate text-headline tabular-nums text-highlighted">
                {{ overview?.session_count ?? '—' }}
              </p>
            </div>
            <div class="min-w-0">
              <p class="text-footnote text-muted">
                Places taken
              </p>
              <p class="truncate text-headline tabular-nums text-highlighted">
                {{ overview ? (overview.capacity ? `${overview.taken}/${overview.capacity}` : overview.taken) : '—' }}
              </p>
            </div>
            <div
              class="min-w-0"
              title="People who came and have not paid yet"
            >
              <p class="text-footnote text-muted">
                To pay
              </p>
              <p
                class="truncate text-headline tabular-nums"
                :class="overview?.unpaid ? 'text-warning' : 'text-highlighted'"
              >
                {{ overview?.unpaid ?? '—' }}
              </p>
            </div>
          </div>
        </ListSection>

        <!-- Who runs what this week (their pay follows it) -->
        <ListSection
          v-if="teamWeek.length"
          header="Who runs them"
          class="order-5 xl:order-none"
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
                class="flex size-7 shrink-0 items-center justify-center rounded-full bg-elevated text-caption-1 font-semibold text-muted"
                aria-hidden="true"
              >{{ initialsOf(member.name) }}</span>
            </template>
          </ListRow>
        </ListSection>

        <!-- Sessions with the date still to be set (an event agreed, no day yet) -->
        <ListSection
          v-if="overview?.to_schedule?.length"
          header="Date to be set"
          footer="Open one to set its day and time."
          class="order-3 xl:order-none"
        >
          <ListRow
            v-for="session in overview.to_schedule"
            :key="session.id"
            :to="session.program.kind === 'event' ? `/studio/events/${session.id}` : `/studio/sessions/${session.id}`"
            :title="sessionName(session)"
            :subtitle="[session.title ? session.program.name : programKindLabel(session.program.kind), teamLabel(session), session.booking_count ? `${session.booking_count} ${session.booking_count === 1 ? 'booking' : 'bookings'}` : null].filter(Boolean).join(' · ')"
            icon="i-lucide-calendar-clock"
            :icon-color="tileColorOf(session.program.color)"
          />
        </ListSection>
      </div>

      <!-- The agenda: a section a day -->
      <div class="order-4 flex min-w-0 flex-col gap-7 xl:order-none xl:gap-8">
        <ListSection
          v-for="day in days"
          :id="`day-${day}`"
          :key="day"
          class="scroll-mt-24"
        >
          <template #header>
            <span :class="day === todayIso() ? 'text-primary' : day < todayIso() ? 'text-dimmed' : ''">
              {{ weekdayLong(day) }} {{ shortDate(day) }}<template v-if="relativeDay(day)"> · {{ relativeDay(day) }}</template>
            </span>
          </template>
          <template
            v-if="can('member')"
            #actions
          >
            <UButton
              icon="i-lucide-plus"
              color="primary"
              variant="ghost"
              size="sm"
              square
              :aria-label="`New session on ${weekdayLong(day)}`"
              :title="`New session on ${weekdayLong(day)}`"
              @click="newSession(false, day)"
            />
          </template>

          <div
            v-if="loading && !overview"
            class="px-4 py-3.5"
          >
            <USkeleton class="h-4 w-1/2" />
          </div>

          <template v-else-if="byDay.get(day)?.length">
            <ListRow
              v-for="session in byDay.get(day)"
              :key="session.id"
              :to="session.program.kind === 'event' ? `/studio/events/${session.id}` : `/studio/sessions/${session.id}`"
              :class="session.status === 'cancelled' ? 'opacity-60' : ''"
            >
              <template #leading>
                <!-- Start over end, then the program's colour as a thin capsule -->
                <span class="flex w-11 shrink-0 flex-col tabular-nums">
                  <span class="text-subhead font-semibold text-highlighted">{{ timeOf(session.starts_at) }}</span>
                  <span class="text-caption-1 text-muted">{{ timeOf(session.ends_at) }}</span>
                </span>
                <span
                  class="h-9 w-1 shrink-0 rounded-full"
                  :class="programColor(session.program.color).dot"
                  aria-hidden="true"
                />
              </template>

              <span
                class="block truncate text-body"
                :class="session.status === 'cancelled' ? 'text-muted line-through decoration-dimmed' : 'text-highlighted'"
              >{{ sessionName(session) }}</span>
              <span class="mt-0.5 block truncate text-subhead text-muted">
                {{ [session.title ? session.program.name : programKindLabel(session.program.kind), teamLabel(session), session.rescheduled_from ? 'moved' : null].filter(Boolean).join(' · ') }}
              </span>

              <template #trailing>
                <span class="hidden w-[4.5rem] shrink-0 sm:block">
                  <StatePill v-bind="paidPill(session)" />
                </span>
                <span class="w-14 shrink-0">
                  <StatePill
                    icon="i-lucide-users"
                    :label="fillLabel(session)"
                    :tone="fillTone(session)"
                    :title="fillTitle(session)"
                  />
                </span>
                <UIcon
                  v-if="session.status !== 'planned'"
                  :name="SESSION_STATUSES[session.status].icon"
                  class="size-4 shrink-0"
                  :class="session.status === 'done' ? 'text-money-in' : 'text-money-out'"
                  :title="SESSION_STATUSES[session.status].label"
                />
              </template>
            </ListRow>
          </template>

          <div
            v-else
            class="flex min-h-11 items-center px-4 text-subhead text-dimmed lg:min-h-9"
          >
            No sessions
          </div>
        </ListSection>
      </div>
    </div>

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
