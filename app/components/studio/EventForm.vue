<script setup lang="ts">
import type { EventCreate, EventResult } from '~/composables/useStudio'

/**
 * An event — a team building or a birthday party — in one go: which kind
 * (an event program), the day, who orders it (a company or a person), how
 * many people, the price (per person or one agreed total), who runs it, and
 * the advance if one was paid. The rest is paid later from the event.
 */
const props = withDefaults(defineProps<{
  payNow?: boolean
}>(), {
  payNow: false
})

const emit = defineEmits<{ saved: [EventResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()
const { programs, ensure, refresh } = useLookups()

const eventPrograms = computed(() => programs.value.filter(p => p.kind === 'event' && !p.archived))

const form = reactive({
  program_id: undefined as string | undefined,
  title: '',
  date: todayIso(),
  time: '18:00',
  /** Agreed, but the day is not set yet */
  later: false,
  duration: null as number | null,
  orderer: emptyClient('company'),
  adults: 10 as number | null,
  children: 0 as number | null,
  payer_attends: false,
  priceKind: 'total' as 'total' | 'person',
  price: '',
  team_ids: [] as string[],
  note: '',
  advance: emptyPayment()
})

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  await ensure('programs')
  const first = eventPrograms.value[0]
  Object.assign(form, {
    program_id: first?.id,
    title: '',
    date: addDays(todayIso(), 7),
    time: '18:00',
    later: false,
    duration: first?.duration_minutes ?? 180,
    orderer: emptyClient(first?.event_type === 'birthday' ? 'person' : 'company'),
    adults: first?.event_type === 'birthday' ? 1 : 10,
    children: first?.event_type === 'birthday' ? 10 : 0,
    payer_attends: false,
    priceKind: first?.price ? 'person' : 'total',
    price: '',
    team_ids: [],
    note: '',
    advance: emptyPayment(props.payNow)
  })
}, { immediate: true })

const program = computed(() => programs.value.find(p => p.id === form.program_id) ?? null)

watch(() => form.program_id, () => {
  if (program.value) {
    form.duration = program.value.duration_minutes
  }
})

const currency = computed(() => program.value?.currency ?? 'RSD')
const priceValue = computed(() => form.price.trim() ? parseAmount(form.price) : null)

const agreed = computed(() => {
  if (form.priceKind === 'total') {
    return priceValue.value
  }
  const adult = priceValue.value ?? program.value?.price ?? null
  if (adult === null) {
    return null
  }
  const child = program.value?.child_price ?? adult
  return (form.adults ?? 0) * adult + (form.children ?? 0) * (form.price.trim() ? adult : child)
})

const problem = computed(() => {
  if (!form.program_id) {
    return 'Pick what kind of event'
  }
  if (!form.later && (!form.date || !/^\d{2}:\d{2}$/.test(form.time))) {
    return 'Pick a day and a time'
  }
  if (!clientRefOf(form.orderer)) {
    return 'Who orders it?'
  }
  if ((form.adults ?? 0) + (form.children ?? 0) < 1) {
    return 'How many people?'
  }
  if (form.price.trim() && (priceValue.value === null || priceValue.value < 0)) {
    return 'The price is a number'
  }
  if (form.advance.now && !form.advance.amount.trim() && agreed.value === null) {
    return 'How much was the advance?'
  }
  return paymentProblem(form.advance)
})

const saving = ref(false)

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const body: EventCreate = {
      ...clientRefOf(form.orderer)!,
      program_id: form.program_id!,
      ...(form.later ? {} : { starts_at: localDateTime(form.date, form.time) }),
      ...(form.duration ? { duration_minutes: form.duration } : {}),
      title: form.title.trim() || null,
      team_ids: form.team_ids,
      adults: form.adults ?? 0,
      children: form.children ?? 0,
      payer_attends: form.payer_attends,
      ...(form.price.trim()
        ? (form.priceKind === 'total' ? { total: priceValue.value } : { adult_price: priceValue.value, child_price: priceValue.value })
        : {}),
      note: form.note.trim() || null,
      advance: paymentOf(form.advance)
    }
    const result = await api.addEvent(body)
    if (result.warning) {
      toast.add({ title: result.warning, color: 'warning', icon: 'i-lucide-users' })
    }
    refresh('clients')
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
    title="New Event"
    submit-label="Add"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <ListSection
      v-if="!eventPrograms.length"
      footer="An event is a program of kind Event: Team building, Birthday party…"
    >
      <ListRow
        title="Add an event program first"
        icon="i-lucide-shapes"
        icon-color="orange"
        to="/studio/programs"
      />
    </ListSection>

    <ListSection>
      <FieldRow label="Kind">
        <USelect
          v-model="form.program_id"
          :items="eventPrograms.map(p => ({ label: p.name, value: p.id }))"
          variant="none"
          placeholder="Pick one"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Kind of event"
        />
      </FieldRow>
      <FieldRow label="Name">
        <UInput
          v-model="form.title"
          variant="none"
          placeholder="Lena’s 7th birthday"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow label="Date to be set">
        <USwitch
          v-model="form.later"
          aria-label="Date to be set"
        />
      </FieldRow>
      <FieldRow
        v-if="!form.later"
        label="Day"
      >
        <UInput
          v-model="form.date"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
      <FieldRow
        v-if="!form.later"
        label="Starts"
      >
        <UInput
          v-model="form.time"
          type="time"
          step="300"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
      <FieldRow
        label="Length"
        :hint="form.duration ? durationLabel(form.duration) : 'Minutes'"
      >
        <UInputNumber
          v-model="form.duration"
          :min="5"
          :step="30"
          class="w-32"
          :ui="{ base: 'text-center tabular-nums' }"
          aria-label="Length in minutes"
        />
      </FieldRow>
    </ListSection>

    <StudioClientPicker
      v-model="form.orderer"
      label="Ordered by"
      header="Who orders it"
      placeholder="Company or person"
      companies
    />

    <ListSection header="People">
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
        label="Orderer takes part"
        hint="One of the adults"
      >
        <USwitch v-model="form.payer_attends" />
      </FieldRow>
    </ListSection>

    <ListSection
      header="Price"
      :footer="agreed !== null ? `Agreed: ${formatMoney(agreed, currency)}.` : 'No price yet — an advance can be the whole price.'"
    >
      <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
        <SegmentedControl
          v-model="form.priceKind"
          label="Price as"
          :items="[{ label: 'One total', value: 'total' }, { label: 'Per person', value: 'person' }]"
        />
      </div>
      <FieldRow :label="form.priceKind === 'total' ? 'Total' : 'Per person'">
        <UInput
          v-model="form.price"
          variant="none"
          inputmode="decimal"
          :placeholder="form.priceKind === 'person' && program?.price != null ? formatNumber(program.price) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          aria-label="Price"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
    </ListSection>

    <MoneyPaymentFields
      v-model="form.advance"
      header="Advance"
      label="Advance paid"
      :due="agreed"
      :currency="currency"
      :footer="form.advance.now ? 'Income the month it is paid. The rest is paid later from the event.' : 'Record the advance later from the event.'"
    />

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
  </FormSlideover>
</template>
