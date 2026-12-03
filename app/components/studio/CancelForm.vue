<script setup lang="ts">
import type { Booking, BookingResult } from '~/composables/useStudio'

/**
 * Part of a group cannot come — "7 booked, one couldn't come, we refunded
 * her 4 000, 6 came": how many seats (or which of the named people), and
 * the money given back, cash or bank. The total follows; the refund is a
 * line of its own in Money, never a silent edit. All seats cancels the
 * whole booking.
 */
const props = defineProps<{
  booking: Booking | null
}>()

const emit = defineEmits<{ saved: [BookingResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()

const form = reactive({
  adults: 0 as number | null,
  children: 0 as number | null,
  attendee_ids: [] as string[],
  refund: false,
  amount: '',
  account_id: undefined as string | undefined,
  note: ''
})

/** A course class carries its block's payment: its money goes back on the block, not here */
const isClass = computed(() => !!props.booking?.enrollment_id)
const paid = computed(() => isClass.value ? 0 : props.booking?.payment.paid ?? 0)

watch(open, (isOpen) => {
  const b = props.booking
  if (!isOpen || !b) {
    return
  }
  const one = b.adults + b.children === 1
  Object.assign(form, {
    adults: one ? b.adults : (b.adults ? 1 : 0),
    children: one ? b.children : (b.adults ? 0 : 1),
    attendee_ids: [],
    refund: paid.value > 0,
    amount: '',
    account_id: undefined,
    note: ''
  })
})

const named = computed(() => (props.booking?.attendees ?? []).filter(a => a.effective_status !== 'cancelled'))

function toggle(id: string) {
  const attendee = named.value.find(a => a.id === id)
  if (!attendee) {
    return
  }
  const on = !form.attendee_ids.includes(id)
  form.attendee_ids = on ? [...form.attendee_ids, id] : form.attendee_ids.filter(a => a !== id)
  // The named people are seats too: the counts follow, at least as many as named
  const adults = named.value.filter(a => form.attendee_ids.includes(a.id) && !a.child).length
  const children = named.value.filter(a => form.attendee_ids.includes(a.id) && a.child).length
  form.adults = Math.max(adults, on ? (form.adults ?? 0) : adults)
  form.children = Math.max(children, on ? (form.children ?? 0) : children)
}

/** What those seats cost: the suggested refund (at most what was paid) */
const seatsValue = computed(() => {
  const b = props.booking
  if (!b) {
    return 0
  }
  const adult = b.adult_price ?? 0
  const child = b.child_price ?? adult
  let value = (form.adults ?? 0) * adult + (form.children ?? 0) * child
  if (b.discount_percent) {
    value = value * (1 - b.discount_percent / 100)
  }
  if (all.value && b.total !== null) {
    value = b.total
  }
  return Math.min(paid.value, Math.round(value * 100) / 100)
})

const all = computed(() => !!props.booking && (form.adults ?? 0) === props.booking.adults && (form.children ?? 0) === props.booking.children)

const refundAmount = computed(() => form.amount.trim() ? parseQuickAmount(form.amount).amount : seatsValue.value)

const problem = computed(() => {
  if (!props.booking) {
    return 'No booking'
  }
  if ((form.adults ?? 0) + (form.children ?? 0) < 1) {
    return 'How many cannot come?'
  }
  if (form.refund) {
    if (refundAmount.value === null || refundAmount.value <= 0) {
      return 'The refund is an amount above zero'
    }
    if (refundAmount.value > paid.value) {
      return `${formatMoney(paid.value, props.booking.currency)} was paid — at most that can go back`
    }
  }
  return null
})

const saving = ref(false)

async function save() {
  if (!props.booking || problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const result = await api.cancel(props.booking.id, {
      adults: form.adults ?? 0,
      children: form.children ?? 0,
      attendee_ids: form.attendee_ids,
      refund: form.refund ? { amount: refundAmount.value!, ...(form.account_id ? { account_id: form.account_id } : {}) } : null,
      note: form.note.trim() || null
    })
    toast.add({
      title: all.value ? 'Booking cancelled' : `${(form.adults ?? 0) + (form.children ?? 0)} cancelled`,
      description: result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} refunded — in Money.` : undefined,
      color: 'success',
      icon: 'i-lucide-undo-2'
    })
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not cancel'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="all ? 'Cancel Booking' : 'Cancel Seats'"
    :description="booking ? `${booking.client_name} · ${seatsLabel(booking.adults, booking.children)}` : undefined"
    :submit-label="all ? 'Cancel All' : 'Cancel Seats'"
    cancel-label="Back"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <ListSection
      v-if="booking"
      header="Who cannot come"
      :footer="all ? 'Every seat: the whole booking is cancelled.' : undefined"
    >
      <FieldRow
        v-if="booking.adults"
        label="Adults"
      >
        <UInputNumber
          v-model="form.adults"
          :min="0"
          :max="booking.adults"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Adults who cannot come"
        />
      </FieldRow>
      <FieldRow
        v-if="booking.children"
        label="Children"
      >
        <UInputNumber
          v-model="form.children"
          :min="0"
          :max="booking.children"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Children who cannot come"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      v-if="named.length"
      header="By name (optional)"
    >
      <ListRow
        v-for="person in named"
        :key="person.id"
        :title="person.name"
        :subtitle="person.child ? 'Child' : 'Adult'"
        :selected="form.attendee_ids.includes(person.id)"
        @click="toggle(person.id)"
      />
    </ListSection>

    <p
      v-if="booking && isClass"
      class="px-4 text-footnote text-muted"
    >
      A class cancelled in time frees a make-up — book it on the block's page. Money goes back from the block, if it does.
    </p>
    <ListSection
      v-if="booking && !isClass"
      header="Refund"
      :footer="paid > 0 ? `${formatMoney(paid, booking.currency)} was paid. The refund lowers the month’s income where it was paid.` : 'Nothing was paid — nothing to give back.'"
    >
      <FieldRow label="Give money back">
        <USwitch
          v-model="form.refund"
          :disabled="paid <= 0"
          aria-label="Give money back"
        />
      </FieldRow>
      <template v-if="form.refund">
        <FieldRow label="Amount">
          <UInput
            v-model="form.amount"
            variant="none"
            inputmode="decimal"
            :placeholder="formatNumber(seatsValue)"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums text-money-out placeholder:text-dimmed' }"
            aria-label="Refund amount"
          />
          <span class="ps-1.5 text-body text-muted">{{ booking.currency }}</span>
        </FieldRow>
        <div class="px-4 py-2.5">
          <MoneyAccountPicker v-model="form.account_id" />
        </div>
      </template>
    </ListSection>

    <ListSection>
      <FieldRow
        label="Note"
        stacked
      >
        <UTextarea
          v-model="form.note"
          variant="none"
          :rows="1"
          autoresize
          placeholder="Why (optional)"
          class="w-full"
          :ui="{ base: 'px-0' }"
        />
      </FieldRow>
    </ListSection>

    <p
      v-if="problem"
      class="-mt-2 px-4 text-footnote text-warning"
    >
      {{ problem }}
    </p>
  </FormSlideover>
</template>
