<script setup lang="ts">
import type { Attendee, Booking, BookingResult, BookingStatus, SessionDetail } from '~/composables/useStudio'

/**
 * One group booking: who pays and the session, the seats and the price, the
 * money (paid, vouchers, refunded, due, every line), the people by name
 * with who came, and where it moved from. The actions are the things that
 * happen to a booking: Pay, Redeem a voucher, Move (the money stays where
 * it was paid), Cancel seats with a refund.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()
const { refresh: refreshLookups } = useLookups()

const id = computed(() => String(route.params.id))

const booking = ref<Booking | null>(null)
const session = ref<SessionDetail | null>(null)
const loading = ref(true)
const missing = ref(false)

async function load() {
  try {
    booking.value = (await api.booking(id.value)).booking
    session.value = await api.session(booking.value.session_id)
  } catch (error) {
    if ((error as { response?: { status?: number } })?.response?.status === 404) {
      missing.value = true
    } else {
      toast.add({ title: apiErrorMessage(error, 'Could not load the booking'), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(id, load)

function apply(result: BookingResult) {
  booking.value = result.booking
  if (result.warning) {
    toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
  }
  if (session.value?.id !== result.booking.session_id) {
    load()
  }
}

const writable = computed(() => can('member'))
const b = computed(() => booking.value)
const isClass = computed(() => !!b.value?.enrollment_id)
const cancelled = computed(() => b.value?.status === 'cancelled')
const pill = computed(() => b.value ? paymentPill(b.value.payment, b.value.currency, b.value.marked_paid) : null)

// --- Who came ----------------------------------------------------------------------

async function setStatus(status: BookingStatus) {
  if (!b.value || b.value.status === status) {
    return
  }
  try {
    apply(await api.updateBooking(b.value.id, { status }))
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not change that'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function setAttendee(attendee: Attendee, status: BookingStatus) {
  try {
    apply(await api.updateAttendee(attendee.id, { status: status === b.value?.status ? null : status }))
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not change that'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

async function removeAttendee(attendee: Attendee) {
  const ok = await confirm({ title: `Take ${attendee.name}’s name off?`, description: 'The seat stays on the booking; only the name goes.', confirmLabel: 'Take Off', color: 'error' })
  if (!ok) {
    return
  }
  try {
    apply(await api.removeAttendee(attendee.id))
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not take the name off'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

// --- Adding a name ---------------------------------------------------------------------

const nameOpen = ref(false)
const nameForm = reactive({ who: emptyClient(), child: false })
const addingName = ref(false)

function openName() {
  nameForm.who = emptyClient()
  const named = b.value?.attendees.filter(a => !a.child).length ?? 0
  nameForm.child = !!b.value && b.value.children > (b.value.attendees.filter(a => a.child).length) && named + (b.value.payer_attends ? 1 : 0) >= b.value.adults
  nameOpen.value = true
}

async function addName() {
  const who = clientRefOf(nameForm.who)
  if (!b.value || !who) {
    return
  }
  addingName.value = true
  try {
    apply(await api.addAttendees(b.value.id, [{ ...who, child: nameForm.child }]))
    nameOpen.value = false
    refreshLookups('clients')
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add the name'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    addingName.value = false
  }
}

// --- Sheets ----------------------------------------------------------------------------

const editOpen = ref(false)
const payOpen = ref(false)
const refundOpen = ref(false)
const moveOpen = ref(false)
const cancelOpen = ref(false)
const redeemOpen = ref(false)

async function reload() {
  if (b.value) {
    booking.value = (await api.booking(b.value.id)).booking
  }
}

async function remove() {
  if (!b.value) {
    return
  }
  const ok = await confirm({
    title: 'Delete this booking?',
    description: 'For a mistake only. Someone who cannot come is cancelled instead (with a refund), so it stays in their history.',
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.removeBooking(b.value.id)
    toast.add({ title: 'Booking deleted', color: 'neutral', icon: 'i-lucide-trash-2' })
    await navigateTo(`/studio/sessions/${b.value.session_id}`)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete the booking'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const priceRows = computed(() => {
  const x = b.value
  if (!x) {
    return []
  }
  const rows: { title: string, value: string }[] = []
  if (x.adult_price !== null) {
    rows.push({ title: `${x.adults} × adult`, value: formatMoney(x.adults * x.adult_price, x.currency) })
  }
  if (x.children && (x.child_price ?? x.adult_price) !== null) {
    rows.push({ title: `${x.children} × child`, value: formatMoney(x.children * (x.child_price ?? x.adult_price ?? 0), x.currency) })
  }
  const discount = x.subtotal !== null && x.total !== null ? x.subtotal - x.total : 0
  if (discount > 0) {
    rows.push({ title: x.discount_percent ? `Discount ${x.discount_percent}%` : 'Discount', value: `−${formatMoney(discount, x.currency)}` })
  }
  return rows
})
</script>

<template>
  <AppPage
    :title="b?.client_name ?? 'Booking'"
    :description="session ? `${sessionName(session)} · ${sessionWhen(session.starts_at)}` : undefined"
    back="Session"
    :back-to="b ? `/studio/sessions/${b.session_id}` : '/studio'"
  >
    <EmptyState
      v-if="missing"
      icon="i-lucide-ticket-x"
      title="No such booking"
      description="It may have been deleted."
    >
      <UButton
        to="/studio"
        label="Back to Sessions"
        variant="soft"
      />
    </EmptyState>

    <div
      v-else-if="loading && !b"
      class="flex flex-col gap-3"
    >
      <USkeleton class="h-14 w-full rounded-section" />
      <USkeleton class="h-32 w-full rounded-section" />
    </div>

    <template v-else-if="b">
      <UAlert
        v-if="cancelled"
        icon="i-lucide-ban"
        color="error"
        variant="subtle"
        title="Cancelled"
        :description="b.payment.refunded ? `${formatMoney(b.payment.refunded, b.currency)} was refunded.` : undefined"
      />

      <div class="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
        <div class="flex min-w-0 flex-col gap-7 xl:gap-8">
          <!-- Who and where -->
          <ListSection>
            <ListRow
              :title="b.client_name"
              :subtitle="[b.client_kind === 'company' ? 'Company' : null, b.client_regular ? 'Regular' : null, `${b.client_visits} ${b.client_visits === 1 ? 'visit' : 'visits'}`].filter(Boolean).join(' · ')"
              :to="`/studio/clients/${b.client_id}`"
            >
              <template #leading>
                <span
                  class="flex size-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(#a5abb9,#858994)] text-[13px] font-semibold text-white"
                  aria-hidden="true"
                >{{ initialsOf(b.client_name) }}</span>
              </template>
            </ListRow>
            <ListRow
              v-if="session"
              :title="sessionName(session)"
              :subtitle="sessionWhen(session.starts_at)"
              :to="`/studio/sessions/${session.id}`"
            >
              <template #leading>
                <StudioProgramDot
                  :color="session.program.color"
                  :icon="programKindIcon(session.program.kind)"
                />
              </template>
            </ListRow>
            <ListRow
              v-if="isClass"
              :title="b.is_makeup ? 'Make-up class of a course block' : 'Class of a course block'"
              icon="i-lucide-layers"
              icon-color="teal"
              :to="`/studio/courses/${b.enrollment_id}`"
            />
          </ListSection>

          <!-- Seats and price -->
          <ListSection
            v-if="!isClass"
            header="Seats and price"
          >
            <ListRow
              title="Seats"
              :value="seatsLabel(b.adults, b.children)"
            />
            <ListRow
              v-if="b.cancelled_adults || b.cancelled_children"
              title="Cancelled"
              :value="seatsLabel(b.cancelled_adults, b.cancelled_children)"
            />
            <ListRow
              v-for="row in priceRows"
              :key="row.title"
              :title="row.title"
              :value="row.value"
              numeric
            />
            <div class="flex items-center justify-between gap-3 px-4 py-3">
              <span class="text-headline text-highlighted">Total</span>
              <span class="text-headline tabular-nums text-highlighted">{{ b.total === null ? 'No price' : formatMoney(b.total, b.currency) }}</span>
            </div>
          </ListSection>

          <!-- Money -->
          <ListSection v-if="!isClass">
            <template #header>
              Payment
            </template>
            <template
              v-if="pill"
              #actions
            >
              <span class="w-24">
                <StatePill
                  :icon="pill.icon"
                  :label="pill.label"
                  :tone="pill.tone"
                  :title="pill.title"
                />
              </span>
            </template>
            <div class="grid grid-cols-3 gap-2 px-4 py-3 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Paid
                </p>
                <p class="truncate text-headline tabular-nums text-money-in">
                  {{ formatNumber(b.payment.paid) }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  {{ b.payment.refunded ? 'Refunded' : 'Vouchers' }}
                </p>
                <p
                  class="truncate text-headline tabular-nums"
                  :class="b.payment.refunded ? 'text-money-out' : 'text-highlighted'"
                >
                  {{ formatNumber(b.payment.refunded || b.payment.vouchers) }}
                </p>
              </div>
              <div class="min-w-0">
                <p class="text-footnote text-muted">
                  Due
                </p>
                <p
                  class="truncate text-headline tabular-nums"
                  :class="(b.payment.due ?? 0) > 0 ? 'text-warning' : 'text-highlighted'"
                >
                  {{ b.payment.due === null ? '—' : formatNumber(b.payment.due) }}
                </p>
              </div>
            </div>
            <MoneyEntryRows :entries="b.payments" />
            <ListRow
              v-for="voucher in b.vouchers"
              :key="voucher.id"
              :title="`Voucher ${voucher.code}`"
              subtitle="Redeemed — no new money"
              icon="i-lucide-gift"
              icon-color="purple"
              :to="`/studio/vouchers/${voucher.id}`"
              numeric
              :value="formatMoney(voucher.value, voucher.currency)"
            />
            <template v-if="writable && !cancelled">
              <ListRow
                v-if="!b.paid"
                :title="b.payment.due ? `Take Payment · ${formatMoney(b.payment.due, b.currency)}` : 'Take Payment'"
                icon="i-lucide-banknote"
                tint
                @click="payOpen = true"
              />
              <ListRow
                title="Redeem Voucher"
                icon="i-lucide-gift"
                tint
                @click="redeemOpen = true"
              />
            </template>
            <ListRow
              v-if="writable && b.payment.paid > 0"
              title="Refund"
              icon="i-lucide-undo-2"
              tint
              @click="refundOpen = true"
            />
          </ListSection>
        </div>
        <div class="flex min-w-0 flex-col gap-7 xl:gap-8">
          <!-- People -->
          <ListSection
            header="Who came"
            :footer="isClass ? undefined : 'Mark the group at once, or one person when they differ.'"
          >
            <ListRow
              :title="isClass ? b.client_name : 'The whole group'"
              :subtitle="isClass ? undefined : `${b.client_name}${b.payer_attends ? '' : ' (not coming)'} and the others`"
            >
              <template #trailing>
                <StudioAttendance
                  :model-value="b.status"
                  label="The group: came?"
                  :disabled="!writable || cancelled"
                  no-cancel
                  @update:model-value="setStatus"
                />
              </template>
            </ListRow>
            <ListRow
              v-for="person in b.attendees"
              :key="person.id"
              :title="person.name"
              :subtitle="[person.child ? 'Child' : 'Adult', person.status && person.status !== b.status ? 'own status' : null].filter(Boolean).join(' · ')"
              :class="person.effective_status === 'cancelled' ? 'opacity-60' : ''"
            >
              <template #leading>
                <NuxtLink
                  :to="`/studio/clients/${person.client_id}`"
                  class="flex size-8 shrink-0 items-center justify-center rounded-full bg-elevated text-[12px] font-semibold text-muted"
                  :aria-label="`${person.name}’s profile`"
                >{{ initialsOf(person.name) }}</NuxtLink>
              </template>
              <template #trailing>
                <StudioAttendance
                  v-if="person.effective_status !== 'cancelled'"
                  :model-value="person.effective_status"
                  :label="`${person.name}: came?`"
                  :disabled="!writable || cancelled"
                  no-cancel
                  @update:model-value="setAttendee(person, $event)"
                />
                <span
                  v-else
                  class="w-24"
                ><StatePill
                  icon="i-lucide-x"
                  label="Cancelled"
                  tone="overdue"
                /></span>
                <UButton
                  v-if="writable"
                  icon="i-lucide-x"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  square
                  :aria-label="`Take ${person.name}’s name off`"
                  @click="removeAttendee(person)"
                />
              </template>
            </ListRow>
            <ListRow
              v-if="writable && !cancelled && !isClass"
              title="Add Name"
              icon="i-lucide-user-plus"
              tint
              @click="openName"
            />
          </ListSection>

          <!-- Where it moved from -->
          <ListSection
            v-if="b.moves.length"
            header="Moved"
            footer="The money stays in the month it was paid."
          >
            <ListRow
              v-for="move in b.moves"
              :key="move.id"
              :title="`${sessionWhen(move.from_starts_at)} → ${sessionWhen(move.to_starts_at)}`"
              :subtitle="[`on ${shortDate(move.moved_at.slice(0, 10))}`, move.note].filter(Boolean).join(' · ')"
              icon="i-lucide-calendar-sync"
              icon-color="orange"
              wrap
            />
          </ListSection>

          <ListSection
            v-if="b.note"
            header="Note"
            padded
          >
            <p class="whitespace-pre-line text-body text-highlighted">
              {{ b.note }}
            </p>
          </ListSection>

          <ListSection v-if="writable && !cancelled">
            <ListRow
              v-if="!isClass"
              title="Edit Seats and Price"
              icon="i-lucide-pencil"
              tint
              @click="editOpen = true"
            />
            <ListRow
              title="Move to Another Session"
              icon="i-lucide-calendar-sync"
              tint
              @click="moveOpen = true"
            />
            <ListRow
              :title="b.adults + b.children > 1 ? 'Cancel Seats' : 'Cancel Booking'"
              icon="i-lucide-user-minus"
              tint
              @click="cancelOpen = true"
            />
          </ListSection>
          <ListSection
            v-if="writable"
            footer="For a mistake only — refused while money or a voucher hangs off it."
          >
            <ListRow
              title="Delete Booking"
              destructive
              @click="remove"
            />
          </ListSection>
        </div>
      </div>
    </template>

    <StudioBookingForm
      v-model:open="editOpen"
      :booking="b"
      :session="session"
      @saved="apply"
    />
    <StudioPayForm
      v-model:open="payOpen"
      :target="b ? { booking_id: b.id } : null"
      :description="b ? `${b.client_name} · ${seatsLabel(b.adults, b.children)}` : undefined"
      :due="b?.payment.due"
      :currency="b?.currency"
      @saved="reload"
    />
    <StudioRefundForm
      v-model:open="refundOpen"
      :target="b ? { booking_id: b.id } : null"
      :paid="b?.payment.paid ?? 0"
      :currency="b?.currency"
      :description="b?.client_name"
      @saved="reload"
    />
    <StudioMoveForm
      v-model:open="moveOpen"
      :booking="b"
      :session="session"
      @saved="apply"
    />
    <StudioCancelForm
      v-model:open="cancelOpen"
      :booking="b"
      @saved="apply"
    />
    <StudioRedeemForm
      v-model:open="redeemOpen"
      :target="b ? { booking_id: b.id } : null"
      :name="b?.client_name"
      @saved="reload"
    />

    <FormSlideover
      v-model:open="nameOpen"
      title="Add Name"
      submit-label="Add"
      :loading="addingName"
      :disabled="!clientRefOf(nameForm.who)"
      @submit="addName"
    >
      <StudioClientPicker
        v-model="nameForm.who"
        footer="One of the seats, by name — a profile you can reach later."
      />
      <ListSection>
        <FieldRow label="Child">
          <USwitch v-model="nameForm.child" />
        </FieldRow>
      </ListSection>
    </FormSlideover>
  </AppPage>
</template>
