<script setup lang="ts">
import type { AttendeeIn, BookingStatus, EventResult, SessionStatus, StudioEvent } from '~/composables/useStudio'

/**
 * One event, read like an iOS detail screen: the facts first (when, how
 * many, what was agreed, what came in), then who ordered it and its state,
 * the people coming (type names one after another; each becomes a
 * profile), who runs it; and on the other side its money — the advances and
 * the rest, "nothing more to pay", the costs spent on it (clay from the
 * advance, lunch for the team) and what it earned. Two columns on a Mac.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const toast = useToast()
const { confirm } = useConfirm()
const { ensure, refresh } = useLookups()

const id = computed(() => String(route.params.id))
const event = ref<StudioEvent | null>(null)
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    event.value = await api.event(id.value)
    team.value = event.value.session.team.map(t => t.id)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the event'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  ensure('team', 'accounts', 'categories', 'clients')
})

const writable = computed(() => can('member'))
const s = computed(() => event.value?.session ?? null)
const booking = computed(() => event.value?.booking ?? null)
const currency = computed(() => booking.value?.currency ?? s.value?.program.currency ?? 'RSD')
const status = computed<SessionStatus>(() => s.value?.status ?? 'planned')
const closed = computed(() => status.value === 'cancelled')

const name = computed(() => {
  if (!event.value || !s.value) {
    return 'Event'
  }
  return s.value.title || booking.value?.client_name || s.value.program.name
})

const kindLabel = computed(() => eventTypeLabel(event.value?.event_type))

// --- The facts ------------------------------------------------------------------------

const whenLine = computed(() => {
  if (!s.value) {
    return ''
  }
  if (!s.value.starts_at) {
    return 'Date to be set'
  }
  const day = dayOfIso(s.value.starts_at)
  return `${weekdayOf(day)} ${shortDate(day)}`
})

const timeLine = computed(() => {
  if (!s.value) {
    return ''
  }
  const length = s.value.duration_minutes ? durationLabel(s.value.duration_minutes) : null
  if (!s.value.starts_at) {
    return length ?? ''
  }
  return [`${timeOf(s.value.starts_at)}–${timeOf(s.value.ends_at)}`, length].filter(Boolean).join(' · ')
})

const named = computed(() => booking.value?.attendees.filter(a => a.effective_status !== 'cancelled') ?? [])

const peopleLine = computed(() => {
  const b = booking.value
  if (!b) {
    return '—'
  }
  return String(b.seats)
})

const peopleDetail = computed(() => {
  const b = booking.value
  if (!b) {
    return ''
  }
  const kinds = b.adults && b.children ? seatsLabel(b.adults, b.children) : null
  return [kinds, `${named.value.length} named`].filter(Boolean).join(' · ')
})

const priceDetail = computed(() => {
  const b = booking.value
  if (!b || b.total === null) {
    return 'Not agreed yet'
  }
  if (b.adult_price === null && b.child_price === null) {
    return 'One total'
  }
  if (b.children && b.child_price !== null && b.child_price !== b.adult_price) {
    return `${formatNumber(b.adult_price ?? 0)} adult · ${formatNumber(b.child_price)} child`
  }
  return `${formatNumber(b.adult_price ?? b.child_price ?? 0)} per person`
})

const paidValue = computed(() => event.value?.payment?.paid ?? 0)
const due = computed(() => {
  const payment = event.value?.payment
  if (!payment || payment.due === null || booking.value?.marked_paid || closed.value) {
    return null
  }
  return payment.due
})

const paidDetail = computed(() => {
  const payment = event.value?.payment
  if (!payment) {
    return ''
  }
  if (booking.value?.marked_paid) {
    return 'Nothing more to pay'
  }
  if (payment.status === 'paid') {
    return 'Paid in full'
  }
  if (due.value !== null && due.value > 0) {
    return `${formatMoney(due.value, currency.value)} due`
  }
  return payment.paid > 0 ? 'Advance' : 'Nothing yet'
})

const STATUS_PILL: Record<SessionStatus, { label: string, icon: string, tone: 'neutral' | 'done' | 'overdue' }> = {
  planned: { label: 'Planned', icon: 'i-lucide-calendar-clock', tone: 'neutral' },
  done: { label: 'Done', icon: 'i-lucide-check', tone: 'done' },
  cancelled: { label: 'Cancelled', icon: 'i-lucide-ban', tone: 'overdue' }
}

/** Today or past, still planned, with a date: time to say it happened */
const ready = computed(() => status.value === 'planned' && !!s.value?.starts_at && dayOfIso(s.value.starts_at) <= todayIso())

