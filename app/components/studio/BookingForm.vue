<script setup lang="ts">
import type { AttendeeIn, Booking, BookingCreate, BookingResult, Client, StudioSession } from '~/composables/useStudio'

/**
 * A group booking — "Jovana came with 3 friends, paid 20 000": who pays,
 * how many adults and children, the price (the program's per seat, less a
 * discount — an amount or a percent), the others by name if she has them,
 * and whether it was paid now (cash or bank). Essentials first; names and a
 * note under them.
 *
 * Three ways in: on a session (`session`), from the "+" (no session: pick
 * one of the coming workshops), or to change a booking (`booking`: seats,
 * prices, discount, note — paying, moving and cancelling have their own
 * sheets).
 */
const props = withDefaults(defineProps<{
  session?: StudioSession | null
  booking?: Booking | null
  /** Payers already on the session: not offered again */
  exclude?: string[]
  /** Start with "Paid now" on (the "+" → Payment in → Workshop booking) */
  payNow?: boolean
  /** The payer, already chosen (opened from their profile) */
  client?: Pick<Client, 'id' | 'name' | 'kind'> | null
}>(), {
  session: null,
  booking: null,
  exclude: () => [],
  payNow: false,
  client: null
})

const emit = defineEmits<{ saved: [BookingResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()
const { refresh } = useLookups()

// --- Which session (from the "+") ------------------------------------------------

const upcoming = ref<StudioSession[]>([])
const sessionId = ref<string | undefined>(undefined)

async function loadUpcoming() {
  try {
    const from = addDays(todayIso(), -14)
    const list = await api.sessions({ from, to: addDays(todayIso(), 90) })
    upcoming.value = list.filter(s => s.status !== 'cancelled' && (s.program.kind === 'workshop' || s.program.kind === 'event'))
    const next = upcoming.value.find(s => dayOfIso(s.starts_at) >= todayIso())
    sessionId.value ??= next?.id ?? upcoming.value.at(-1)?.id
  } catch {
    upcoming.value = []
  }
}

const session = computed<StudioSession | null>(() => props.session ?? upcoming.value.find(s => s.id === sessionId.value) ?? null)

const sessionItems = computed(() => upcoming.value.map(s => ({
  label: `${sessionName(s)} · ${sessionWhen(s.starts_at)}`,
  value: s.id
})))

// --- The form ---------------------------------------------------------------------

const form = reactive({
  payer: emptyClient(),
  payer_attends: true,
  adults: 1 as number | null,
  children: 0 as number | null,
  adult_price: '',
  child_price: '',
  discount: '',
  discountKind: 'amount' as 'amount' | 'percent',
  attendees: [] as { name: string, child: boolean }[],
  note: '',
  payment: emptyPayment()
})

watch(open, (isOpen) => {
  if (!isOpen) {
    return
  }
  const b = props.booking
  Object.assign(form, {
    payer: props.client ? { ...emptyClient(props.client.kind), client_id: props.client.id, name: props.client.name } : emptyClient(),
    payer_attends: b?.payer_attends ?? true,
    adults: b?.adults ?? 1,
    children: b?.children ?? 0,
    adult_price: numberInput(b?.adult_price),
    child_price: b && b.child_price !== b.adult_price ? numberInput(b.child_price) : '',
    discount: b ? numberInput(b.discount_percent ?? b.discount_amount) : '',
    discountKind: b?.discount_percent ? 'percent' : 'amount',
    attendees: [],
    note: b?.note ?? '',
    payment: emptyPayment(props.payNow)
  })
  if (!props.session && !props.booking) {
    sessionId.value = undefined
    loadUpcoming()
  }
}, { immediate: true })

const program = computed(() => session.value?.program ?? null)
const currency = computed(() => props.booking?.currency ?? program.value?.currency ?? 'RSD')

const adultPrice = computed(() => form.adult_price.trim() ? parseAmount(form.adult_price) : (props.booking ? null : program.value?.price ?? null))
const childPrice = computed(() => form.child_price.trim() ? parseAmount(form.child_price) : (props.booking ? adultPrice.value : program.value?.child_price ?? adultPrice.value))

const subtotal = computed(() => {
  if (adultPrice.value === null) {
    return null
  }
  return (form.adults ?? 0) * adultPrice.value + (form.children ?? 0) * (childPrice.value ?? adultPrice.value)
})

const discountValue = computed(() => parseAmount(form.discount))

const total = computed(() => {
  if (subtotal.value === null) {
    return null
  }
  const d = discountValue.value ?? 0
  const off = form.discountKind === 'percent' ? subtotal.value * d / 100 : d
  return Math.max(0, Math.round((subtotal.value - off) * 100) / 100)
})

// --- Names -------------------------------------------------------------------------

function addName(child = false) {
  form.attendees.push({ name: '', child })
}

const namedAdults = computed(() => form.attendees.filter(a => a.name.trim() && !a.child).length + (form.payer_attends ? 1 : 0))
const namedChildren = computed(() => form.attendees.filter(a => a.name.trim() && a.child).length)

// --- Saving -------------------------------------------------------------------------

const problem = computed(() => {
  if (!props.booking && !session.value) {
    return 'Pick a session'
  }
  if (!props.booking && !clientRefOf(form.payer)) {
    return 'Who pays?'
  }
  const seats = (form.adults ?? 0) + (form.children ?? 0)
  if (seats < 1) {
    return 'At least one seat'
  }
  if (form.adult_price.trim() && (adultPrice.value === null || adultPrice.value < 0)) {
    return 'The adult price is a number'
  }
  if (form.child_price.trim() && (childPrice.value === null || childPrice.value < 0)) {
    return 'The child price is a number'
  }
  if (form.discount.trim() && (discountValue.value === null || discountValue.value < 0)) {
    return 'The discount is a number'
  }
  if (form.discountKind === 'percent' && (discountValue.value ?? 0) > 100) {
    return 'A discount is at most 100%'
  }
  if (subtotal.value !== null && form.discountKind === 'amount' && (discountValue.value ?? 0) > subtotal.value) {
    return 'The discount is more than the price'
  }
  if (!props.booking && (namedAdults.value > (form.adults ?? 0) || namedChildren.value > (form.children ?? 0))) {
    return 'More names than seats'
  }
  return paymentProblem(form.payment)
})

const saving = ref(false)

function discountFields() {
  const value = form.discount.trim() ? discountValue.value : null
  return form.discountKind === 'percent'
    ? { discount_percent: value, discount_amount: null }
    : { discount_amount: value, discount_percent: null }
}

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    let result: BookingResult
    if (props.booking) {
      // A lump sum (an event at one price) keeps its total unless a seat price is typed
      const lump = props.booking.adult_price === null && !form.adult_price.trim()
      result = await api.updateBooking(props.booking.id, {
        payer_attends: form.payer_attends,
        adults: form.adults ?? 0,
        children: form.children ?? 0,
        ...(lump
          ? {}
          : {
              adult_price: adultPrice.value,
              child_price: form.child_price.trim() ? childPrice.value : null,
              ...discountFields()
            }),
        note: form.note.trim() || null
      })
    } else {
      const attendees: AttendeeIn[] = form.attendees
        .filter(a => a.name.trim())
        .map(a => ({ name: a.name.trim(), child: a.child }))
      const body: BookingCreate = {
        ...clientRefOf(form.payer)!,
        payer_attends: form.payer_attends,
        adults: form.adults ?? 0,
        children: form.children ?? 0,
        ...(form.adult_price.trim() ? { adult_price: adultPrice.value } : {}),
        ...(form.child_price.trim() ? { child_price: childPrice.value } : {}),
        ...(form.discount.trim() ? discountFields() : {}),
        attendees,
        note: form.note.trim() || null,
        payment: paymentOf(form.payment)
      }
      result = await api.book(session.value!.id, body)
      if (!form.payer.client_id || attendees.length) {
        refresh('clients')
      }
    }
    if (result.warning) {
      toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
    }
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the booking'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

const priceFooter = computed(() => {
  if (!program.value || props.booking) {
    return undefined
  }
  if (program.value.price === null) {
    return 'The program has no price — type one, or leave it for later.'
  }
  const child = program.value.child_price ?? program.value.price
  return `The program: ${formatMoney(program.value.price, currency.value)} an adult${child !== program.value.price ? `, ${formatMoney(child, currency.value)} a child` : ''}.`
})
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="booking ? 'Edit Booking' : 'New Booking'"
    :description="session ? `${sessionName(session)} · ${sessionWhen(session.starts_at)}` : undefined"
    :submit-label="booking ? 'Save' : 'Book'"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <!-- From the "+": which session -->
    <ListSection
      v-if="!props.session && !booking"
      :footer="upcoming.length ? undefined : 'No workshops coming up — add a session first.'"
    >
      <FieldRow label="Session">
        <USelect
          v-model="sessionId"
          :items="sessionItems"
          variant="none"
          placeholder="Pick one"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Session"
        />
      </FieldRow>
    </ListSection>

    <StudioClientPicker
      v-if="!booking"
      v-model="form.payer"
      label="Payer"
      header="Who pays"
      :exclude="exclude"
      companies
    />

    <ListSection header="Seats">
      <FieldRow label="Adults">
        <UInputNumber
          v-model="form.adults"
          :min="0"
          :max="500"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Adults"
        />
      </FieldRow>
      <FieldRow label="Children">
        <UInputNumber
          v-model="form.children"
          :min="0"
          :max="500"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Children"
        />
      </FieldRow>
      <FieldRow
        label="Payer comes too"
        hint="One of the adult seats"
      >
        <USwitch
          v-model="form.payer_attends"
          aria-label="The payer comes too"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      header="Price"
      :footer="priceFooter"
    >
      <FieldRow label="Adult">
        <UInput
          v-model="form.adult_price"
          variant="none"
          inputmode="decimal"
          :placeholder="program?.price != null && !booking ? formatNumber(program.price) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Price per adult"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
      <FieldRow
        v-if="(form.children ?? 0) > 0"
        label="Child"
      >
        <UInput
          v-model="form.child_price"
          variant="none"
          inputmode="decimal"
          :placeholder="childPrice != null ? formatNumber(childPrice) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Price per child"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
      <FieldRow label="Discount">
        <UInput
          v-model="form.discount"
          variant="none"
          inputmode="decimal"
          placeholder="0"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Discount"
        />
        <SegmentedControl
          v-model="form.discountKind"
          size="sm"
          :block="false"
          class="ms-2 w-24 shrink-0"
          label="Discount in"
          :items="[{ label: currency, value: 'amount' }, { label: '%', value: 'percent' }]"
        />
      </FieldRow>
      <div class="flex items-center justify-between gap-3 px-4 py-3">
        <span class="text-headline text-highlighted">Total</span>
        <span class="text-headline tabular-nums text-highlighted">
          {{ total !== null ? formatMoney(total, currency) : booking?.total != null ? formatMoney(booking.total, currency) : '—' }}
        </span>
      </div>
    </ListSection>

    <MoneyPaymentFields
      v-if="!booking"
      v-model="form.payment"
      :due="total"
      :currency="currency"
    />

    <!-- The others by name: optional, encouraged -->
    <ListSection
      v-if="!booking"
      header="Names"
      footer="Optional — each name becomes a profile, so you can reach them later."
    >
      <div
        v-for="(person, index) in form.attendees"
        :key="index"
        class="group/row ps-4"
      >
        <div class="flex min-h-11 items-center gap-2 pe-2 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
          <UInput
            v-model="person.name"
            variant="none"
            autocapitalize="words"
            :placeholder="person.child ? 'Child’s name' : 'Name'"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0' }"
            :aria-label="`Name ${index + 1}`"
          />
          <UButton
            :label="person.child ? 'Child' : 'Adult'"
            color="neutral"
            variant="soft"
            size="xs"
            :title="person.child ? 'A child — tap for an adult' : 'An adult — tap for a child'"
            @click="person.child = !person.child"
          />
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            square
            :aria-label="`Remove name ${index + 1}`"
            @click="form.attendees.splice(index, 1)"
          />
        </div>
      </div>
      <ListRow
        title="Add Name"
        icon="i-lucide-user-plus"
        tint
        @click="addName((form.children ?? 0) > namedChildren && namedAdults >= (form.adults ?? 0))"
      />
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
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0' }"
        />
      </FieldRow>
    </ListSection>

    <p
      v-if="problem && (booking || session)"
      class="-mt-2 px-4 text-footnote text-warning"
    >
      {{ problem }}
    </p>
  </FormSlideover>
</template>
