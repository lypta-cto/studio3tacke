<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { DtColumn, DtTab } from '~/utils/dataTable'
import type { Booking, BookingStatus, PaymentResult, SessionDetail } from '~/composables/useStudio'

/**
 * One session — the screen she has open in the studio, often on her phone,
 * to answer "who is coming, and who still owes?" (docs/ux-milica.md):
 *
 * 1. The top: the name, the day and time, who works it.
 * 2. One row of tiles, only what changes what she does: **Coming** 4 / 6
 *    ("Needs 1 more", "2 free", "Full") and **Owes** (what is still to pay,
 *    shown only when something is).
 * 3. **The people**: a row per booking — who, came?, the payment in words
 *    ("Paid", "Waiting for payment", "Paid 2,000 of 4,000") and **Mark
 *    paid**: one tap pays what they owe into the account she used last (its
 *    glyph beside it opens the others and "Other amount…"). A new guest who
 *    pays is confirmed by it (the server's rule). A row opens the booking.
 * 4. Below: the session's details (program, min – max, prices, note) and
 *    Edit, who works it, the money it made.
 *
 * One primary button, **Add person** (top right on a desk, at the thumb on a
 * phone; again in the empty list). Move, Mark done, Cancel and Delete are
 * quiet, in the "…" menu.
 */
const route = useRoute()
const api = useStudio()
const money = useMoney()
const schedule = useSchedule()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()
const { programs, ensure, categories, team, activeAccounts } = useLookups()
const paidInto = usePaidInto()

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
const when = computed(() => {
  const s = session.value
  if (!s) {
    return undefined
  }
  if (!s.starts_at) {
    return 'Date to be set'
  }
  return [
    `${weekdayLong(day.value)} ${longDate(day.value)} · ${timeOf(s.starts_at)}–${timeOf(s.ends_at)}`,
    relativeDay(day.value),
    slotTag(s.slot_label, s.starts_at)
  ].filter(Boolean).join(' · ')
})

const kind = computed(() => session.value?.program.kind ?? 'workshop')
const isEvent = computed(() => kind.value === 'event')
const isCourse = computed(() => kind.value === 'course')
const cancelled = computed(() => session.value?.status === 'cancelled')
const writable = computed(() => can('member'))
const canAdd = computed(() => !!session.value && writable.value && !cancelled.value)

const roster = computed(() => [...(session.value?.bookings ?? [])].sort((a, b) =>
  Number(a.status === 'cancelled') - Number(b.status === 'cancelled')
  || (a.client_name ?? '').localeCompare(b.client_name ?? '')
))
const live = computed(() => roster.value.filter(b => b.status !== 'cancelled'))
const stillBooked = computed(() => live.value.filter(b => b.status === 'booked').length)
/** "Everyone came" only on the day or after */
const heldOrToday = computed(() => !!day.value && day.value <= todayIso())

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

// --- The tiles: Coming, Owes ----------------------------------------------------------

const max = computed(() => session.value?.effective_capacity ?? null)

const comingFoot = computed(() => {
  const s = session.value
  if (!s) {
    return { alert: null as string | null, foot: ' ' }
  }
  if (s.status === 'cancelled') {
    return { alert: null, foot: 'Cancelled' }
  }
  if (s.state === 'below_min') {
    return needsPeople(s)
      ? { alert: needsMoreLabel(s), foot: null }
      : { alert: null, foot: `${needsMoreLabel(s)} to run` }
  }
  if (s.state === 'full' || (max.value && s.taken >= max.value)) {
    return { alert: null, foot: 'Full' }
  }
  return { alert: null, foot: max.value ? `${max.value - s.taken} free` : 'No limit' }
})

/** What each person still owes, and the sum (course classes are their block's, not counted here) */
const owing = computed(() => live.value.filter(b => !b.enrollment_id && paymentWords(b).owes > 0))
const owes = computed(() => owing.value.reduce((sum, b) => sum + paymentWords(b).owes, 0))
const currency = computed(() => session.value?.program.currency ?? 'RSD')

// --- The people ---------------------------------------------------------------------------

const tab = ref('all')

const tabs = computed<DtTab[]>(() => [
  { key: 'all', label: 'Coming', n: live.value.length },
  ...(roster.value.some(b => b.status === 'cancelled') ? [{ key: 'cancelled', label: 'Cancelled', n: roster.value.length - live.value.length, sep: true }] : [])
])

