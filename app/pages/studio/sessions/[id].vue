<script setup lang="ts">
import type { DtColumn, DtTab } from '~/utils/dataTable'
import type { Booking, BookingResult, BookingStatus, PaymentResult, SessionDetail } from '~/composables/useStudio'

/**
 * One session — the screen she has open in the studio, often on her phone
 * (docs/style.md → A record page):
 *
 * 1. The header: the type, the day and time, the slot, who works it.
 * 2. KPI tiles: booked / max, the minimum (below it in the alert colour),
 *    paid, pending (booked, waiting for the advance payment — "čeka
 *    uplatu"; v2-spec, Booking and confirmation).
 * 3. The people as one sheet: a row per group booking with its seats, its
 *    confirmation (pending / confirmed), who came, and paid or what is due.
 *    A pending row has Confirm and "Copy payment instructions" (the text
 *    from Settings with the amount filled in). Add Person (the walk-in
 *    sheet with this session chosen), a group booking, a make-up class (a
 *    course member, on a workshop or another class of the course), a
 *    workshop guest on a course's free seat.
 * 4. The session's facts (min / max / prices are edited in its sheet), who
 *    works it (team chips), what it earned; Delete last, alone.
 */
const route = useRoute()
const api = useStudio()
const schedule = useSchedule()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()
const { programs, ensure, categories, team } = useLookups()

const id = computed(() => String(route.params.id))

const session = ref<SessionDetail | null>(null)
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

onMounted(() => {
  load()
  ensure('programs', 'team', 'categories', 'accounts')
})
watch(id, () => {
  loading.value = true
  load()
})

const day = computed(() => dayOfIso(session.value?.starts_at))
const title = computed(() => session.value ? sessionName(session.value) : 'Session')
const subtitle = computed(() => {
  const s = session.value
  if (!s) {
    return undefined
  }
  const when = s.starts_at ? `${weekdayLong(day.value)} ${longDate(day.value)} · ${timeOf(s.starts_at)}–${timeOf(s.ends_at)}` : 'To schedule'
  return [
    when,
    slotTag(s.slot_label, s.starts_at),
    s.title ? s.program.name : programKindLabel(s.program.kind),
    teamLabel(s)
  ].filter(Boolean).join(' · ')
})

const kind = computed(() => session.value?.program.kind ?? 'workshop')
const isEvent = computed(() => kind.value === 'event')
const isCourse = computed(() => kind.value === 'course')
const cancelled = computed(() => session.value?.status === 'cancelled')
const writable = computed(() => can('member'))

const roster = computed(() => [...(session.value?.bookings ?? [])].sort((a, b) =>
  Number(a.status === 'cancelled') - Number(b.status === 'cancelled')
  || Number(isPending(b)) - Number(isPending(a))
  || (a.client_name ?? '').localeCompare(b.client_name ?? '')
))

const stillBooked = computed(() => roster.value.filter(b => b.status === 'booked').length)

function replace(booking: Booking) {
  if (session.value) {
    session.value.bookings = session.value.bookings.map(b => (b.id === booking.id ? booking : b))
  }
}

async function refresh() {
  try {
    session.value = await api.session(id.value)
  } catch {
    // The change saved; stale counts are not worth a toast
  }
}

// --- The tiles --------------------------------------------------------------------

const max = computed(() => session.value?.effective_capacity ?? null)
const min = computed(() => session.value?.effective_min ?? session.value?.min_people ?? 1)

const minTile = computed(() => {
  const s = session.value
  if (!s) {
    return { value: '—', foot: ' ', alert: null as string | null }
  }
  const setMin = s.min_people ?? null
  switch (s.state) {
    case 'cancelled':
      return { value: 'Cancelled', foot: 'not held', alert: null }
    case 'below_min':
      // Red only when it is close enough to act on (the next 7 days)
      return needsPeople(s)
        ? { value: 'Below', foot: setMin ? `runs from ${setMin}` : 'nobody booked yet', alert: `${Math.max(0, min.value - s.taken)} more needed` }
        : { value: 'Open', foot: setMin ? `runs from ${setMin}` : 'nobody booked yet', alert: null }
    case 'full':
      return { value: 'Full', foot: setMin ? `min ${setMin} · max ${max.value}` : `max ${max.value}`, alert: null }
    default:
      return { value: 'OK', foot: setMin ? `min ${setMin} reached` : 'no min set', alert: null }
  }
})