// --- Changes -------------------------------------------------------------------------

const busy = ref(false)

async function change(body: Parameters<typeof api.updateEvent>[1], done?: string) {
  if (!s.value || busy.value) {
    return
  }
  busy.value = true
  try {
    const result = await api.updateEvent(s.value.id, body)
    event.value = result.event
    team.value = result.event.session.team.map(t => t.id)
    if (result.warning) {
      toast.add({ title: done ?? 'Saved', description: result.warning, color: 'warning', icon: 'i-lucide-info' })
    } else if (done) {
      toast.add({ title: done, color: 'success', icon: 'i-lucide-check' })
    }
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the event'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    busy.value = false
  }
}

async function markDone() {
  await change({ status: 'done' }, 'Marked done — everyone came')
}

async function reopen() {
  await change({ status: 'planned' }, 'Open again')
}

async function cancelEvent() {
  const paid = event.value?.payment?.paid ?? 0
  const ok = await confirm({
    title: 'Cancel this event?',
    description: paid > 0
      ? `${formatMoney(paid, currency.value)} was paid for it. It stays in the book as income — refund it from Payments if it goes back.`
      : 'It stays in the list as cancelled.',
    confirmLabel: 'Cancel Event',
    cancelLabel: 'Keep',
    color: 'error'
  })
  if (ok) {
    await change({ status: 'cancelled' }, 'Event cancelled')
  }
}

