<script setup lang="ts">
import type { Booking, BookingResult, BookingStatus, Participant, Program, SessionDetail } from '~/composables/useStudio'

/**
 * One session and its roster — the screen she has open in the studio,
 * often on her phone: who is coming, tick who came (or everyone at once),
 * tap "paid" as the money comes in (that writes the line in Money's cash
 * jar), and add someone by typing their name — picked from the people
 * already in the book, or added as someone new.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const id = computed(() => String(route.params.id))

const session = ref<SessionDetail | null>(null)
const participants = ref<Participant[]>([])
const programs = ref<Program[]>([])
const leaders = ref<string[]>([])
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    session.value = await api.session(id.value)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the session'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

async function loadPeople() {
  try {
    participants.value = await api.participants()
  } catch {
    // Adding someone new by name still works
  }
}

async function loadHelpers() {
  try {
    const [p, l] = await Promise.all([api.programs(), api.leaders()])
    programs.value = p
    leaders.value = l
  } catch {
    // Only the edit form needs them
  }
}

onMounted(() => Promise.all([load(), loadPeople(), loadHelpers()]))

const day = computed(() => session.value ? dayOfIso(session.value.starts_at) : '')
const title = computed(() => session.value ? sessionName(session.value) : 'Session')
const subtitle = computed(() => {
  const s = session.value
  if (!s) {
    return undefined
  }
  return [
    `${weekdayLong(day.value)} ${longDate(day.value)}`,
    `${timeOf(s.starts_at)}–${timeOf(s.ends_at)}`,
    s.title ? s.program.name : null,
    s.led_by ? `led by ${s.led_by}` : null
  ].filter(Boolean).join(' · ')
})

const roster = computed(() => [...(session.value?.bookings ?? [])].sort((a, b) =>
  Number(a.status === 'cancelled') - Number(b.status === 'cancelled')
  || a.participant_name.localeCompare(b.participant_name)
))

const stillBooked = computed(() => roster.value.filter(b => b.status === 'booked').length)
const cancelled = computed(() => session.value?.status === 'cancelled')
const writable = computed(() => can('member'))

/** Re-read the counts after a change; the roster row is already updated */
async function refresh() {
  try {
    session.value = await api.session(id.value)
  } catch {
    // The change saved; stale counts are not worth a toast
  }
}

function replace(booking: Booking) {
  if (session.value) {
    session.value.bookings = session.value.bookings.map(b => (b.id === booking.id ? booking : b))
  }
}

function warn(result: BookingResult) {
  if (result.warning) {
    toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
  }
}

// --- Adding someone ----------------------------------------------------------------

const adding = ref(false)

async function add(who: { participant_id?: string, name?: string }) {
  adding.value = true
  try {
    const result = await api.book(id.value, who)
    warn(result)
    if (who.name) {
      toast.add({ title: `${result.booking.participant_name} added`, description: 'A new profile — fill in a phone number from Participants.', color: 'success', icon: 'i-lucide-user-plus' })
      await loadPeople()
    }
    await refresh()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add them'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    adding.value = false
  }
}

// --- Who came ------------------------------------------------------------------------

const STATUS_ORDER: BookingStatus[] = ['booked', 'attended', 'no_show', 'cancelled']