const pendingBookings = computed(() => roster.value.filter(isPending))

// --- The people's sheet ---------------------------------------------------------------

const tab = ref('all')

const toPay = computed(() => roster.value.filter(b => b.status !== 'cancelled' && !b.paid && !b.enrollment_id))

const tabs = computed<DtTab[]>(() => [
  { key: 'all', label: 'All', n: roster.value.filter(b => b.status !== 'cancelled').length },
  // Shown while someone waits for their payment (or the tab is open)
  ...(pendingBookings.value.length || tab.value === 'pending' ? [{ key: 'pending', label: 'Pending', n: pendingBookings.value.length, dot: 'var(--ax-data)' }] : []),
  { key: 'unpaid', label: 'To pay', n: toPay.value.length },
  ...(roster.value.some(b => b.status === 'cancelled') ? [{ key: 'cancelled', label: 'Cancelled', n: roster.value.filter(b => b.status === 'cancelled').length, sep: true }] : [])
])

const visible = computed(() => {
  switch (tab.value) {
    case 'pending':
      return pendingBookings.value
    case 'unpaid':
      return toPay.value
    case 'cancelled':
      return roster.value.filter(b => b.status === 'cancelled')
    default:
      return roster.value.filter(b => b.status !== 'cancelled')
  }
})

const columns = computed<DtColumn<Booking>[]>(() => [
  { key: 'who', label: 'Who', width: 240, flex: true, locked: true, freeze: true, sort: b => b.client_name, text: b => b.client_name },
  { key: 'seats', label: 'Seats', width: 110, sort: b => b.seats, text: b => b.enrollment_id ? (b.is_makeup ? 'Make-up' : 'Course class') : seatsLabel(b.adults, b.children) },
  { key: 'total', label: 'Total', width: 110, align: 'right', sort: b => b.total ?? 0, text: b => b.total === null || b.enrollment_id ? '' : formatNumber(b.total) },
  { key: 'confirmation', label: 'Confirmed', width: 132, sort: b => (isPending(b) ? 0 : 1), text: b => (isPending(b) ? 'Pending' : b.status === 'cancelled' ? 'Cancelled' : 'Confirmed') },
  { key: 'came', label: 'Came', width: 150, sort: b => b.status, text: b => BOOKING_STATUSES[b.status].label },
  { key: 'paid', label: 'Paid', width: 124, sort: b => (b.paid ? 1 : 0), text: b => paymentPill(b.payment, b.currency, b.marked_paid).label },
  { key: 'act', label: '', width: 92, locked: true, end: true }
])

function bookingLine(booking: Booking) {
  return [
    booking.enrollment_id ? (booking.is_makeup ? 'Make-up class' : 'Course block') : seatsLabel(booking.adults, booking.children),
    booking.program_name ? `as ${booking.program_name}` : null,
    !booking.enrollment_id && booking.total !== null ? formatMoney(booking.total, booking.currency) : null,
    booking.moves.length ? `moved from ${shortDate(dayOfIso(booking.moves.at(-1)!.from_starts_at))}` : null
  ].filter(Boolean).join(' · ')
}

function confirmationDot(booking: Booking) {
  if (booking.status === 'cancelled') {
    return { tone: 'quiet' as const, label: 'Cancelled', title: 'Cancelled' }
  }
  return isPending(booking)
    ? { tone: 'data' as const, label: 'Pending', title: 'Čeka uplatu — new guest, waiting for the advance payment' }
    : { tone: 'done' as const, label: 'Confirmed', title: 'Confirmed: paid, a known guest, or confirmed by hand' }
}

function openBooking(booking: Booking) {
  navigateTo(`/studio/bookings/${booking.id}`)
}

// --- Who came -------------------------------------------------------------------------

