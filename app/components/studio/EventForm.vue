<script setup lang="ts">
import type { AttendeeIn, EventCreate, EventResult, EventType, EventUpdate, StudioEvent } from '~/composables/useStudio'

/**
 * An event — a team building or a birthday party. New: the essentials
 * first, the way Milica says it on the phone — what kind, who orders it,
 * when, how many people (and their names, if she has them), the price, the
 * advance. Name, who runs it, a note and the rest wait under More. No
 * program has to exist first: the kind is enough (the API finds or makes
 * the program).
 *
 * With `event`, the same sheet edits it in one PATCH (the advance and the
 * names are taken on the event's page).
 */
const props = withDefaults(defineProps<{
  payNow?: boolean
  /** Edit this event instead of making one */
  event?: StudioEvent | null
}>(), {
  payNow: false,
  event: null
})

const emit = defineEmits<{ saved: [EventResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()
const { programs, clients, ensure, refresh } = useLookups()

const editing = computed(() => !!props.event)

/** The kinds as she says them; "Other" for anything else (a hen party…) */
const KINDS: { label: string, value: EventType }[] = [
  { label: 'Team building', value: 'team_building' },
  { label: 'Birthday', value: 'birthday' },
  { label: 'Other', value: 'other' }
]

/** Where each kind starts: who orders it, who comes, how long, how it is priced */
const DEFAULTS: Record<EventType, { kind: 'company' | 'person', adults: number, children: number, minutes: number, price: 'person' | 'total' }> = {
  team_building: { kind: 'company', adults: 10, children: 0, minutes: 180, price: 'person' },
  birthday: { kind: 'person', adults: 0, children: 10, minutes: 120, price: 'total' },
  other: { kind: 'person', adults: 8, children: 0, minutes: 120, price: 'person' }
}

interface Person { client_id?: string, name: string, child: boolean }

const form = reactive({
  type: 'team_building' as EventType,
  program_id: undefined as string | undefined,
  title: '',
  later: false,
  date: todayIso(),
  time: '17:00',
  duration: 180 as number | null,
  orderer: emptyClient('company'),
  email: '',
  needs_invoice: true,
  invoiceTouched: false,
  adults: 10 as number | null,
  children: 0 as number | null,
  peopleTouched: false,
  payer_attends: false,
  priceKind: 'person' as 'person' | 'total',
  adultPrice: '',
  childPrice: '',
  total: '',
  people: [] as Person[],
  team_ids: [] as string[],
  note: '',
  advance: emptyPayment()
})

const more = ref(false)

const ofType = computed(() => programs.value.filter(p => p.kind === 'event' && !p.archived && (p.event_type ?? 'other') === form.type))
const program = computed(() => programs.value.find(p => p.id === form.program_id) ?? ofType.value[0] ?? null)
const currency = computed(() => program.value?.currency ?? 'RSD')

function numberText(value: number | null | undefined) {
  return value === null || value === undefined ? '' : String(value)
}

function applyType(type: EventType, keepPeople = false) {
  const start = DEFAULTS[type]
  const first = programs.value.find(p => p.kind === 'event' && !p.archived && (p.event_type ?? 'other') === type)
  form.program_id = first?.id
  if (editing.value) {
    // Another kind for an event already agreed: its length and price stay
    return
  }
  form.duration = first?.duration_minutes ?? start.minutes
  if (!form.orderer.client_id && !form.orderer.name.trim()) {
    form.orderer = emptyClient(start.kind)
  }
  if (!keepPeople) {
    form.adults = start.adults
    form.children = start.children
  }
  form.priceKind = first?.price != null ? 'person' : start.price
}

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  await ensure('programs', 'team')
  more.value = false
  const e = props.event
  if (e) {
    const s = e.session
    const b = e.booking
    const perPerson = !!b && (b.adult_price !== null || b.child_price !== null)
    Object.assign(form, {
      type: e.event_type ?? 'other',
      program_id: s.program_id,
      title: s.title ?? '',
      later: !s.starts_at,
      date: s.starts_at ? dayOfIso(s.starts_at) : addDays(todayIso(), 7),
      time: s.starts_at ? timeOf(s.starts_at) : '17:00',
      duration: s.duration_minutes ?? 120,
      orderer: b ? { ...emptyClient(b.client_kind), client_id: b.client_id, name: b.client_name } : emptyClient('company'),
      email: '',
      needs_invoice: b?.needs_invoice ?? false,
      invoiceTouched: true,
      adults: b?.adults ?? 0,
      children: b?.children ?? 0,
      peopleTouched: true,
      payer_attends: b?.payer_attends ?? false,
      priceKind: perPerson ? 'person' : 'total',
      adultPrice: perPerson ? numberText(b?.adult_price) : '',
      childPrice: perPerson && b?.child_price !== b?.adult_price ? numberText(b?.child_price) : '',
      total: !perPerson ? numberText(b?.total) : '',
      people: [],
      team_ids: s.team.map(t => t.id),
      note: s.note ?? '',
      advance: emptyPayment()
    })
    return
  }
  Object.assign(form, {
    type: 'team_building',
    title: '',
    later: false,
    date: addDays(todayIso(), 7),
    time: '17:00',
    orderer: emptyClient('company'),
    email: '',
    needs_invoice: true,
    invoiceTouched: false,
    peopleTouched: false,
    payer_attends: false,
    adultPrice: '',
    childPrice: '',
    total: '',
    people: [],
    team_ids: [],
    note: '',
    advance: emptyPayment(props.payNow)
  })
  applyType('team_building')
}, { immediate: true })