async function removeEvent() {
  if (!s.value) {
    return
  }
  const ok = await confirm({
    title: 'Delete this event?',
    description: 'For an event made by mistake. The profiles made for it stay in People.',
    confirmLabel: 'Delete',
    color: 'error'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeEvent(s.value.id)
    toast.add({ title: 'Event deleted', color: 'success', icon: 'i-lucide-trash-2' })
    await navigateTo('/studio/events')
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the event'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function setSettled(value: boolean) {
  await change({ settled: value }, value ? 'Nothing more to pay' : 'Open for payment again')
}

// Who runs it: a tap saves
const team = ref<string[]>([])
watch(team, (value) => {
  if (!s.value || !writable.value) {
    return
  }
  const current = s.value.team.map(t => t.id)
  if (value.length === current.length && value.every(v => current.includes(v))) {
    return
  }
  change({ team_ids: value })
})

// --- People ------------------------------------------------------------------------------

const adding = ref(false)

async function addPeople(given: AttendeeIn[]) {
  if (!s.value) {
    return
  }
  adding.value = true
  try {
    const result = await api.addParticipants(s.value.id, given)
    event.value = result.event
    if (result.warning) {
      toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
    }
    refresh('clients')
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add the name'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    adding.value = false
  }
}

async function removePerson(attendeeId: string, person: string) {
  const ok = await confirm({
    title: `Take ${person} off?`,
    description: 'The name goes; the seat and the price stay. Their profile stays in People.',
    confirmLabel: 'Take Off',
    color: 'error'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeAttendee(attendeeId)
    await load()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not take the name off'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function setAttendance(attendeeId: string, value: BookingStatus) {
  try {
    await api.updateAttendee(attendeeId, { status: value })
    await load()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

// --- Sheets -----------------------------------------------------------------------------

const editOpen = ref(false)
const payOpen = ref(false)
const costOpen = ref(false)
const refundOpen = ref(false)

function edited(result: EventResult) {
  event.value = result.event
  team.value = result.event.session.team.map(t => t.id)
  toast.add({ title: 'Event saved', color: 'success', icon: 'i-lucide-check' })
}

const result = computed(() => event.value?.money.length
  ? event.value.money
  : [{ currency: currency.value, income: 0, costs: 0, result: 0 }])
</script>

<template>
  <AppPage
    :title="name"
    :description="s ? [kindLabel, s.title && booking ? booking.client_name : null].filter(Boolean).join(' · ') : undefined"
    back="Events"
    back-to="/studio/events"
  >
    <template
      v-if="writable && event"
      #actions
    >
      <UButton
        label="Edit"
        color="primary"
        variant="ghost"
        @click="editOpen = true"
      />
    </template>

    <EmptyState
      v-if="missing"
      icon="i-lucide-party-popper"
      title="No such event"
    />
    <div
      v-else-if="loading && !event"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-24 w-full rounded-section" />
      <USkeleton class="h-48 w-full rounded-section" />
    </div>

    <template v-else-if="event && s">
      <!-- The facts: when, how many, the price, what came in -->
      <ListSection>
        <div class="grid grid-cols-2 sm:grid-cols-4">
          <button
            type="button"
            class="s3t-pressable flex min-w-0 flex-col items-start px-4 py-3 text-start shadow-[inset_0_-0.5px_0_var(--ui-border)] sm:shadow-none"
            :disabled="!writable"
            @click="editOpen = true"
          >
            <span class="text-footnote text-muted">When</span>
            <span
              class="mt-0.5 truncate text-headline tabular-nums"
              :class="s.starts_at ? 'text-highlighted' : 'text-warning'"
            >{{ whenLine }}</span>
            <span class="truncate text-subhead tabular-nums text-muted">{{ timeLine || '—' }}</span>
          </button>
          <div class="flex min-w-0 flex-col px-4 py-3 shadow-[inset_0_-0.5px_0_var(--ui-border)] sm:shadow-none">
            <span class="text-footnote text-muted">People</span>
            <span class="mt-0.5 truncate text-headline tabular-nums text-highlighted">{{ peopleLine }}</span>
            <span class="truncate text-subhead text-muted">{{ peopleDetail || '—' }}</span>
          </div>
          <div class="flex min-w-0 flex-col px-4 py-3">
            <span class="text-footnote text-muted">Agreed</span>
            <span class="mt-0.5 truncate text-headline tabular-nums text-highlighted">{{ event.agreed === null ? '—' : formatMoney(event.agreed, currency) }}</span>
            <span class="truncate text-subhead text-muted">{{ priceDetail }}</span>
          </div>
          <div class="flex min-w-0 flex-col px-4 py-3">
            <span class="text-footnote text-muted">Paid</span>
            <span
              class="mt-0.5 truncate text-headline tabular-nums"
              :class="paidValue > 0 ? 'text-money-in' : 'text-highlighted'"
            >{{ formatMoney(paidValue, currency) }}</span>
            <span
              class="truncate text-subhead"
              :class="due !== null && due > 0 ? 'text-warning' : 'text-muted'"
            >{{ paidDetail }}</span>
          </div>
        </div>
      </ListSection>

      <div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
        <!-- The event -->
        <div class="flex min-w-0 flex-col gap-7 xl:gap-8">
          <ListSection>
            <ListRow
              title="Status"
            >
              <template #trailing>
                <span class="w-28 shrink-0">
                  <StatePill v-bind="STATUS_PILL[status]" />
                </span>
              </template>
            </ListRow>
            <ListRow
              v-if="booking"
              :title="booking.client_name"
              :subtitle="[booking.client_kind === 'company' ? 'Company' : 'Ordered it', booking.needs_invoice ? 'Needs invoice' : null].filter(Boolean).join(' · ')"
              :to="`/studio/clients/${booking.client_id}`"
            >
              <template #leading>
                <IconTile
                  :icon="booking.client_kind === 'company' ? 'i-lucide-building-2' : 'i-lucide-user-round'"
                  color="blue"
                />
              </template>
            </ListRow>
            <ListRow
              v-else-if="writable"
              title="Who Orders It"
              subtitle="Nobody yet — pick the company or person"
              icon="i-lucide-user-plus"
              tint
              @click="editOpen = true"
            />
            <ListRow
              v-if="s.note"
              :title="s.note"
              wrap
            >
              <template #leading>
                <UIcon
                  name="i-lucide-sticky-note"
                  class="size-[22px] shrink-0 text-dimmed lg:size-[18px]"
                />
              </template>
            </ListRow>
            <template v-if="writable">
              <ListRow
                v-if="ready"
                title="Mark as Done"
                subtitle="Everyone came"
                icon="i-lucide-circle-check"
                tint
                :disabled="busy"
                @click="markDone"
              />
              <ListRow
                v-else-if="status === 'planned' && !s.starts_at"
                title="Set the Day"
                icon="i-lucide-calendar-plus"
                tint
                @click="editOpen = true"
              />
              <ListRow
                v-if="status !== 'planned'"
                title="Open Again"
                :subtitle="status === 'done' ? 'Not done after all' : 'It is on after all'"
                icon="i-lucide-rotate-ccw"
                tint
                :disabled="busy"
                @click="reopen"
              />
            </template>
          </ListSection>

          <!-- The people coming -->
          <ListSection
            :header="booking ? `People · ${named.length} of ${booking.seats} named` : 'People'"
            :footer="booking ? 'Each name gets a profile in People, with this event in their history. More names than people adds people.' : 'Pick who orders it first.'"
          >
            <ListRow
              v-for="person in named"
              :key="person.id"
              :title="person.name"
              :subtitle="person.child ? 'Child' : undefined"
              :to="`/studio/clients/${person.client_id}`"
              :chevron="false"
            >
              <template #leading>
                <span
                  class="flex size-7 shrink-0 items-center justify-center rounded-full bg-elevated text-caption-1 font-semibold text-muted"
                  aria-hidden="true"
                >{{ initialsOf(person.name) }}</span>
              </template>
              <template
                v-if="writable"
                #trailing
              >
                <span
                  v-if="status === 'done'"
                  class="shrink-0"
                  @click.prevent.stop
                >
                  <StudioAttendance
                    :model-value="person.effective_status"
                    :label="`Did ${person.name} come?`"
                    no-cancel
                    @update:model-value="setAttendance(person.id, $event)"
                  />
                </span>
                <UButton
                  v-else-if="!closed"
                  icon="i-lucide-minus-circle"
                  color="error"
                  variant="ghost"
                  size="sm"
                  square
                  class="-me-2"
                  :aria-label="`Take ${person.name} off`"
                  @click.prevent.stop="removePerson(person.id, person.name)"
                />
              </template>
            </ListRow>
            <StudioEventPeopleInput
              v-if="writable && booking && !closed"
              :exclude="[booking.client_id, ...named.map(p => p.client_id)]"
              :children="event.event_type === 'birthday' || booking.children > 0"
              :child-by-default="event.event_type === 'birthday' && named.filter(p => p.child).length < booking.children"
              :busy="adding"
              @add="addPeople"
            />
            <p
              v-else-if="!named.length"
              class="flex min-h-11 items-center px-4 text-subhead text-dimmed"
            >
              No names yet.
            </p>
          </ListSection>

          <ListSection
            header="Who runs it"
            padded
          >
            <StudioTeamChips
              v-if="writable"
              v-model="team"
            />
            <p
              v-else
              class="text-body text-highlighted"
            >
              {{ teamLabel(s) || '—' }}
            </p>
          </ListSection>
        </div>

        <!-- Its money -->
        <div class="flex min-w-0 flex-col gap-7 xl:gap-8">
          <ListSection
            header="Payments"
            :footer="booking?.marked_paid ? 'Settled: nothing more is owed, whatever the agreed price.' : 'An advance is income the month it is paid.'"
          >
            <template
              v-if="event.payment && !closed"
              #actions
            >
              <span class="w-28">
                <StatePill v-bind="paymentPill(event.payment, currency, booking?.marked_paid)" />
              </span>
            </template>
            <ListRow
              title="Agreed"
              :subtitle="event.agreed !== null ? priceDetail : undefined"
              :value="event.agreed === null ? 'Not set' : formatMoney(event.agreed, currency)"
              numeric
            />
            <MoneyEntryRows
              :entries="event.advances"
              empty="No advance yet."
            />
            <ListRow
              v-if="due !== null && due > 0"
              title="Still due"
              :value="formatMoney(due, currency)"
              numeric
            />
            <template v-if="writable && booking">
              <ListRow
                v-if="!closed && event.payment?.status !== 'paid' && !booking.marked_paid"
                :title="event.advances.length ? 'Take the Rest' : 'Take an Advance'"
                icon="i-lucide-banknote"
                tint
                @click="payOpen = true"
              />
              <ListRow
                v-if="booking.marked_paid || (event.payment?.status !== 'paid' && paidValue > 0)"
                title="Nothing more to pay"
                subtitle="The advance was all"
              >
                <template #trailing>
                  <USwitch
                    :model-value="booking.marked_paid"
                    :disabled="busy"
                    aria-label="Nothing more to pay"
                    @update:model-value="setSettled(!!$event)"
                  />
                </template>
              </ListRow>
              <ListRow
                v-if="paidValue > 0"
                title="Refund"
                icon="i-lucide-undo-2"
                tint
                @click="refundOpen = true"
              />
            </template>
          </ListSection>

          <ListSection
            header="Costs"
            footer="Spent on this event — materials, lunch for the team. They come off what it earned."
          >
            <MoneyEntryRows
              :entries="event.costs"
              empty="No costs yet."
            />
            <ListRow
              v-if="writable"
              title="Add Cost"
              icon="i-lucide-plus"
              tint
              @click="costOpen = true"
            />
          </ListSection>

          <ListSection
            header="What it earned"
            divided
          >
            <div
              v-for="m in result"
              :key="m.currency"
              class="flex flex-col"
            >
              <div class="flex min-h-11 items-center justify-between gap-3 px-4 py-2 shadow-[inset_0_-0.5px_0_var(--ui-border)] lg:min-h-9">
                <span class="text-body text-highlighted">Paid</span>
                <span class="text-body tabular-nums text-money-in">{{ formatMoney(m.income, m.currency) }}</span>
              </div>
              <div class="flex min-h-11 items-center justify-between gap-3 px-4 py-2 shadow-[inset_0_-0.5px_0_var(--ui-border)] lg:min-h-9">
                <span class="text-body text-highlighted">Costs</span>
                <span class="text-body tabular-nums text-money-out">{{ m.costs ? `−${formatMoney(m.costs, m.currency)}` : formatMoney(0, m.currency) }}</span>
              </div>
              <div class="flex min-h-11 items-center justify-between gap-3 px-4 py-2 lg:min-h-9">
                <span class="text-headline text-highlighted">Result</span>
                <span
                  class="text-headline tabular-nums"
                  :class="m.result < 0 ? 'text-money-out' : 'text-highlighted'"
                >{{ formatSigned(m.result, m.currency) }}</span>
              </div>
            </div>
          </ListSection>

          <ListSection v-if="writable">
            <ListRow
              v-if="status !== 'cancelled'"
              title="Cancel Event"
              destructive
              :disabled="busy"
              @click="cancelEvent"
            />
            <ListRow
              v-if="!event.advances.length && !event.costs.length"
              title="Delete Event"
              destructive
              @click="removeEvent"
            />
          </ListSection>
        </div>
      </div>
    </template>

    <StudioEventForm
      v-model:open="editOpen"
      :event="event"
      @saved="edited"
    />
    <StudioPayForm
      v-model:open="payOpen"
      :target="booking ? { booking_id: booking.id } : null"
      :title="event?.advances.length ? 'Take the Rest' : 'Take an Advance'"
      :description="name"
      :due="due"
      :currency="currency"
      @saved="load"
    />
    <StudioRefundForm
      v-model:open="refundOpen"
      :target="booking ? { booking_id: booking.id } : null"
      :paid="paidValue"
      :currency="currency"
      @saved="load"
    />
    <MoneyLineForm
      v-model:open="costOpen"
      kind="expense"
      lock-kind
      :session-id="s?.id"
      :description="`A cost of ${name}`"
      @added="load"
    />
  </AppPage>
</template>
