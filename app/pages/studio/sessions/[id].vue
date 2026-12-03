<script setup lang="ts">
import type { Booking, BookingResult, BookingStatus, PaymentResult, SessionDetail } from '~/composables/useStudio'

/**
 * One session — the screen she has open in the studio, often on her phone:
 * the group bookings (who pays, how many adults and children, the total,
 * paid or what is due), who came (a tap per group; per person on the
 * booking), Pay as the money comes in (cash or bank), who ran it (the team,
 * as chips), and what the session earned. A booking opens its own screen
 * for moving, cancelling seats with a refund, names and vouchers.
 *
 * "Add Person" (the nav bar and the bookings list) opens the walk-in sheet
 * with this session chosen: find or add them, seats, paid — a course's
 * session starts a block from this class instead. The full group form
 * (names, discount, note) stays one row below.
 *
 * On a phone one column; from xl two: the session's facts, who ran it and
 * what it earned on the left, the people on the right.
 */
const route = useRoute()
const api = useStudio()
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
  if (!s.starts_at) {
    return 'To schedule'
  }
  return `${weekdayLong(day.value)} ${longDate(day.value)} · ${timeOf(s.starts_at)}–${timeOf(s.ends_at)}`
})

const kind = computed(() => session.value?.program.kind ?? 'workshop')
const isEvent = computed(() => kind.value === 'event')
const isCourse = computed(() => kind.value === 'course')

const roster = computed(() => [...(session.value?.bookings ?? [])].sort((a, b) =>
  Number(a.status === 'cancelled') - Number(b.status === 'cancelled')
  || (a.client_name ?? '').localeCompare(b.client_name ?? '')
))

const stillBooked = computed(() => roster.value.filter(b => b.status === 'booked').length)
const cancelled = computed(() => session.value?.status === 'cancelled')
const writable = computed(() => can('member'))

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

// --- Who came ------------------------------------------------------------------------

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

// --- Booking, paying, cancelling ----------------------------------------------------

const bookingOpen = ref(false)

/* Add Person: the walk-in flow with this session chosen (find or add them, seats, paid) */
const walkInOpen = ref(false)

async function walkedIn() {
  await refresh()
}