const visible = computed(() => tab.value === 'cancelled' ? roster.value.filter(b => b.status === 'cancelled') : live.value)

const columns: DtColumn<Booking>[] = [
  { key: 'who', label: 'Who', width: 260, flex: true, locked: true, freeze: true, sort: b => b.client_name, text: b => b.client_name },
  { key: 'came', label: 'Came', width: 140, sort: b => b.status, text: b => BOOKING_STATUSES[b.status].label },
  { key: 'payment', label: 'Payment', width: 200, sort: b => paymentWords(b).owes, text: b => paymentWords(b).label },
  { key: 'act', label: '', width: 168, locked: true, end: true }
]

function bookingLine(booking: Booking) {
  return [
    booking.enrollment_id ? (booking.is_makeup ? 'Make-up class' : 'Course class') : seatsLabel(booking.adults, booking.children),
    booking.program_name ? `as ${booking.program_name}` : null,
    !booking.enrollment_id && booking.total !== null ? formatMoney(booking.total, booking.currency) : null,
    booking.moves.length ? `moved from ${shortDate(dayOfIso(booking.moves.at(-1)!.from_starts_at))}` : null
  ].filter(Boolean).join(' · ')
}

/** Someone new, not paid: their seat is held until they pay */
function newGuest(booking: Booking) {
  return isPending(booking)
}

function openBooking(booking: Booking) {
  navigateTo(`/studio/bookings/${booking.id}`)
}

/** The row's quiet actions */
function rowMenu(b: Booking): DropdownMenuItem[] {
  if (!writable.value) {
    return [{ label: 'Open Booking', icon: 'i-lucide-ticket', onSelect: () => openBooking(b) }]
  }
  const owesHere = !b.enrollment_id && paymentWords(b).owes > 0 && b.status !== 'cancelled'
  return [
    ...(owesHere ? [{ label: 'Copy Payment Message', icon: 'i-lucide-clipboard-copy', onSelect: () => messageOf(b) }] : []),
    ...(isPending(b) ? [{ label: 'Confirm Without Payment', icon: 'i-lucide-badge-check', onSelect: () => confirmOf(b) }] : []),
    ...(!b.enrollment_id && b.status !== 'cancelled' && paymentWords(b).owes === 0 ? [{ label: 'Take a Payment…', icon: 'i-lucide-banknote', onSelect: () => payOf(b) }] : []),
    { label: 'Open Booking', icon: 'i-lucide-ticket', onSelect: () => openBooking(b) },
    ...(b.status !== 'cancelled' ? [{ label: 'Cancel Booking…', icon: 'i-lucide-user-minus', onSelect: () => cancelOf(b) }] : [])
  ]
}

/** Mark paid is offered for what is still due, on bookings (a course class is paid on its block) */
function canMarkPaid(b: Booking) {
  return writable.value && b.status !== 'cancelled' && !b.enrollment_id && paymentWords(b).owes > 0
}

// --- Mark paid: one tap ---------------------------------------------------------------------

const paying = ref<string | null>(null)

async function markPaid(b: Booking, accountId: string) {
  const owed = paymentWords(b).owes
  if (!owed || paying.value) {
    return
  }
  paying.value = b.id
  const wasPending = isPending(b)
  try {
    const result = await api.pay({ booking_id: b.id }, { amount: owed, account_id: accountId })
    paidInto.remember(accountId)
    const into = activeAccounts.value.find(a => a.id === accountId)?.name ?? 'Money'
    toast.add({
      title: `${b.client_name.split(' ')[0]} paid`,
      description: `${formatMoney(result.entry.amount, result.entry.currency)} into ${into}${result.warning ? ` · ${result.warning}` : ''}`,
      color: 'success',
      icon: 'i-lucide-check',
      actions: [{ label: 'Undo', color: 'neutral', variant: 'outline', onClick: () => { undoPaid(result.entry.id, b.id, wasPending) } }]
    })
    await refresh()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not mark it paid'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    paying.value = null
  }
}