async function setStatus(booking: Booking, status: BookingStatus) {
  if (booking.status === status || !writable.value) {
    return
  }
  const before = booking.status
  replace({ ...booking, status })
  try {
    const result = await api.updateBooking(booking.id, { status })
    replace(result.booking)
    warn(result)
    await refresh()
  } catch (error) {
    replace({ ...booking, status: before })
    toast.add({ title: apiErrorMessage(error, 'Could not change that'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const markingAll = ref(false)

async function everyoneCame() {
  markingAll.value = true
  try {
    const result = await api.markAllAttended(id.value)
    session.value = result.session
    toast.add({
      title: result.changed === 1 ? '1 more marked as came' : `${result.changed} marked as came`,
      description: 'The session is done.',
      color: 'success',
      icon: 'i-lucide-check-check'
    })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not mark them'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    markingAll.value = false
  }
}

// --- Paid → Money ------------------------------------------------------------------------

const paying = ref<string | null>(null)

async function togglePaid(booking: Booking) {
  if (!writable.value || paying.value) {
    return
  }
  if (booking.paid) {
    const ok = await confirm({
      title: `Unmark ${booking.participant_name}’s payment?`,
      description: booking.money_entry_id
        ? `Its line in Money (${formatMoney(booking.price ?? 0, booking.currency)}) is deleted with it.`
        : 'There is no line in Money for it.',
      confirmLabel: 'Unmark paid',
      color: 'warning',
      icon: 'i-lucide-banknote'
    })
    if (!ok) {
      return
    }
  }
  paying.value = booking.id
  try {
    const result = booking.paid ? await api.unpay(booking.id) : await api.pay(booking.id)
    replace(result.booking)
    toast.add(booking.paid
      ? { title: 'Unmarked', description: result.message ?? undefined, color: 'neutral', icon: 'i-lucide-undo-2' }
      : {
          title: `${result.booking.participant_name} paid`,
          description: `${formatMoney(result.booking.price ?? 0, result.booking.currency)} — added to Money`,
          color: 'success',
          icon: 'i-lucide-banknote',
          actions: [{ label: 'Money', to: `/money?month=${day.value.slice(0, 7)}`, color: 'neutral', variant: 'outline' }]
        })
    await refresh()
  } catch (error) {
    const message = apiErrorMessage(error, 'Could not record the payment')
    toast.add({ title: message, color: 'error', icon: 'i-lucide-circle-alert' })
    // No price yet: open the booking so it can be set
    if (message.includes('price')) {
      openBooking(booking)
    }
  } finally {
    paying.value = null
  }
}

// --- Forms ------------------------------------------------------------------------------

const bookingOpen = ref(false)
const editingBooking = ref<Booking | null>(null)

function openBooking(booking: Booking) {
  if (!writable.value) {
    return
  }
  editingBooking.value = booking
  bookingOpen.value = true
}

async function bookingSaved(result: BookingResult) {
  replace(result.booking)
  warn(result)
  await refresh()
}

async function bookingRemoved(booking: Booking) {
  toast.add({ title: `${booking.participant_name} taken off`, color: 'neutral', icon: 'i-lucide-user-minus' })
  await refresh()
}

const sessionOpen = ref(false)

function sessionSaved(detail: SessionDetail) {
  session.value = detail
  toast.add({ title: 'Session saved', color: 'success', icon: 'i-lucide-check' })
}

async function sessionRemoved() {
  toast.add({ title: 'Session deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await navigateTo(`/studio?week=${weekStart(day.value)}`)
}

async function setSessionStatus(status: 'done' | 'cancelled' | 'planned') {
  if (status === 'cancelled') {
    const ok = await confirm({
      title: 'Cancel this session?',
      description: 'It stays on the agenda, crossed out; the people booked stay on it.',
      confirmLabel: 'Cancel session',
      cancelLabel: 'Keep it',
      color: 'warning',
      icon: 'i-lucide-ban'
    })
    if (!ok) {
      return
    }
  }
  try {
    session.value = await api.updateSession(id.value, { status })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not change the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const statusMenu = computed(() => {
  const s = session.value
  if (!s) {
    return []
  }
  return [[
    ...(s.status !== 'done' ? [{ label: 'Mark done', icon: 'i-lucide-check', onSelect: () => setSessionStatus('done') }] : []),
    ...(s.status !== 'planned' ? [{ label: 'Back to planned', icon: 'i-lucide-calendar-clock', onSelect: () => setSessionStatus('planned') }] : []),
    ...(s.status !== 'cancelled' ? [{ label: 'Cancel session', icon: 'i-lucide-ban', color: 'warning' as const, onSelect: () => setSessionStatus('cancelled') }] : [])
  ]]
})

// Name · status · price · paid · more. On a phone the price folds under the name.
const COLUMNS = 'grid items-center gap-x-2 sm:gap-x-3 '
  + 'grid-cols-[minmax(0,1fr)_7.25rem_2rem_1.5rem] '
  + 'sm:grid-cols-[minmax(0,1fr)_7.25rem_6.5rem_5rem_1.75rem]'

const HEADERS = [
  { label: 'Who' },
  { label: 'Came?', align: 'center' as const },
  { label: 'Price', align: 'right' as const },
  { label: 'Paid', align: 'center' as const },
  { label: '' }
]

function priceText(booking: Booking) {
  return booking.price === null ? '—' : formatMoney(booking.price, booking.currency)
}
</script>

<template>
  <AppPage
    :title="title"
    :description="subtitle"
    :breadcrumb="[
      { icon: 'i-lucide-house', to: '/' },
      { label: 'Sessions', to: day ? `/studio?week=${weekStart(day)}` : '/studio' },
      { label: day ? `${weekdayOf(day)} ${shortDate(day)}` : 'Session' }
    ]"
    back
  >
    <template
      v-if="session && writable"
      #actions
    >
      <UDropdownMenu :items="statusMenu">
        <UButton
          :icon="SESSION_STATUSES[session.status].icon"
          :label="SESSION_STATUSES[session.status].label"
          color="neutral"
          variant="outline"
          trailing-icon="i-lucide-chevron-down"
        />
      </UDropdownMenu>
      <UButton
        icon="i-lucide-pencil"
        label="Edit"
        color="neutral"
        variant="outline"
        :ui="{ label: 'hidden sm:inline' }"
        @click="sessionOpen = true"
      />
    </template>

    <EmptyState
      v-if="missing"
      icon="i-lucide-calendar-x"
      title="No such session"
      description="It may have been deleted."
    >
      <UButton
        to="/studio"
        label="Back to Sessions"
        color="neutral"
        variant="outline"
      />
    </EmptyState>

    <template v-else>
      <UAlert
        v-if="cancelled"
        icon="i-lucide-ban"
        color="error"
        variant="subtle"
        title="This session is cancelled"
        description="Nobody new can be added; the people booked stay on it."
      />

      <!-- The session at a glance -->
      <div class="app-card grid grid-cols-2 gap-3 px-4 py-3 sm:grid-cols-4 sm:px-5">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            Places
          </p>
          <p
            class="text-lg font-semibold tabular-nums"
            :class="session && fillTone(session) === 'overdue' ? 'text-red-500 dark:text-red-400' : 'text-highlighted'"
          >
            {{ session ? fillLabel(session) : '—' }}
          </p>
        </div>
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            Came
          </p>
          <p class="text-lg font-semibold tabular-nums text-highlighted">
            {{ session?.attended ?? '—' }}
            <span
              v-if="session?.no_show"
              class="text-xs font-normal text-warning"
            >· {{ session.no_show }} no-show</span>
          </p>
        </div>
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            Paid
          </p>
          <p class="text-lg font-semibold tabular-nums text-highlighted">
            {{ session?.paid ?? '—' }}
          </p>
        </div>
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
            To pay
          </p>
          <p
            class="text-lg font-semibold tabular-nums"
            :class="session?.unpaid ? 'text-warning' : 'text-highlighted'"
            title="Came and have not paid"
          >
            {{ session?.unpaid ?? '—' }}
          </p>
        </div>
        <p
          v-if="session?.note"
          class="col-span-2 flex items-start gap-1.5 text-xs text-muted sm:col-span-4"
        >
          <UIcon
            name="i-lucide-sticky-note"
            class="mt-0.5 size-3.5 shrink-0"
          />
          <span class="whitespace-pre-line">{{ session.note }}</span>
        </p>
      </div>

      <StudioAddParticipant
        v-if="session && writable && !cancelled"
        :participants="participants"
        :booked="session.bookings.map(b => b.participant_id)"
        :busy="adding"
        @add="add"
      />

      <SheetCard
        title="People"
        icon="i-lucide-users"
        :count="session ? fillLabel(session) : null"
        :columns="COLUMNS"
        :headers="HEADERS"
        :loading="loading"
        :is-empty="!roster.length"
        :empty="loading ? 'Loading…' : 'Nobody yet — type a name above.'"
      >
        <template #actions>
          <UButton
            v-if="writable && stillBooked && !cancelled"
            icon="i-lucide-check-check"
            label="Everyone came"
            size="xs"
            color="neutral"
            variant="ghost"
            :loading="markingAll"
            :title="`Mark the ${stillBooked} still booked as came, and the session done`"
            @click="everyoneCame"
          />
        </template>

        <div
          v-for="booking in roster"
          :key="booking.id"
          class="px-4 py-2 sm:px-5"
          :class="[COLUMNS, booking.status === 'cancelled' ? 'opacity-60' : '']"
        >
          <span class="min-w-0">
            <span class="flex min-w-0 items-center gap-1.5">
              <NuxtLink
                :to="`/studio/participants/${booking.participant_id}`"
                class="truncate text-sm text-highlighted hover:underline"
                :class="booking.status === 'cancelled' ? 'line-through decoration-dimmed' : ''"
              >{{ booking.participant_name }}</NuxtLink>
              <span
                v-if="booking.participant_regular"
                class="shrink-0 rounded bg-primary/15 px-1 text-[10px] font-semibold text-primary"
                :title="`${booking.participant_visits} visits`"
              >Regular</span>
              <span
                v-else-if="booking.participant_visits === 0 && booking.status !== 'attended'"
                class="shrink-0 rounded bg-sky-500/15 px-1 text-[10px] font-semibold text-sky-600 dark:text-sky-400"
                title="Has not come before"
              >New</span>
            </span>
            <span
              v-if="booking.note"
              class="block truncate text-xs text-muted"
            >{{ booking.note }}</span>
            <span class="block truncate text-xs tabular-nums text-dimmed sm:hidden">{{ priceText(booking) }}</span>
          </span>

          <!-- Came? — one tap per answer -->
          <span
            class="grid grid-cols-4 gap-0.5 rounded-md bg-elevated/60 p-0.5"
            role="radiogroup"
            :aria-label="`${booking.participant_name}: came?`"
          >
            <button
              v-for="status in STATUS_ORDER"
              :key="status"
              type="button"
              role="radio"
              :aria-checked="booking.status === status"
              :aria-label="BOOKING_STATUSES[status].label"
              :title="BOOKING_STATUSES[status].label"
              :disabled="!writable"
              class="flex h-6 items-center justify-center rounded transition-colors disabled:cursor-default"
              :class="booking.status === status ? BOOKING_STATUSES[status].pill : 'text-dimmed hover:text-default'"
              @click="setStatus(booking, status)"
            >
              <UIcon
                :name="BOOKING_STATUSES[status].icon"
                class="size-3.5"
              />
            </button>
          </span>

          <span
            class="hidden truncate text-right text-sm tabular-nums sm:block"
            :class="booking.price === null ? 'text-dimmed' : 'text-default'"
          >{{ priceText(booking) }}</span>

          <!-- Paid — writes (or takes back) the line in Money -->
          <button
            type="button"
            class="flex h-6 w-full items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-colors disabled:cursor-default"
            :class="booking.paid
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : booking.status === 'attended'
                ? 'bg-amber-400/15 text-warning hover:bg-amber-400/25'
                : 'ring-1 ring-default text-dimmed hover:text-default'"
            :disabled="!writable || paying === booking.id || booking.status === 'cancelled'"
            :title="booking.paid ? (booking.money_entry_id ? 'Paid — in Money. Tap to unmark.' : 'Paid (no line in Money). Tap to unmark.') : 'Mark paid — adds the line to Money'"
            :aria-label="booking.paid ? 'Paid' : 'Mark paid'"
            @click="togglePaid(booking)"
          >
            <UIcon
              :name="paying === booking.id ? 'i-lucide-loader-circle' : booking.paid ? 'i-lucide-check' : 'i-lucide-banknote'"
              class="size-3.5 shrink-0"
              :class="paying === booking.id ? 'animate-spin' : ''"
            />
            <span class="hidden sm:inline">{{ booking.paid ? 'Paid' : 'Pay' }}</span>
          </button>

          <UButton
            v-if="writable"
            icon="i-lucide-ellipsis"
            color="neutral"
            variant="ghost"
            size="xs"
            class="justify-self-center"
            :aria-label="`${booking.participant_name}: price, note, take off`"
            @click="openBooking(booking)"
          />
          <span v-else />
        </div>
      </SheetCard>
    </template>

    <StudioBookingForm
      v-model:open="bookingOpen"
      :booking="editingBooking"
      @saved="bookingSaved"
      @removed="bookingRemoved"
    />
    <StudioSessionForm
      v-model:open="sessionOpen"
      :session="session"
      :programs="programs"
      :leaders="leaders"
      @saved="sessionSaved"
      @removed="sessionRemoved"
    />
  </AppPage>
</template>