async function booked(result: BookingResult) {
  toast.add({
    title: `${result.booking.client_name} booked`,
    description: result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} paid — in Money.` : seatsLabel(result.booking.adults, result.booking.children),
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

// --- Who ran it ---------------------------------------------------------------------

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
      toast.add({ title: apiErrorMessage(error, 'Could not change who ran it'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  }
})

// --- The session itself --------------------------------------------------------------

const sessionOpen = ref(false)

function sessionSaved(detail: SessionDetail) {
  session.value = detail
  toast.add({ title: 'Session saved', color: 'success', icon: 'i-lucide-check' })
}

async function sessionRemoved() {
  toast.add({ title: 'Session deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
  await navigateTo(day.value ? `/studio?week=${weekStart(day.value)}` : '/studio')
}

async function setSessionStatus(status: 'done' | 'cancelled' | 'planned') {
  if (status === 'cancelled') {
    const ok = await confirm({
      title: 'Cancel this session?',
      description: 'It stays on the agenda, crossed out, and its bookings are cancelled. Money is not given back by itself — refund it from each booking.',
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

function bookingLine(booking: Booking) {
  return [
    booking.enrollment_id ? (booking.is_makeup ? 'Make-up class' : 'Course block') : seatsLabel(booking.adults, booking.children),
    !booking.enrollment_id && booking.total !== null ? formatMoney(booking.total, booking.currency) : null,
    booking.moves.length ? `moved from ${shortDate(dayOfIso(booking.moves.at(-1)!.from_starts_at))}` : null
  ].filter(Boolean).join(' · ')
}
</script>

<template>
  <AppPage
    :title="title"
    :description="subtitle"
    back="Sessions"
    :back-to="day ? `/studio?week=${weekStart(day)}` : '/studio'"
  >
    <template
      v-if="session && writable && !cancelled"
      #actions
    >
      <UButton
        icon="i-lucide-user-plus"
        color="primary"
        variant="ghost"
        class="px-1.5 sm:px-2.5"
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
        to="/studio"
        label="Back to Sessions"
        variant="soft"
      />
    </EmptyState>

    <div
      v-else-if="loading && !session"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-14 w-full rounded-section" />
      <USkeleton class="h-32 w-full rounded-section" />
    </div>

    <template v-else-if="session">
      <UAlert
        v-if="cancelled"
        icon="i-lucide-ban"
        color="error"
        variant="subtle"
        title="This session is cancelled"
        description="Move its bookings to another session, or cancel them with a refund."
      />

      <div class="grid gap-7 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:items-start xl:gap-8">
        <!-- Left on a Mac: the session, who ran it, what it earned, changing it -->
        <div class="contents xl:flex xl:flex-col xl:gap-8">
          <!-- The program, the status (tap to change it) and the numbers -->
          <ListSection
            divided
            class="order-1 xl:order-none"
          >
            <ListRow
              :title="session.program.name"
              :subtitle="[programKindLabel(session.program.kind), lengthMinutes ? durationLabel(lengthMinutes) : null].filter(Boolean).join(' · ')"
              :chevron="writable"
              v-on="writable ? { click: () => { statusOpen = true } } : {}"
            >
              <template #leading>
                <StudioProgramDot
                  :color="session.program.color"
                  :icon="programKindIcon(session.program.kind)"
                />
              </template>
              <template #trailing>
                <span class="w-24 shrink-0">
                  <StatePill
                    :icon="SESSION_STATUSES[session.status].icon"
                    :label="SESSION_STATUSES[session.status].label"
                    :color="SESSION_STATUSES[session.status].pill"
                  />
                </span>
              </template>
            </ListRow>

            <div class="grid grid-cols-4 gap-2 px-4 py-3">
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Places
                </p>
                <p
                  class="truncate text-headline tabular-nums"
                  :class="fillTone(session) === 'overdue' ? 'text-money-out' : 'text-highlighted'"
                >
                  {{ fillLabel(session) }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Came
                </p>
                <p class="truncate text-headline tabular-nums text-highlighted">
                  {{ session.attended }}
                </p>
                <p
                  v-if="session.no_show"
                  class="truncate text-caption-1 text-warning"
                >
                  {{ session.no_show }} no-show
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Paid
                </p>
                <p class="truncate text-headline tabular-nums text-highlighted">
                  {{ session.paid }}/{{ session.booking_count }}
                </p>
              </div>
              <div
                class="min-w-0"
                title="Came and have not paid"
              >
                <p class="text-footnote text-muted">
                  To pay
                </p>
                <p
                  class="truncate text-headline tabular-nums"
                  :class="session.unpaid ? 'text-warning' : 'text-highlighted'"
                >
                  {{ session.unpaid }}
                </p>
              </div>
            </div>

            <ListRow
              v-if="session.rescheduled_from"
              title="Moved"
              icon="i-lucide-calendar-sync"
              :value="`from ${sessionWhen(session.rescheduled_from)}`"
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
              class="flex items-start gap-2 px-4 py-3 text-subhead text-muted"
            >
              <UIcon
                name="i-lucide-sticky-note"
                class="mt-0.5 size-4 shrink-0"
              />
              <span class="whitespace-pre-line">{{ session.note }}</span>
            </p>
          </ListSection>

          <!-- Who ran it -->
          <ListSection
            class="order-3 xl:order-none"
            header="Who ran it"
            padded
            footer="Counts toward their sessions in Settings → Team."
          >
            <StudioTeamChips
              v-if="writable"
              v-model="teamIds"
            />
            <p
              v-else
              class="text-body text-highlighted"
            >
              {{ teamLabel(session) || '—' }}
            </p>
            <p
              v-if="session.led_by && !session.team.length"
              class="mt-2 text-footnote text-muted"
            >
              Led by {{ session.led_by }} (typed before the team list).
            </p>
          </ListSection>

          <!-- What it earned -->
          <ListSection
            v-if="session.money.length || session.costs.length"
            class="order-4 xl:order-none"
            header="Money"
            divided
          >
            <div
              v-for="m in session.money"
              :key="m.currency"
              class="grid grid-cols-3 gap-2 px-4 py-3"
            >
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  In
                </p>
                <p class="truncate text-callout font-semibold tabular-nums text-money-in sm:text-headline">
                  {{ formatNumber(m.income) }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Costs
                </p>
                <p class="truncate text-callout font-semibold tabular-nums text-money-out sm:text-headline">
                  {{ formatNumber(m.costs) }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Result
                </p>
                <p
                  class="truncate text-callout font-semibold tabular-nums sm:text-headline"
                  :class="m.result < 0 ? 'text-money-out' : 'text-highlighted'"
                >
                  {{ formatSigned(m.result) }} <span class="text-caption-1 font-normal text-muted">{{ m.currency }}</span>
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
                <span class="text-money-out">−{{ formatMoney(cost.amount, cost.currency) }}</span>
              </template>
            </ListRow>
          </ListSection>

          <!-- Changing the session itself -->
          <ListSection
            v-if="writable"
            class="order-5 xl:order-none"
          >
            <ListRow
              title="Edit Session"
              icon="i-lucide-pencil"
              tint
              @click="sessionOpen = true"
            />
            <ListRow
              title="Change Status"
              icon="i-lucide-circle-dot"
              tint
              @click="statusOpen = true"
            />
          </ListSection>
          <ListSection
            v-if="writable"
            class="order-6 xl:order-none"
          >
            <ListRow
              title="Delete Session"
              destructive
              @click="sessionForm?.remove()"
            />
          </ListSection>
        </div>

        <!-- Right on a Mac: the people -->
        <div class="contents xl:flex xl:flex-col xl:gap-8">
          <!-- The bookings: a row per group order -->
          <ListSection
            class="order-2 xl:order-none"
            :footer="writable && !cancelled && roster.length ? 'Tap a booking to move it, cancel seats with a refund, add names or redeem a voucher.' : undefined"
          >
            <template #header>
              {{ isCourse ? 'Classes' : 'Bookings' }} · {{ session.booking_count }}
            </template>
            <template
              v-if="writable && stillBooked && !cancelled"
              #actions
            >
              <UButton
                label="Everyone Came"
                icon="i-lucide-check-check"
                color="primary"
                variant="link"
                size="sm"
                class="px-0 font-normal"
                :loading="markingAll"
                @click="everyoneCame"
              />
            </template>

            <div
              v-for="booking in roster"
              :key="booking.id"
              class="group/row flex items-start gap-3 ps-4"
              :class="booking.status === 'cancelled' ? 'opacity-60' : ''"
            >
              <NuxtLink
                :to="`/studio/bookings/${booking.id}`"
                class="mt-2.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(#a5abb9,#858994)] text-[13px] font-semibold text-white lg:size-8"
                :aria-label="`Open ${booking.client_name}’s booking`"
              >{{ initialsOf(booking.client_name) }}</NuxtLink>

              <div class="flex min-w-0 flex-1 flex-col gap-2 py-2.5 pe-4 shadow-[inset_0_-0.5px_0_var(--ui-border)] group-last/row:shadow-none sm:flex-row sm:items-center sm:gap-3">
                <NuxtLink
                  :to="`/studio/bookings/${booking.id}`"
                  class="s3t-pressable -my-1 min-w-0 flex-1 rounded-lg py-1 outline-none focus-visible:bg-elevated"
                >
                  <span class="flex min-w-0 items-center gap-1.5">
                    <span
                      class="truncate text-body text-highlighted"
                      :class="booking.status === 'cancelled' ? 'line-through decoration-dimmed' : ''"
                    >{{ booking.client_name }}</span>
                    <UIcon
                      v-if="booking.client_kind === 'company'"
                      name="i-lucide-building-2"
                      class="size-3.5 shrink-0 text-muted"
                    />
                    <span
                      v-if="booking.client_regular"
                      class="shrink-0 rounded-full bg-primary/12 px-1.5 text-caption-2 font-semibold text-primary"
                    >Regular</span>
                    <span
                      v-else-if="booking.client_visits === 0 && booking.status !== 'attended'"
                      class="shrink-0 rounded-full bg-sys-blue/12 px-1.5 text-caption-2 font-semibold text-sys-blue"
                    >New</span>
                    <UIcon
                      v-if="booking.vouchers.length"
                      name="i-lucide-gift"
                      class="size-3.5 shrink-0 text-sys-purple"
                      :title="booking.vouchers.map(v => v.code).join(', ')"
                    />
                  </span>
                  <span class="block truncate text-subhead tabular-nums text-muted">{{ bookingLine(booking) }}</span>
                </NuxtLink>

                <div class="flex shrink-0 items-center gap-2">
                  <StudioAttendance
                    :model-value="booking.status"
                    :label="`${booking.client_name}: came?`"
                    :disabled="!writable || booking.status === 'cancelled'"
                    @update:model-value="setStatus(booking, $event)"
                  />
                  <!-- Paid, or what is due: tap to take the payment -->
                  <button
                    type="button"
                    class="flex h-8 min-w-[5.5rem] shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-[13px] font-semibold tabular-nums transition-colors disabled:cursor-default lg:h-7"
                    :class="booking.paid
                      ? 'bg-money-in/14 text-money-in'
                      : booking.payment.status === 'partly_paid' || booking.status === 'attended'
                        ? 'bg-sys-orange/16 text-warning'
                        : 'text-primary ring-1 ring-inset ring-primary/40'"
                    :disabled="!writable || booking.paid || booking.status === 'cancelled'"
                    :title="paymentPill(booking.payment, booking.currency, booking.marked_paid).title"
                    @click="payOf(booking)"
                  >
                    <UIcon
                      :name="booking.paid ? paymentPill(booking.payment, booking.currency, booking.marked_paid).icon : 'i-lucide-banknote'"
                      class="size-4 shrink-0"
                    />
                    {{ booking.paid ? paymentPill(booking.payment, booking.currency, booking.marked_paid).label : booking.payment.due ? `Pay ${formatNumber(booking.payment.due)}` : 'Pay' }}
                  </button>
                </div>
              </div>
            </div>

            <p
              v-if="!roster.length"
              class="flex min-h-11 items-center px-4 text-subhead text-dimmed shadow-[inset_0_-0.5px_0_var(--ui-border)] last:shadow-none"
            >
              Nobody booked yet.
            </p>

            <ListRow
              v-if="writable && !cancelled"
              title="Add Person"
              :subtitle="isCourse ? 'A new course block from this class' : 'Find or add them, seats, paid'"
              icon="i-lucide-user-plus"
              tint
              @click="walkInOpen = true"
            />
            <ListRow
              v-if="writable && !cancelled && !isCourse"
              title="Group Booking"
              subtitle="Names, discount, a note"
              icon="i-lucide-users"
              tint
              @click="bookingOpen = true"
            />
            <ListRow
              v-if="writable && isCourse"
              title="Course blocks"
              subtitle="Enrol or book a make-up from the block"
              icon="i-lucide-layers"
              tint
              :to="`/studio/courses?program=${session.program_id}`"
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
      :exclude="session?.bookings.map(b => b.client_id)"
      @saved="booked"
    />
    <StudioWalkIn
      v-model:open="walkInOpen"
      title="Add Person"
      :session="session"
      :exclude="isCourse ? [] : session?.bookings.map(b => b.client_id)"
      @saved="walkedIn"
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
