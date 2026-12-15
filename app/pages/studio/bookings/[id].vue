<script setup lang="ts">
import type { Attendee, Booking, BookingResult, BookingStatus, SessionDetail } from '~/composables/useStudio'

/**
 * One booking (docs/style.md → A record page), in plain words
 * (docs/ux-milica.md): who pays and the session; the payment as she'd say
 * it ("Paid", "Waiting for payment", "Paid 2,000 of 4,000") with **Mark
 * paid** top right (one tap, into the account she used last); someone new
 * is "waiting for payment" until they pay or she confirms by hand (Copy
 * Payment Message fills the Settings text with the amount); the seats and
 * the price, the money lines, the people by name with who came, and where
 * it moved from. Then what happens to a booking: Move (the money stays
 * where it was paid), Cancel seats with a refund; Delete last, alone.
 */
const route = useRoute()
const api = useStudio()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()
const { refresh: refreshLookups, activeAccounts, ensure } = useLookups()
const money = useMoney()
const paidInto = usePaidInto()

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

onMounted(() => {
  load()
  ensure('accounts')
})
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
const schedule = useSchedule()

// --- Confirmation (v2: a new guest is pending until they pay) ---------------------

const confirming = ref(false)
const messageOpen = ref(false)

async function setConfirmation(next: 'confirmed' | 'pending') {
  if (!b.value) {
    return
  }
  confirming.value = true
  try {
    apply(next === 'confirmed' ? await schedule.confirmBooking(b.value.id) : await schedule.unconfirmBooking(b.value.id))
    toast.add(next === 'confirmed'
      ? { title: 'Confirmed', description: 'Their place no longer waits for the payment.', color: 'success', icon: 'i-lucide-badge-check' }
      : { title: 'Waiting for payment again', color: 'neutral', icon: 'i-lucide-hourglass' })
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not change that'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    confirming.value = false
  }
}

const pending = computed(() => !!b.value && isPending(b.value))
const b = computed(() => booking.value)
const isClass = computed(() => !!b.value?.enrollment_id)
const cancelled = computed(() => b.value?.status === 'cancelled')
const words = computed(() => b.value ? paymentWords(b.value) : null)
const owes = computed(() => !isClass.value && !cancelled.value ? words.value?.owes ?? 0 : 0)

// --- Mark paid: one tap, what is owed into the account used last ----------------------

const paying = ref(false)

async function markPaid(accountId: string) {
  const x = b.value
  if (!x || !owes.value || paying.value) {
    return
  }
  paying.value = true
  const wasPending = isPending(x)
  try {
    const result = await api.pay({ booking_id: x.id }, { amount: owes.value, account_id: accountId })
    paidInto.remember(accountId)
    const into = activeAccounts.value.find(a => a.id === accountId)?.name ?? 'Money'
    toast.add({
      title: 'Paid',
      description: `${formatMoney(result.entry.amount, result.entry.currency)} into ${into}${result.warning ? ` · ${result.warning}` : ''}`,
      color: 'success',
      icon: 'i-lucide-check',
      actions: [{ label: 'Undo', color: 'neutral', variant: 'outline', onClick: () => { undoPaid(result.entry.id, x.id, wasPending) } }]
    })
    await reload()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not mark it paid'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    paying.value = false
  }
}