function setType(type: EventType) {
  if (type === form.type) {
    return
  }
  form.type = type
  applyType(type, editing.value || form.peopleTouched)
}

// A company needs an invoice unless she says not
watch(() => form.orderer.kind, (kind) => {
  if (!form.invoiceTouched) {
    form.needs_invoice = kind === 'company'
  }
  if (kind === 'company') {
    form.payer_attends = false
  }
})

const ordererNew = computed(() => !form.orderer.client_id && !!form.orderer.name.trim())
const isCompany = computed(() => form.orderer.kind === 'company')

// --- People ---------------------------------------------------------------------

const namedAdults = computed(() => form.people.filter(p => !p.child).length + (form.payer_attends ? 1 : 0))
const namedChildren = computed(() => form.people.filter(p => p.child).length)

function addPeople(given: AttendeeIn[]) {
  for (const person of given) {
    const name = person.name ?? clients.value.find(c => c.id === person.client_id)?.name ?? ''
    if (person.client_id && form.people.some(p => p.client_id === person.client_id)) {
      continue
    }
    form.people.push({ client_id: person.client_id, name, child: !!person.child })
  }
  // The counts hold the names
  form.adults = Math.max(form.adults ?? 0, namedAdults.value)
  form.children = Math.max(form.children ?? 0, namedChildren.value)
}

function removePerson(index: number) {
  form.people.splice(index, 1)
}

const seats = computed(() => (form.adults ?? 0) + (form.children ?? 0))

// --- Price ------------------------------------------------------------------------

const adultPrice = computed(() => form.adultPrice.trim() ? parseAmount(form.adultPrice) : null)
const childPrice = computed(() => form.childPrice.trim() ? parseAmount(form.childPrice) : null)
const totalValue = computed(() => form.total.trim() ? parseAmount(form.total) : null)

const adultPlaceholder = computed(() => program.value?.price != null ? formatNumber(program.value.price) : '0')

const agreed = computed(() => {
  if (form.priceKind === 'total') {
    return totalValue.value
  }
  const adult = adultPrice.value ?? program.value?.price ?? null
  const child = childPrice.value ?? (adultPrice.value !== null ? adult : program.value?.child_price ?? adult)
  if ((form.adults && adult === null) || (form.children && child === null)) {
    return null
  }
  return (form.adults ?? 0) * (adult ?? 0) + (form.children ?? 0) * (child ?? 0)
})

const priceFooter = computed(() => {
  if (agreed.value === null) {
    return 'No price yet — an advance can be the whole price.'
  }
  if (form.priceKind === 'person') {
    const parts = [
      form.adults ? `${form.adults} × ${formatNumber(adultPrice.value ?? program.value?.price ?? 0)}` : null,
      form.children ? `${form.children} × ${formatNumber(childPrice.value ?? adultPrice.value ?? program.value?.child_price ?? program.value?.price ?? 0)}` : null
    ].filter(Boolean).join(' + ')
    return `Agreed: ${formatMoney(agreed.value, currency.value)}${parts ? ` (${parts})` : ''}.`
  }
  return `Agreed: ${formatMoney(agreed.value, currency.value)} for everyone.`
})

// --- Saving -------------------------------------------------------------------------

const problem = computed(() => {
  if (!form.later && (!form.date || !/^\d{2}:\d{2}$/.test(form.time))) {
    return 'Pick a day and a time'
  }
  if (!clientRefOf(form.orderer)) {
    return 'Who orders it?'
  }
  if (seats.value < 1) {
    return 'How many people?'
  }
  for (const value of [form.adultPrice, form.childPrice, form.total]) {
    if (value.trim() && (parseAmount(value) === null || parseAmount(value)! < 0)) {
      return 'The price is a number'
    }
  }
  if (!editing.value && form.advance.now && !form.advance.amount.trim() && !(agreed.value && agreed.value > 0)) {
    return 'How much was the advance?'
  }
  return editing.value ? null : paymentProblem(form.advance)
})

