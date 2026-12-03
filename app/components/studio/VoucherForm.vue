<script setup lang="ts">
import type { Channel, Client, ProgramKind } from '~/composables/useStudio'
import type { VoucherCreate, VoucherResult } from '~/composables/useSales'

/**
 * Sell a gift voucher — someone writes on Instagram, pays, and gives it to
 * someone: who bought it, how they found the studio, who it is for, what
 * for (a workshop, a course, or one program), the value, and the payment
 * (cash or bank, today). The money is income now; redeeming it later brings
 * no new money.
 */
const props = withDefaults(defineProps<{
  /** The buyer, already chosen (opened from their profile) */
  client?: Pick<Client, 'id' | 'name' | 'kind'> | null
}>(), {
  client: null
})

const emit = defineEmits<{ saved: [VoucherResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useSales()
const toast = useToast()
const { programs, ensure, refresh } = useLookups()

const form = reactive({
  buyer: emptyClient(),
  channel: 'instagram' as Channel | 'none',
  recipient: '',
  kind: 'workshop' as ProgramKind,
  program_id: 'any' as string,
  value: '',
  payment: emptyPayment(true),
  more: false,
  sold_on: todayIso(),
  valid_until: '',
  code: '',
  note: ''
})

watch(open, (isOpen) => {
  if (!isOpen) {
    return
  }
  ensure('programs')
  Object.assign(form, {
    buyer: props.client ? { ...emptyClient(props.client.kind), client_id: props.client.id, name: props.client.name } : emptyClient(),
    channel: 'instagram',
    recipient: '',
    kind: 'workshop',
    program_id: 'any',
    value: '',
    payment: emptyPayment(true),
    more: false,
    sold_on: todayIso(),
    valid_until: '',
    code: '',
    note: ''
  })
}, { immediate: true })

const kindPrograms = computed(() => programs.value.filter(p => p.kind === form.kind && !p.archived))
const program = computed(() => programs.value.find(p => p.id === form.program_id) ?? null)
watch(() => form.kind, () => {
  form.program_id = 'any'
})

/** The value she would charge: the program's price, or the kind's first */
const suggested = computed(() => program.value?.price ?? kindPrograms.value.find(p => p.price !== null)?.price ?? null)
const value = computed(() => form.value.trim() ? parseQuickAmount(form.value).amount : suggested.value)

const problem = computed(() => {
  if (!clientRefOf(form.buyer)) {
    return 'Who bought it?'
  }
  if (value.value === null || value.value <= 0) {
    return 'What is it worth?'
  }
  return paymentProblem(form.payment)
})

const saving = ref(false)

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const body: VoucherCreate = {
      buyer: { ...clientRefOf(form.buyer)!, ...(form.buyer.client_id || form.channel === 'none' ? {} : { channel: form.channel as Channel }) },
      recipient_name: form.recipient.trim() || null,
      program_kind: form.kind,
      ...(form.program_id !== 'any' ? { program_id: form.program_id } : {}),
      value: value.value!,
      ...(form.channel !== 'none' ? { channel: form.channel as Channel } : {}),
      ...(form.sold_on !== todayIso() ? { sold_on: form.sold_on } : {}),
      valid_until: form.valid_until || null,
      code: form.code.trim() || null,
      note: form.note.trim() || null,
      payment: paymentOf(form.payment)
    }
    const result = await api.sellVoucher(body)
    refresh('clients')
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not sell the voucher'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    title="Sell Voucher"
    submit-label="Sell"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <StudioClientPicker
      v-model="form.buyer"
      label="Bought by"
      header="Who bought it"
      companies
    />

    <ListSection>
      <FieldRow label="Found us on">
        <USelect
          v-model="form.channel"
          :items="[...CHANNELS.map(c => ({ label: c.label, value: c.value, icon: c.icon })), { label: 'Not known', value: 'none' }]"
          variant="none"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
          aria-label="Channel"
        />
      </FieldRow>
      <FieldRow label="For whom">
        <UInput
          v-model="form.recipient"
          variant="none"
          autocapitalize="words"
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection header="For">
      <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
        <SegmentedControl
          v-model="form.kind"
          label="For"
          :items="[{ label: 'Workshop', value: 'workshop' }, { label: 'Course', value: 'course' }]"
        />
      </div>
      <FieldRow label="Program">
        <USelect
          v-model="form.program_id"
          :items="[{ label: `Any ${form.kind}`, value: 'any' }, ...kindPrograms.map(p => ({ label: p.name, value: p.id }))]"
          variant="none"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Program"
        />
      </FieldRow>
      <FieldRow label="Value">
        <UInput
          v-model="form.value"
          variant="none"
          inputmode="decimal"
          :placeholder="suggested !== null ? formatNumber(suggested) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums font-semibold' }"
          aria-label="Value"
        />
        <span class="ps-1.5 text-body text-muted">RSD</span>
      </FieldRow>
    </ListSection>

    <MoneyPaymentFields
      v-model="form.payment"
      :due="value"
    />

    <ListSection>
      <ListRow
        title="More"
        :subtitle="form.more ? undefined : 'Sold on, valid until, code, note'"
        icon="i-lucide-ellipsis"
        :chevron="false"
        @click="form.more = !form.more"
      />
      <template v-if="form.more">
        <FieldRow label="Sold on">
          <UInput
            v-model="form.sold_on"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
        </FieldRow>
        <FieldRow label="Valid until">
          <UInput
            v-model="form.valid_until"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
        </FieldRow>
        <FieldRow
          label="Code"
          hint="Made for you when empty"
        >
          <UInput
            v-model="form.code"
            variant="none"
            placeholder="V-2026-…"
            class="w-full"
            :ui="{ base: 'px-0 text-end' }"
          />
        </FieldRow>
        <FieldRow
          label="Note"
          stacked
        >
          <UTextarea
            v-model="form.note"
            variant="none"
            :rows="1"
            autoresize
            class="w-full"
            :ui="{ base: 'px-0' }"
          />
        </FieldRow>
      </template>
    </ListSection>
  </FormSlideover>
</template>