/** Undo: the Money line goes; someone new waits for the payment again */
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
  await reload()
}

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
    :description="session ? `${sessionName(session)} · ${sessionWhen(session.starts_at)}${b?.program_name ? ` · as ${b.program_name}` : ''}` : undefined"
    back="Session"
    :back-to="b ? `/studio/sessions/${b.session_id}` : '/studio'"
  >
    <template
      v-if="b && writable && !cancelled"
      #actions
    >
      <UButton
        v-if="owes > 0"
        icon="i-lucide-clipboard-copy"
        color="neutral"
        variant="ghost"
        aria-label="Copy payment message"
        title="Copy payment message"
        @click="messageOpen = true"
      />
      <BookingMarkPaid
        v-if="owes > 0"
        :name="b.client_name"
        :busy="paying"
        @pay="markPaid"
        @other="payOpen = true"
      />
    </template>

    <EmptyState
      v-if="missing"
      icon="i-lucide-ticket-x"
      title="No such booking"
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
      v-else-if="loading && !b"
      class="flex flex-col gap-4"
    >
      <USkeleton class="h-24 w-full rounded-card" />
      <USkeleton class="h-48 w-full rounded-card" />
    </div>

    <template v-else-if="b">
      <!-- The state in one line: confirmation, paid, came -->
      <div class="-mt-2 flex flex-wrap items-center gap-2">
        <StatusDot
          v-if="cancelled"
          tone="quiet"
          label="Cancelled"
        />
        <StatusDot
          v-if="words && !cancelled"
          :tone="words.tone"
          :label="words.label"
          :title="words.title"
        />
        <StatusDot
          v-if="pending"
          tone="data"
          label="New — place held until they pay"
        />
        <StatusDot
          v-if="!cancelled"
          :tone="b.status === 'attended' ? 'done' : b.status === 'no_show' ? 'progress' : 'quiet'"
          :label="BOOKING_STATUSES[b.status].label"
        />
        <StatusDot
          v-if="b.client_regular"
          tone="quiet"
          label="Regular"
        />
      </div>

      <UAlert
        v-if="cancelled"
        icon="i-lucide-ban"
        color="error"
        variant="subtle"
        title="Cancelled"
        :description="b.payment.refunded ? `${formatMoney(b.payment.refunded, b.currency)} was refunded.` : undefined"
      />

      <!-- The figures: the price, and what is still to pay (only when something is) -->
      <div
        v-if="!isClass"
        class="ax-kpis ax-stagger"
        style="--ax-kpis: 2"
      >
        <KpiTile
          label="Price"
          icon="i-lucide-receipt"
          :value="b.total === null ? 'No price yet' : formatMoney(b.total, b.currency)"
          :count="b.total !== null"
          :foot="[seatsLabel(b.adults, b.children), b.discount_amount || b.discount_percent ? 'after the discount' : null].filter(Boolean).join(' · ')"
        />
        <KpiTile
          v-if="owes > 0"
          label="Still to pay"
          icon="i-lucide-hand-coins"
          :value="formatMoney(owes, b.currency)"
          :foot="b.payment.paid + b.payment.vouchers > 0 ? `${formatNumber(b.payment.paid + b.payment.vouchers)} paid so far` : 'Nothing paid yet'"
        />
      </div>

      <div class="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
          <!-- Who and where -->
          <ListSection>
            <ListRow
              :title="b.client_name"
              :subtitle="[b.client_kind === 'company' ? 'Company' : null, b.client_regular ? 'Regular' : null, `${b.client_visits} ${b.client_visits === 1 ? 'visit' : 'visits'}`].filter(Boolean).join(' · ')"
              :to="`/studio/clients/${b.client_id}`"
            >
              <template #leading>
                <span
                  class="ax-face size-8!"
                  aria-hidden="true"
                >{{ initialsOf(b.client_name) }}</span>
              </template>
            </ListRow>
            <ListRow
              v-if="session"
              :title="sessionName(session)"
              :subtitle="[sessionWhen(session.starts_at), b.program_name ? `booked as ${b.program_name}` : null].filter(Boolean).join(' · ')"
              :to="`/studio/sessions/${session.id}`"
            >
              <template #leading>
                <IconTile
                  :icon="programKindIcon(session.program.kind)"
                  :color="tileColorOf(session.program.color)"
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

          <!-- Someone new: their place waits for the payment -->
          <ListSection
            v-if="!cancelled && !isClass"
            header="Place"
            :footer="pending
              ? 'Someone new holds their place by paying in advance. Paying in full confirms it by itself.'
              : 'Confirmed: they paid, came or paid before, or you confirmed it.'"
          >
            <ListRow
              :title="pending ? 'Waiting for payment' : 'Confirmed'"
              :subtitle="pending ? 'The place is held meanwhile' : undefined"
            >
              <template #leading>
                <StatusDot :tone="pending ? 'data' : 'done'" />
              </template>
            </ListRow>
            <template v-if="writable">
              <ListRow
                v-if="pending"
                title="Copy Payment Message"
                :subtitle="b.payment.due ? `With ${formatMoney(b.payment.due, b.currency)} filled in` : 'From Settings'"
                icon="i-lucide-clipboard-copy"
                tint
                @click="messageOpen = true"
              />
              <ListRow
                v-if="pending"
                title="Confirm Without Payment"
                subtitle="Paid outside the app, or you trust them"
                icon="i-lucide-badge-check"
                tint
                :disabled="confirming"
                @click="setConfirmation('confirmed')"
              />
              <ListRow
                v-else
                title="Back to Waiting for Payment"
                icon="i-lucide-hourglass"
                tint
                :disabled="confirming"
                @click="setConfirmation('pending')"
              />
            </template>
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
            <ListRow title="Total">
              <template #value>
                <span class="font-mono font-medium text-ink">{{ b.total === null ? 'No price' : formatMoney(b.total, b.currency) }}</span>
              </template>
            </ListRow>
            <ListRow
              v-if="writable && !cancelled"
              title="Edit Seats and Price"
              icon="i-lucide-pencil"
              tint
              @click="editOpen = true"
            />
          </ListSection>

          <!-- Money -->
          <ListSection
            v-if="!isClass"
            header="Payment"
          >
            <template
              v-if="words"
              #actions
            >
              <StatusDot
                :tone="words.tone"
                :label="words.label"
                :title="words.title"
                bare
              />
            </template>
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
            <p
              v-if="!b.payments.length && !b.vouchers.length"
              class="flex min-h-11 items-center px-4 text-subhead text-ink-3 not-last:shadow-[inset_0_-1px_0_var(--wb-line)]"
            >
              Nothing paid yet.
            </p>
            <template v-if="writable && !cancelled">
              <ListRow
                title="Other Amount…"
                :subtitle="owes > 0 ? 'A part payment, another day or account' : 'An extra payment'"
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

        <div class="flex min-w-0 flex-col gap-4 lg:gap-5">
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
                  class="ax-face size-8!"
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
                <StatusDot
                  v-else
                  tone="quiet"
                  label="Cancelled"
                  bare
                />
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
            <p class="whitespace-pre-line text-body text-ink">
              {{ b.note }}
            </p>
          </ListSection>

          <ListSection v-if="writable && !cancelled">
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
      title="Other Amount"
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
    <BookingPaymentMessage
      v-model:open="messageOpen"
      :booking="b"
      :session="session"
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