function priceFields() {
  if (form.priceKind === 'total') {
    return { adult_price: null, child_price: null, total: totalValue.value }
  }
  return {
    adult_price: adultPrice.value ?? program.value?.price ?? null,
    child_price: childPrice.value ?? (adultPrice.value !== null ? adultPrice.value : program.value?.child_price ?? null)
  }
}

function orderer() {
  const ref = clientRefOf(form.orderer)!
  return ordererNew.value && form.email.trim() ? { ...ref, email: form.email.trim() } : ref
}

const saving = ref(false)

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const when = form.later ? null : localDateTime(form.date, form.time)
    let result: EventResult
    if (props.event) {
      const e = props.event
      const body: EventUpdate = {
        title: form.title.trim() || null,
        starts_at: when,
        ...(form.duration ? { duration_minutes: form.duration } : {}),
        team_ids: form.team_ids,
        note: form.note.trim() || null,
        adults: form.adults ?? 0,
        children: form.children ?? 0,
        payer_attends: form.payer_attends,
        ...priceFields(),
        needs_invoice: form.needs_invoice,
        ...(form.type !== (e.event_type ?? 'other') ? { event_type: form.type } : {}),
        ...(form.program_id && form.program_id !== e.session.program_id && program.value?.id === form.program_id ? { program_id: form.program_id } : {}),
        ...(!e.booking || form.orderer.client_id !== e.booking.client_id ? orderer() : {})
      }
      result = await api.updateEvent(e.session.id, body)
    } else {
      const body: EventCreate = {
        ...orderer(),
        ...(form.program_id ? { program_id: form.program_id } : { event_type: form.type }),
        ...(when ? { starts_at: when } : {}),
        ...(form.duration ? { duration_minutes: form.duration } : {}),
        title: form.title.trim() || null,
        team_ids: form.team_ids,
        adults: form.adults ?? 0,
        children: form.children ?? 0,
        payer_attends: form.payer_attends,
        ...priceFields(),
        attendees: form.people.map(p => p.client_id ? { client_id: p.client_id, child: p.child } : { name: p.name, child: p.child }),
        needs_invoice: form.needs_invoice,
        note: form.note.trim() || null,
        advance: paymentOf(form.advance)
      }
      result = await api.addEvent(body)
    }
    if (result.warning) {
      toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
    }
    refresh('clients', 'programs')
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the event'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="editing ? 'Edit Event' : 'New Event'"
    :submit-label="editing ? 'Save' : 'Add'"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <!-- What kind -->
    <ListSection plain>
      <SegmentedControl
        :model-value="form.type"
        label="Kind of event"
        :items="KINDS"
        @update:model-value="setType($event as EventType)"
      />
    </ListSection>

    <!-- Who orders it -->
    <StudioClientPicker
      v-model="form.orderer"
      :label="isCompany ? 'Company' : 'Ordered by'"
      header="Who orders it"
      :placeholder="form.type === 'team_building' ? 'Company name' : 'Name'"
      companies
    />
    <ListSection
      v-if="isCompany || (ordererNew && form.type === 'team_building')"
      :footer="form.needs_invoice ? 'Every payment for it is marked for an invoice.' : undefined"
    >
      <FieldRow
        v-if="ordererNew"
        label="E-mail"
      >
        <UInput
          v-model="form.email"
          type="email"
          inputmode="email"
          autocapitalize="off"
          variant="none"
          placeholder="For the invoice"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow label="Needs invoice">
        <USwitch
          :model-value="form.needs_invoice"
          aria-label="Needs invoice"
          @update:model-value="form.needs_invoice = !!$event; form.invoiceTouched = true"
        />
      </FieldRow>
    </ListSection>

    <!-- When -->
    <ListSection header="When">
      <FieldRow label="Date to be set">
        <USwitch
          v-model="form.later"
          aria-label="Date to be set"
        />
      </FieldRow>
      <template v-if="!form.later">
        <FieldRow label="Day">
          <UInput
            v-model="form.date"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
        </FieldRow>
        <FieldRow label="Starts">
          <UInput
            v-model="form.time"
            type="time"
            step="300"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
        </FieldRow>
      </template>
      <FieldRow
        label="Length"
        :hint="form.duration ? durationLabel(form.duration) : 'Minutes'"
      >
        <UInputNumber
          v-model="form.duration"
          :min="30"
          :max="1440"
          :step="30"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Length in minutes"
        />
      </FieldRow>
    </ListSection>

    <!-- People: how many, and who if she knows -->
    <ListSection
      header="People"
      :footer="editing ? 'Names are added on the event’s page.' : 'Names are optional — each one gets a profile in People. Type a name, press Return, type the next.'"
    >
      <FieldRow label="Adults">
        <UInputNumber
          v-model="form.adults"
          :min="0"
          :max="500"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Adults"
          @update:model-value="form.peopleTouched = true"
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
          @update:model-value="form.peopleTouched = true"
        />
      </FieldRow>
      <template v-if="!editing">
        <ListRow
          v-for="(person, index) in form.people"
          :key="`${person.client_id ?? person.name}-${index}`"
          :title="person.name"
          :subtitle="[person.child ? 'Child' : null, person.client_id ? 'In the book' : 'New profile'].filter(Boolean).join(' · ')"
        >
          <template #leading>
            <span
              class="flex size-7 shrink-0 items-center justify-center rounded-full bg-elevated text-caption-1 font-semibold text-muted"
              aria-hidden="true"
            >{{ initialsOf(person.name) }}</span>
          </template>
          <template #trailing>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="sm"
              square
              class="-me-2"
              :aria-label="`Remove ${person.name}`"
              @click="removePerson(index)"
            />
          </template>
        </ListRow>
        <StudioEventPeopleInput
          :exclude="form.people.map(p => p.client_id).filter((id): id is string => !!id)"
          :children="form.type === 'birthday' || !!form.children"
          :child-by-default="form.type === 'birthday'"
          @add="addPeople"
        />
      </template>
    </ListSection>

    <!-- Price -->
    <ListSection
      header="Price"
      :footer="priceFooter"
    >
      <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
        <SegmentedControl
          v-model="form.priceKind"
          label="Price as"
          :items="[{ label: 'Per person', value: 'person' }, { label: 'One total', value: 'total' }]"
        />
      </div>
      <template v-if="form.priceKind === 'person'">
        <FieldRow :label="form.children ? 'Per adult' : 'Per person'">
          <UInput
            v-model="form.adultPrice"
            variant="none"
            inputmode="decimal"
            :placeholder="adultPlaceholder"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
            aria-label="Price per person"
          />
          <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
        </FieldRow>
        <FieldRow
          v-if="form.children"
          label="Per child"
        >
          <UInput
            v-model="form.childPrice"
            variant="none"
            inputmode="decimal"
            :placeholder="form.adultPrice.trim() ? formatNumber(adultPrice ?? 0) : (program?.child_price != null ? formatNumber(program.child_price) : adultPlaceholder)"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
            aria-label="Price per child"
          />
          <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
        </FieldRow>
      </template>
      <FieldRow
        v-else
        label="Total"
      >
        <UInput
          v-model="form.total"
          variant="none"
          inputmode="decimal"
          placeholder="0"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Total"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
    </ListSection>

    <!-- The advance -->
    <MoneyPaymentFields
      v-if="!editing"
      v-model="form.advance"
      header="Advance"
      label="Advance paid"
      :due="agreed"
      :currency="currency"
      :footer="form.advance.now ? 'Income the month it is paid. The rest is taken later from the event — or the advance is all.' : 'Take the advance later from the event.'"
    />

    <!-- The rest -->
    <ListSection v-if="!more">
      <ListRow
        title="More"
        subtitle="Name, who runs it, note"
        icon="i-lucide-ellipsis"
        tint
        @click="more = true"
      />
    </ListSection>
    <template v-else>
      <ListSection>
        <FieldRow label="Name">
          <UInput
            v-model="form.title"
            variant="none"
            :placeholder="form.type === 'birthday' ? 'Lena’s 7th birthday' : 'Optional'"
            class="w-full"
            :ui="{ base: 'px-0 text-end' }"
          />
        </FieldRow>
        <FieldRow
          v-if="ofType.length > 1"
          label="Program"
        >
          <USelect
            v-model="form.program_id"
            :items="ofType.map(p => ({ label: p.name, value: p.id }))"
            variant="none"
            class="w-full min-w-0"
            :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
            aria-label="Program"
          />
        </FieldRow>
        <FieldRow
          v-if="!isCompany"
          label="Orderer takes part"
          hint="One of the adults"
        >
          <USwitch v-model="form.payer_attends" />
        </FieldRow>
        <FieldRow
          v-if="!isCompany"
          label="Needs invoice"
        >
          <USwitch
            :model-value="form.needs_invoice"
            aria-label="Needs invoice"
            @update:model-value="form.needs_invoice = !!$event; form.invoiceTouched = true"
          />
        </FieldRow>
      </ListSection>

      <ListSection
        header="Who runs it"
        padded
      >
        <StudioTeamChips v-model="form.team_ids" />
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
    </template>
  </FormSlideover>
</template>