async function setStatus(booking: Booking, status: BookingStatus) {
  if (booking.status === status || !writable.value) {
    return
  }
  if (status === 'cancelled') {
    cancelOf(booking)
    return
  }
  const before = booking.status
  replace({ ...booking, status })
  try {
    const result = await api.updateBooking(booking.id, { status })
    replace(result.booking)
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

// --- Confirmation -----------------------------------------------------------------------

const confirming = ref<string | null>(null)

async function confirmOf(booking: Booking) {
  confirming.value = booking.id
  try {
    const result = await schedule.confirmBooking(booking.id)
    replace(result.booking)
    toast.add({ title: `${booking.client_name} confirmed`, description: 'Their seats are no longer pending.', color: 'success', icon: 'i-lucide-badge-check' })
    await refresh()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not confirm it'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    confirming.value = null
  }
}

const messageOpen = ref(false)
const messaging = ref<Booking | null>(null)

function messageOf(booking: Booking) {
  messaging.value = booking
  messageOpen.value = true
}

// --- Booking, paying, cancelling ------------------------------------------------------

const bookingOpen = ref(false)
const guestOpen = ref(false)
const makeupOpen = ref(false)

/* Add Person: the walk-in flow with this session chosen (find or add them, seats, paid) */
const walkInOpen = ref(false)

async function booked(result: BookingResult) {
  toast.add({
    title: `${result.booking.client_name} booked`,
    description: [
      result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} paid — in Money.` : seatsLabel(result.booking.adults, result.booking.children),
      result.booking.confirmation === 'pending' ? 'Pending until they pay.' : null
    ].filter(Boolean).join(' '),
    color: 'success',
    icon: 'i-lucide-user-plus'
  })
  await refresh()
}

const payOpen = ref(false)
const paying = ref<Booking | null>(null)

function payOf(booking: Booking) {
  if (booking.enrollment_id) {
    navigateTo(`/studio/courses/${booking.enrollment_id}`)
    return
  }
  paying.value = booking
  payOpen.value = true
}

async function paid(_result: PaymentResult) {
  await refresh()
}

const cancelOpen = ref(false)
const cancelling = ref<Booking | null>(null)

function cancelOf(booking: Booking) {
  cancelling.value = booking
  cancelOpen.value = true
}

const onSession = computed(() => session.value?.bookings.filter(b => b.status !== 'cancelled').map(b => b.client_id) ?? [])

// --- Who works it -----------------------------------------------------------------------

const teamIds = computed({
  get: () => session.value?.team.map(t => t.id) ?? [],
  set: async (ids: string[]) => {
    if (!session.value) {
      return
    }
    const before = session.value.team
    session.value.team = team.value.filter(t => ids.includes(t.id)).map(t => ({ id: t.id, name: t.name, color: t.color }))
    try {
      session.value = await api.updateSession(id.value, { team_ids: ids })
    } catch (error) {
      session.value.team = before
      toast.add({ title: apiErrorMessage(error, 'Could not change who works it'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  }
})

// --- The session itself -------------------------------------------------------------------

const sessionOpen = ref(false)

function sessionSaved(detail: SessionDetail) {
  session.value = detail
  toast.add({ title: 'Session saved', color: 'success', icon: 'i-lucide-check' })
}

async function sessionRemoved() {
  toast.add({ title: 'Session deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await navigateTo(day.value ? `/studio/calendar?month=${day.value.slice(0, 7)}` : '/studio')
}

async function setSessionStatus(status: 'done' | 'cancelled' | 'planned') {
  if (status === 'cancelled') {
    const ok = await confirm({
      title: 'Cancel this session?',
      description: 'It stays on the calendar, crossed out, and its bookings are cancelled. Money is not given back by itself — refund it from each booking.',
      confirmLabel: 'Cancel Session',
      cancelLabel: 'Keep It',
      color: 'warning',
      icon: 'i-lucide-ban'
    })
    if (!ok) {
      return
    }
  }
  try {
    session.value = await api.updateSession(id.value, { status })
    if (session.value.warning) {
      toast.add({ title: 'Money is still on it', description: session.value.warning, color: 'warning', icon: 'i-lucide-hand-coins', duration: 10000 })
    }
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not change the session'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const statusOpen = ref(false)

const statusActions = computed(() => {
  const s = session.value
  if (!s) {
    return []
  }
  return [
    ...(s.status !== 'done' ? [{ label: 'Mark Done', icon: 'i-lucide-check', color: 'green' as const, onSelect: () => setSessionStatus('done') }] : []),
    ...(s.status !== 'planned' ? [{ label: 'Back to Planned', icon: 'i-lucide-calendar-clock', color: 'gray' as const, onSelect: () => setSessionStatus('planned') }] : []),
    ...(s.status !== 'cancelled' ? [{ label: 'Cancel Session', icon: 'i-lucide-ban', destructive: true, onSelect: () => setSessionStatus('cancelled') }] : [])
  ]
})

const sessionForm = useTemplateRef<{ remove: () => Promise<void> }>('sessionForm')

const lengthMinutes = computed(() => {
  const s = session.value
  if (!s?.starts_at || !s.ends_at) {
    return null
  }
  return Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000)
})

const categoryName = (id: string | null) => categories.value.find(c => c.id === id)?.name ?? 'Expense'

const STATUS_TONE = { planned: 'quiet', done: 'done', cancelled: 'alert' } as const

function priceValue(own: number | null | undefined, effective: number | null | undefined, currency: string) {
  if (effective === null || effective === undefined) {
    return '—'
  }
  return `${formatMoney(effective, currency)}${own === null || own === undefined ? ' · program’s' : ''}`
}
</script>

<template>
  <AppPage
    :title="title"
    :description="subtitle"
    back="Sessions"
    :back-to="day ? `/studio/calendar?month=${day.slice(0, 7)}` : '/studio'"
  >
    <template
      v-if="session && writable && !cancelled"
      #actions
    >
      <UButton
        icon="i-lucide-user-plus"
        color="neutral"
        variant="outline"
        class="max-sm:px-1.5"
        aria-label="Add Person"
        @click="walkInOpen = true"
      >
        <span class="max-sm:sr-only">Add Person</span>
      </UButton>
    </template>

    <EmptyState
      v-if="missing"
      icon="i-lucide-calendar-x"
      title="No such session"
      description="It may have been deleted."
    >
      <UButton
        to="/studio/calendar"
        label="Back to the Calendar"
        color="neutral"
        variant="outline"
      />
    </EmptyState>

    <div
      v-else-if="loading && !session"
      class="flex flex-col gap-4"
    >
      <div
        class="ax-kpis"
        style="--ax-kpis: 4"
      >
        <USkeleton
          v-for="n in 4"
          :key="n"
          class="h-28 rounded-card"
        />
      </div>
      <USkeleton class="h-64 w-full rounded-card" />
    </div>

    <template v-else-if="session">
      <!-- The facts in one line: program, status, who works it -->
      <div class="-mt-2 flex flex-wrap items-center gap-2">
        <StatusDot
          :color="tileColorOf(session.program.color)"
          :label="session.program.name"
        />
        <StatusDot
          :tone="STATUS_TONE[session.status]"
          :label="SESSION_STATUSES[session.status].label"
        />
        <span
          v-if="session.team.length"
          class="ax-status"
        >
          <CalendarFaces :team="session.team" />
          <span class="truncate">{{ session.team.map(t => t.name).join(', ') }}</span>
        </span>
        <span
          v-if="session.rescheduled_from"
          class="ax-status"
        >
          <UIcon
            name="i-lucide-calendar-sync"
            class="size-3.5 text-ink-3"
          />
          moved from {{ sessionWhen(session.rescheduled_from) }}
        </span>
      </div>

      <UAlert
        v-if="cancelled"
        icon="i-lucide-ban"
        color="error"
        variant="subtle"
        title="This session is cancelled"
        description="Move its bookings to another session, or cancel them with a refund."
      />

      <!-- The numbers -->
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 4"
      >
        <KpiTile
          label="Booked"
          icon="i-lucide-users"
          color="tint"
          :value="max ? `${session.taken} / ${max}` : String(session.taken)"
          :foot="[seatsLabel(session.adults ?? session.taken, session.children ?? 0), max ? `${Math.max(0, max - session.taken)} free` : 'no max'].join(' · ')"
        />
        <KpiTile
          label="Minimum"
          icon="i-lucide-gauge"
          :value="minTile.value"
          :count="false"
          :alert="minTile.alert"
          :foot="minTile.foot"
        />
        <KpiTile
          label="Paid"
          icon="i-lucide-banknote"
          color="green"
          :value="`${session.paid} / ${session.booking_count}`"
          :alert="session.unpaid ? `${session.unpaid} came, not paid` : null"
          :foot="session.unpaid ? undefined : session.booking_count ? 'bookings settled' : 'nobody yet'"
        />
        <KpiTile
          label="Pending"
          icon="i-lucide-hourglass"
          :value="session.pending ?? 0"
          :foot="session.pending ? `${session.pending_seats} ${session.pending_seats === 1 ? 'seat' : 'seats'} waiting for payment` : 'everyone confirmed'"
          :active="tab === 'pending'"
          @click="tab = tab === 'pending' ? 'all' : 'pending'"
        />
      </div>

      <!-- The people -->
      <DataTable
        v-model:tab="tab"
        class="ax-rise"
        style="--ax-i: 2"
        :rows="visible"
        :columns="columns"
        :row-key="(b: Booking) => b.id"
        :tabs="tabs"
        tabs-label="Which bookings"
        :row-class="(b: Booking) => b.status === 'cancelled' && 'opacity-60'"
        storage-key="session-people"
        :export-name="`session-${day}`"
        @open="openBooking"
      >
        <template #tools>
          <template v-if="writable && !cancelled">
            <UButton
              label="Add Person"
              icon="i-lucide-user-plus"
              color="primary"
              variant="soft"
              size="sm"
              class="rounded-full"
              @click="walkInOpen = true"
            />
            <button
              v-if="!isCourse"
              type="button"
              class="dt-pill"
              @click="bookingOpen = true"
            >
              <UIcon
                name="i-lucide-users"
                class="dt-ic"
              />
              Group Booking
            </button>
            <button
              v-if="!isEvent"
              type="button"
              class="dt-pill"
              title="A course member makes up a missed class here"
              @click="makeupOpen = true"
            >
              <UIcon
                name="i-lucide-calendar-sync"
                class="dt-ic"
              />
              Make-up Class
            </button>
            <button
              v-if="isCourse"
              type="button"
              class="dt-pill"
              title="A workshop guest on a free seat of the course"
              @click="guestOpen = true"
            >
              <UIcon
                name="i-lucide-hand"
                class="dt-ic"
              />
              Workshop Guest
            </button>
            <button
              v-if="stillBooked"
              type="button"
              class="dt-pill"
              :disabled="markingAll"
              @click="everyoneCame"
            >
              <UIcon
                :name="markingAll ? 'i-lucide-loader-circle' : 'i-lucide-check-check'"
                class="dt-ic"
                :class="markingAll && 'animate-spin'"
              />
              Everyone Came
            </button>
          </template>
        </template>

        <template #cell-who="{ row }">
          <span class="ax-cell">
            <span
              class="ax-face"
              aria-hidden="true"
            >{{ initialsOf(row.client_name) }}</span>
            <span class="min-w-0">
              <span class="flex min-w-0 items-center gap-1.5">
                <span
                  class="ax-cell__title"
                  :class="row.status === 'cancelled' && 'line-through decoration-(--wb-ink-3)'"
                >{{ row.client_name }}</span>
                <UIcon
                  v-if="row.client_kind === 'company'"
                  name="i-lucide-building-2"
                  class="size-3.5 shrink-0 text-ink-3"
                />
                <span
                  v-if="row.client_regular"
                  class="shrink-0 text-[11px] font-medium text-ink-3"
                >Regular</span>
                <span
                  v-else-if="row.client_visits === 0 && row.status !== 'attended'"
                  class="shrink-0 text-[11px] font-medium text-data-ink"
                >New</span>
                <UIcon
                  v-if="row.vouchers.length"
                  name="i-lucide-gift"
                  class="size-3.5 shrink-0 text-sys-purple"
                  :title="row.vouchers.map((v: { code: string }) => v.code).join(', ')"
                />
              </span>
              <span class="ax-cell__sub block">{{ bookingLine(row) }}</span>
            </span>
          </span>
        </template>
        <template #cell-total="{ row }">
          <span
            v-if="row.total !== null && !row.enrollment_id"
            class="font-mono text-[12.5px] text-ink"
          >{{ formatNumber(row.total) }}</span>
          <span
            v-else
            class="dt-c__none"
          >—</span>
        </template>
        <template #cell-confirmation="{ row }">
          <StatusDot
            v-bind="confirmationDot(row)"
            bare
          />
        </template>
        <template #cell-came="{ row }">
          <StudioAttendance
            :model-value="row.status"
            :label="`${row.client_name}: came?`"
            :disabled="!writable || row.status === 'cancelled'"
            no-cancel
            @update:model-value="setStatus(row, $event)"
          />
        </template>
        <template #cell-paid="{ row }">
          <button
            type="button"
            class="flex h-7 w-full items-center justify-center gap-1 rounded-full px-2 text-[12px] font-medium tabular-nums transition-colors disabled:cursor-default"
            :class="row.paid
              ? 'text-done'
              : row.payment.status === 'partly_paid' || row.status === 'attended'
                ? 'bg-panel text-amber shadow-[inset_0_0_0_1px_var(--wb-line-strong)]'
                : 'bg-panel text-ink shadow-[inset_0_0_0_1px_var(--wb-line-strong)] hover:bg-subtle'"
            :disabled="!writable || row.paid || row.status === 'cancelled'"
            :title="paymentPill(row.payment, row.currency, row.marked_paid).title"
            @click="payOf(row)"
          >
            <UIcon
              :name="row.paid ? paymentPill(row.payment, row.currency, row.marked_paid).icon : 'i-lucide-banknote'"
              class="size-3.5 shrink-0"
            />
            {{ row.paid ? paymentPill(row.payment, row.currency, row.marked_paid).label : row.enrollment_id ? 'Block' : row.payment.due ? `Pay ${formatNumber(row.payment.due)}` : 'Pay' }}
          </button>
        </template>
        <template #cell-act="{ row }">
          <span
            v-if="isPending(row) && writable"
            class="flex items-center gap-0.5"
          >
            <UButton
              icon="i-lucide-badge-check"
              color="neutral"
              variant="ghost"
              size="sm"
              square
              :loading="confirming === row.id"
              :aria-label="`Confirm ${row.client_name}`"
              title="Confirm — paid outside the app, or you trust them"
              @click="confirmOf(row)"
            />
            <UButton
              icon="i-lucide-clipboard-copy"
              color="neutral"
              variant="ghost"
              size="sm"
              square
              :aria-label="`Copy payment instructions for ${row.client_name}`"
              title="Copy payment instructions"
              @click="messageOf(row)"
            />
          </span>
        </template>

        <!-- A phone: who, what, then came? and paid -->
        <template #phone-row="{ row }">
          <span class="flex flex-col gap-2">
            <span class="flex items-center gap-3">
              <span
                class="ax-face size-8!"
                aria-hidden="true"
              >{{ initialsOf(row.client_name) }}</span>
              <span class="min-w-0 flex-1">
                <span class="flex min-w-0 items-center gap-1.5">
                  <span
                    class="truncate text-[15px] font-medium text-ink"
                    :class="row.status === 'cancelled' && 'line-through decoration-(--wb-ink-3)'"
                  >{{ row.client_name }}</span>
                  <span
                    v-if="row.client_visits === 0 && row.status !== 'attended' && !row.client_regular"
                    class="shrink-0 text-[11px] font-medium text-data-ink"
                  >New</span>
                </span>
                <span class="block truncate text-[13px] text-ink-3">{{ bookingLine(row) }}</span>
              </span>
              <StatusDot
                v-bind="confirmationDot(row)"
                bare
              />
            </span>
            <span class="flex items-center gap-2 ps-11">
              <StudioAttendance
                :model-value="row.status"
                :label="`${row.client_name}: came?`"
                :disabled="!writable || row.status === 'cancelled'"
                no-cancel
                @update:model-value="setStatus(row, $event)"
              />
              <span class="flex-1" />
              <template v-if="isPending(row) && writable">
                <button
                  type="button"
                  class="ax-icon-btn size-11!"
                  :aria-label="`Copy payment instructions for ${row.client_name}`"
                  @click="messageOf(row)"
                >
                  <UIcon
                    name="i-lucide-clipboard-copy"
                    class="ax-i"
                  />
                </button>
                <button
                  type="button"
                  class="ax-btn h-9! px-3!"
                  :disabled="confirming === row.id"
                  @click="confirmOf(row)"
                >
                  Confirm
                </button>
              </template>
              <button
                v-else
                type="button"
                class="ax-btn h-9! px-3!"
                :class="row.paid ? 'text-done!' : row.status === 'attended' ? 'text-amber!' : ''"
                :disabled="!writable || row.paid || row.status === 'cancelled'"
                @click="payOf(row)"
              >
                {{ row.paid ? paymentPill(row.payment, row.currency, row.marked_paid).label : row.enrollment_id ? 'Block' : row.payment.due ? `Pay ${formatNumber(row.payment.due)}` : 'Pay' }}
              </button>
            </span>
          </span>
        </template>

        <template #empty>
          <EmptyState
            compact
            icon="i-lucide-user-plus"
            :title="roster.length ? 'Nobody here' : 'Nobody booked yet'"
            :description="roster.length ? 'Pick another tab.' : (writable && !cancelled ? 'Add Person books someone — new or from the book.' : undefined)"
          >
            <UButton
              v-if="!roster.length && writable && !cancelled"
              label="Add Person"
              icon="i-lucide-user-plus"
              color="neutral"
              variant="outline"
              @click="walkInOpen = true"
            />
          </EmptyState>
        </template>

        <template #foot>
          <UIcon
            name="i-lucide-info"
            class="size-3.5"
          />
          A new guest is pending until they pay (it takes the seat). Confirm by hand when they paid outside the app. Tap a row to move, cancel seats or add names.
        </template>
      </DataTable>

      <!-- The session, who works it, the money -->
      <div class="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <ListSection header="Session">
            <ListRow
              :title="session.program.name"
              :subtitle="[programKindLabel(session.program.kind), lengthMinutes ? durationLabel(lengthMinutes) : null, slotTag(session.slot_label, session.starts_at) ? `slot ${session.slot_label}` : null].filter(Boolean).join(' · ')"
            >
              <template #leading>
                <IconTile
                  :icon="programKindIcon(session.program.kind)"
                  :color="tileColorOf(session.program.color)"
                />
              </template>
            </ListRow>
            <ListRow
              title="Min – max people"
              :value="`${session.min_people ?? '—'} – ${session.effective_capacity ?? '—'}`"
              numeric
            />
            <ListRow
              v-if="!isCourse"
              title="Adult"
              :value="priceValue(session.adult_price, session.effective_adult_price ?? session.program.price, session.program.currency)"
              numeric
            />
            <ListRow
              v-if="!isCourse"
              title="Child"
              :value="priceValue(session.child_price, session.effective_child_price ?? session.program.child_price ?? session.program.price, session.program.currency)"
              numeric
            />
            <ListRow
              v-if="isEvent"
              title="Event — agreed, advances, costs"
              icon="i-lucide-party-popper"
              icon-color="pink"
              :to="`/studio/events/${session.id}`"
            />
            <p
              v-if="session.note"
              class="flex items-start gap-2 px-4 py-3 text-subhead text-ink-2 not-last:shadow-[inset_0_-1px_0_var(--wb-line)]"
            >
              <UIcon
                name="i-lucide-sticky-note"
                class="mt-0.5 size-4 shrink-0 text-ink-3"
              />
              <span class="whitespace-pre-line">{{ session.note }}</span>
            </p>
            <template v-if="writable">
              <ListRow
                title="Edit Session"
                subtitle="Day and time, min and max, prices, note"
                icon="i-lucide-pencil"
                tint
                @click="sessionOpen = true"
              />
              <ListRow
                title="Change Status"
                :subtitle="SESSION_STATUSES[session.status].label"
                icon="i-lucide-circle-dot"
                tint
                @click="statusOpen = true"
              />
            </template>
          </ListSection>

          <ListSection
            header="Who works it"
            padded
            footer="Counts toward their sessions in Settings → Team, and their earnings later."
          >
            <StudioTeamChips
              v-if="writable"
              v-model="teamIds"
            />
            <p
              v-else
              class="text-body text-ink"
            >
              {{ teamLabel(session) || '—' }}
            </p>
            <p
              v-if="session.led_by && !session.team.length"
              class="mt-2 text-footnote text-ink-3"
            >
              Led by {{ session.led_by }} (typed before the team list).
            </p>
          </ListSection>
        </div>

        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <ListSection
            v-if="session.money.length || session.costs.length"
            header="Money"
            divided
          >
            <div
              v-for="m in session.money"
              :key="m.currency"
              class="grid grid-cols-3 gap-2 px-4 py-3"
            >
              <div class="min-w-0">
                <p class="text-[12px] text-ink-3">
                  In
                </p>
                <p class="truncate font-mono text-[15px] font-medium s3t-in">
                  +{{ formatNumber(m.income) }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-[12px] text-ink-3">
                  Costs
                </p>
                <p class="truncate font-mono text-[15px] font-medium s3t-out">
                  −{{ formatNumber(m.costs) }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-[12px] text-ink-3">
                  Result
                </p>
                <p
                  class="truncate font-mono text-[15px] font-medium"
                  :class="m.result < 0 ? 's3t-out' : 'text-ink'"
                >
                  {{ formatSigned(m.result) }} <span class="text-[11px] font-normal text-ink-3">{{ m.currency }}</span>
                </p>
              </div>
            </div>
            <ListRow
              v-for="cost in session.costs"
              :key="cost.id"
              :title="cost.note ?? categoryName(cost.category_id)"
              :subtitle="`${categoryName(cost.category_id)} · ${shortDate(cost.date)}`"
              icon="i-lucide-arrow-up-right"
              icon-color="red"
              :to="`/money?line=${cost.id}`"
              numeric
            >
              <template #value>
                <span class="font-mono s3t-out">−{{ formatMoney(cost.amount, cost.currency) }}</span>
              </template>
            </ListRow>
          </ListSection>

          <ListSection>
            <ListRow
              title="Calendar"
              :subtitle="day ? monthLabel(day.slice(0, 7)) : undefined"
              icon="i-lucide-calendar-range"
              icon-color="red"
              :to="day ? `/studio/calendar?month=${day.slice(0, 7)}` : '/studio/calendar'"
            />
            <ListRow
              v-if="isCourse"
              title="Course blocks"
              subtitle="Enrol, classes left, make-ups"
              icon="i-lucide-layers"
              icon-color="teal"
              :to="`/studio/courses?program=${session.program_id}`"
            />
          </ListSection>

          <ListSection
            v-if="writable"
            footer="Only a session nobody is booked on. One with people is cancelled instead."
          >
            <ListRow
              title="Delete Session"
              destructive
              @click="sessionForm?.remove()"
            />
          </ListSection>
        </div>
      </div>
    </template>

    <ActionSheet
      v-model:open="statusOpen"
      :title="session ? `${SESSION_STATUSES[session.status].label} — change to` : undefined"
      :actions="statusActions"
    />
    <StudioBookingForm
      v-model:open="bookingOpen"
      :session="session"
      :exclude="onSession"
      @saved="booked"
    />
    <StudioBookingForm
      v-model:open="guestOpen"
      :session="session"
      :exclude="onSession"
      as-workshop
      @saved="booked"
    />
    <ScheduleMakeupSheet
      v-model:open="makeupOpen"
      :session="session"
      :exclude="onSession"
      @saved="refresh"
    />
    <StudioWalkIn
      v-model:open="walkInOpen"
      title="Add Person"
      :session="session"
      :exclude="isCourse ? [] : onSession"
      @saved="refresh"
    />
    <StudioPayForm
      v-model:open="payOpen"
      :target="paying ? { booking_id: paying.id } : null"
      :description="paying ? `${paying.client_name} · ${seatsLabel(paying.adults, paying.children)}` : undefined"
      :due="paying?.payment.due"
      :currency="paying?.currency"
      @saved="paid"
    />
    <StudioCancelForm
      v-model:open="cancelOpen"
      :booking="cancelling"
      @saved="refresh"
    />
    <BookingPaymentMessage
      v-model:open="messageOpen"
      :booking="messaging"
      :session="session"
    />
    <StudioSessionForm
      ref="sessionForm"
      v-model:open="sessionOpen"
      :session="session"
      :programs="programs"
      @saved="sessionSaved"
      @removed="sessionRemoved"
    />
  </AppPage>
</template>