/** Undo: the Money line goes; a new guest's booking waits for payment again */
async function undoPaid(entryId: string, bookingId: string, wasPending: boolean) {
  try {
    await money.remove(entryId)
    if (wasPending) {
      await schedule.unconfirmBooking(bookingId)
    }
    toast.add({ title: 'Payment taken back', color: 'neutral', icon: 'i-lucide-undo-2' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not undo it'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
  await refresh()
}

// --- Other amount (PayForm) -------------------------------------------------------------------

const payOpen = ref(false)
const payingFor = ref<Booking | null>(null)

function payOf(booking: Booking) {
  payingFor.value = booking
  payOpen.value = true
}

async function paid(_result: PaymentResult) {
  await refresh()
}

// --- Who came ---------------------------------------------------------------------------------

async function setStatus(booking: Booking, status: BookingStatus) {
  if (booking.status === status || !writable.value) {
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

// --- Waiting for payment: confirm by hand, the payment message -----------------------------------

async function confirmOf(booking: Booking) {
  try {
    const result = await schedule.confirmBooking(booking.id)
    replace(result.booking)
    toast.add({ title: `${booking.client_name} confirmed`, description: 'Their place no longer waits for the payment.', color: 'success', icon: 'i-lucide-badge-check' })
    await refresh()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not confirm it'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const messageOpen = ref(false)
const messaging = ref<Booking | null>(null)

function messageOf(booking: Booking) {
  messaging.value = booking
  messageOpen.value = true
}

// --- Adding, cancelling ---------------------------------------------------------------------------

const addOpen = ref(false)

const cancelOpen = ref(false)
const cancelling = ref<Booking | null>(null)

function cancelOf(booking: Booking) {
  cancelling.value = booking
  cancelOpen.value = true
}

const onSession = computed(() => live.value.map(b => b.client_id))

// --- Who works it ---------------------------------------------------------------------------------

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

// --- The session itself ---------------------------------------------------------------------------

const sessionOpen = ref(false)

function sessionSaved(detail: SessionDetail) {
  session.value = detail
  toast.add({ title: 'Session saved', color: 'success', icon: 'i-lucide-check' })
}

const calendarLink = computed(() => day.value ? `/studio/calendar?week=${weekStart(day.value)}&month=${day.value.slice(0, 7)}` : '/studio/calendar')

async function sessionRemoved() {
  toast.add({ title: 'Session deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await navigateTo(calendarLink.value)
}

async function setSessionStatus(status: 'done' | 'cancelled' | 'planned') {
  if (status === 'cancelled') {
    const ok = await confirm({
      title: 'Cancel this session?',
      description: 'It stays on the calendar, crossed out, and everyone on it is cancelled. Money is not given back by itself — refund it from each booking.',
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

/** A sheet over the page: the phone's floating button steps aside */
const sheetOpen = computed(() => addOpen.value || payOpen.value || cancelOpen.value || messageOpen.value || sessionOpen.value)

const sessionForm = useTemplateRef<{ remove: () => Promise<void> }>('sessionForm')

/** The quiet actions, in the "…" menu */
const pageMenu = computed<DropdownMenuItem[][]>(() => {
  const s = session.value
  if (!s || !writable.value) {
    return []
  }
  return [
    [
      ...(s.status !== 'cancelled' ? [{ label: 'Move to Another Day', icon: 'i-lucide-calendar-sync', onSelect: () => { sessionOpen.value = true } }] : []),
      ...(s.status === 'planned' ? [{ label: 'Mark as Done', icon: 'i-lucide-check', onSelect: () => setSessionStatus('done') }] : []),
      ...(s.status !== 'planned' ? [{ label: 'Back to Planned', icon: 'i-lucide-calendar-clock', onSelect: () => setSessionStatus('planned') }] : [])
    ],
    [
      ...(s.status !== 'cancelled' ? [{ label: 'Cancel Session…', icon: 'i-lucide-ban', color: 'error' as const, onSelect: () => setSessionStatus('cancelled') }] : []),
      { label: 'Delete Session…', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { sessionForm.value?.remove() } }
    ]
  ].filter(group => group.length)
})

const lengthMinutes = computed(() => {
  const s = session.value
  if (!s?.starts_at || !s.ends_at) {
    return null
  }
  return Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000)
})

const categoryName = (id: string | null) => categories.value.find(c => c.id === id)?.name ?? 'Expense'

function priceValue(own: number | null | undefined, effective: number | null | undefined, currency: string) {
  if (effective === null || effective === undefined) {
    return '—'
  }
  return `${formatMoney(effective, currency)}${own === null || own === undefined ? ' · the program’s' : ''}`
}
</script>

<template>
  <AppPage
    :title="title"
    :description="when"
    back="Calendar"
    :back-to="calendarLink"
    :add="false"
  >
    <template
      v-if="session"
      #actions
    >
      <UDropdownMenu
        v-if="pageMenu.length"
        :items="pageMenu"
        :content="{ align: 'end', sideOffset: 8 }"
      >
        <UButton
          icon="i-lucide-ellipsis"
          color="neutral"
          variant="ghost"
          square
          aria-label="More for this session"
        />
      </UDropdownMenu>
      <InkButton
        v-if="canAdd"
        icon="i-lucide-user-plus"
        label="Add person"
        class="max-lg:hidden"
        @click="addOpen = true"
      />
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
        style="--ax-kpis: 2"
      >
        <USkeleton
          v-for="n in 2"
          :key="n"
          class="h-28 rounded-card"
        />
      </div>
      <USkeleton class="h-64 w-full rounded-card" />
    </div>

    <template v-else-if="session">
      <!-- Who works it, what it is -->
      <div class="-mt-2 flex flex-wrap items-center gap-2">
        <span
          v-if="session.team.length"
          class="ax-status"
        >
          <CalendarFaces :team="session.team" />
          <span class="truncate">{{ session.team.map(t => t.name).join(', ') }}</span>
        </span>
        <StatusDot
          :color="tileColorOf(session.program.color)"
          :label="session.title ? session.program.name : programKindLabel(session.program.kind)"
        />
        <StatusDot
          v-if="session.status !== 'planned'"
          :tone="SESSION_STATUSES[session.status].tone"
          :label="SESSION_STATUSES[session.status].label"
        />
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
        description="Move each booking to another session, or cancel it with a refund."
      />

      <!-- One row: who comes, what is owed -->
      <div
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 2"
      >
        <KpiTile
          label="Coming"
          icon="i-lucide-users"
          color="tint"
          :value="max ? `${session.taken} / ${max}` : String(session.taken)"
          :alert="comingFoot.alert"
          :foot="comingFoot.foot"
        />
        <KpiTile
          v-if="owes > 0"
          label="Owes"
          icon="i-lucide-hand-coins"
          :value="formatMoney(owes, currency)"
          :foot="`${owing.length} ${owing.length === 1 ? 'person' : 'people'} to pay`"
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
        tabs-label="Which people"
        :row-class="(b: Booking) => b.status === 'cancelled' && 'opacity-60'"
        storage-key="session-people-v2"
        :export-name="`session-${day}`"
        @open="openBooking"
      >
        <template
          v-if="writable && !cancelled && stillBooked && heldOrToday"
          #tools
        >
          <button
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
                  v-else-if="newGuest(row)"
                  class="shrink-0 text-[11px] font-medium text-data-ink"
                  title="Someone new: their place is held until they pay"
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
        <template #cell-came="{ row }">
          <StudioAttendance
            v-if="row.status !== 'cancelled'"
            :model-value="row.status"
            :label="`${row.client_name}: came?`"
            :disabled="!writable"
            no-cancel
            @update:model-value="setStatus(row, $event)"
          />
          <span
            v-else
            class="dt-c__none"
          >—</span>
        </template>
        <template #cell-payment="{ row }">
          <StatusDot
            :tone="paymentWords(row).tone"
            :label="paymentWords(row).label"
            :title="paymentWords(row).title"
            bare
          />
        </template>
        <template #cell-act="{ row }">
          <span class="flex w-full items-center justify-end">
            <BookingMarkPaid
              v-if="canMarkPaid(row)"
              :name="row.client_name"
              :busy="paying === row.id"
              :more="rowMenu(row)"
              @pay="markPaid(row, $event)"
              @other="payOf(row)"
            />
            <UDropdownMenu
              v-else
              :items="rowMenu(row)"
              :content="{ align: 'end', sideOffset: 6 }"
            >
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="ghost"
                size="sm"
                square
                :aria-label="`More for ${row.client_name}`"
              />
            </UDropdownMenu>
          </span>
        </template>

        <!-- A phone: who and the payment in words, then came? and Mark paid -->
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
                    v-if="newGuest(row) && !row.client_regular"
                    class="shrink-0 text-[11px] font-medium text-data-ink"
                  >New</span>
                </span>
                <span class="block truncate text-[13px] text-ink-3">{{ bookingLine(row) }}</span>
              </span>
            </span>
            <span class="flex items-center gap-2">
              <StudioAttendance
                v-if="row.status !== 'cancelled'"
                :model-value="row.status"
                :label="`${row.client_name}: came?`"
                :disabled="!writable"
                no-cancel
                @update:model-value="setStatus(row, $event)"
              />
              <StatusDot
                v-if="!canMarkPaid(row)"
                class="min-w-0"
                :tone="paymentWords(row).tone"
                :label="paymentWords(row).label"
                bare
              />
              <span class="flex-1" />
              <BookingMarkPaid
                v-if="canMarkPaid(row)"
                :name="row.client_name"
                :busy="paying === row.id"
                :more="rowMenu(row)"
                @pay="markPaid(row, $event)"
                @other="payOf(row)"
              />
            </span>
            <span
              v-if="canMarkPaid(row)"
              class="-mt-1 text-[12px] text-ink-3"
            >{{ paymentWords(row).label }} · {{ formatMoney(paymentWords(row).owes, row.currency) }}</span>
          </span>
        </template>

        <template #empty>
          <EmptyState
            compact
            icon="i-lucide-user-plus"
            :title="roster.length ? 'Nobody here' : 'Nobody yet'"
            :description="roster.length ? undefined : (canAdd ? 'Add the first person — from the book or someone new.' : undefined)"
          >
            <UButton
              v-if="!roster.length && canAdd"
              label="Add person"
              icon="i-lucide-user-plus"
              color="neutral"
              variant="outline"
              @click="addOpen = true"
            />
          </EmptyState>
        </template>
      </DataTable>

      <!-- The session, who works it, the money -->
      <div class="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <ListSection header="Session">
            <ListRow
              :title="session.program.name"
              :subtitle="[programKindLabel(session.program.kind), lengthMinutes ? durationLabel(lengthMinutes) : null].filter(Boolean).join(' · ')"
            >
              <template #leading>
                <IconTile
                  :icon="programKindIcon(session.program.kind)"
                  :color="tileColorOf(session.program.color)"
                />
              </template>
            </ListRow>
            <ListRow
              title="People"
              :value="session.min_people && session.effective_capacity ? `${session.min_people} to ${session.effective_capacity}` : session.effective_capacity ? `up to ${session.effective_capacity}` : session.min_people ? `at least ${session.min_people}` : 'No limit'"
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
            <ListRow
              v-if="isCourse"
              title="Course blocks"
              subtitle="Members, classes left, make-ups"
              icon="i-lucide-layers"
              icon-color="teal"
              :to="`/studio/courses?program=${session.program_id}`"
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
            <ListRow
              v-if="writable"
              title="Edit Session"
              subtitle="Day and time, how many people, prices, note"
              icon="i-lucide-pencil"
              tint
              @click="sessionOpen = true"
            />
          </ListSection>
        </div>

        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <ListSection
            header="Who works it"
            padded
            footer="Counts toward their sessions in Settings → Team, and their pay later."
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
        </div>
      </div>

      <!-- A phone: the one primary button, at the thumb (in body, so `fixed` is the screen's; no z-index, so a row's menu opened later paints over it) -->
      <template v-if="canAdd">
        <div
          class="h-14 lg:hidden"
          aria-hidden="true"
        />
        <Teleport to="body">
          <div
            v-show="!sheetOpen"
            class="pointer-events-none fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom)+12px)] flex justify-center px-4 lg:hidden"
          >
            <button
              type="button"
              class="ax-ink-btn pointer-events-auto h-12! w-full max-w-sm justify-center rounded-full! text-[15px]! shadow-float"
              @click="addOpen = true"
            >
              <UIcon
                name="i-lucide-user-plus"
                class="size-[18px]"
              />
              Add person
            </button>
          </div>
        </Teleport>
      </template>
    </template>

    <StudioWalkIn
      v-model:open="addOpen"
      :session="session"
      :exclude="onSession"
      @saved="refresh"
    />
    <StudioPayForm
      v-model:open="payOpen"
      :target="payingFor ? { booking_id: payingFor.id } : null"
      :description="payingFor ? `${payingFor.client_name} · ${seatsLabel(payingFor.adults, payingFor.children)}` : undefined"
      :due="payingFor?.payment.due"
      :currency="payingFor?.currency"
      title="Other Amount"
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
