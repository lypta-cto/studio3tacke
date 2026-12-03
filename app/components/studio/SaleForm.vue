<script setup lang="ts">
import type { Sale, SaleCreate, SaleKind } from '~/composables/useSales'

/**
 * Sell something that is not a seat: a product (a mug, a vase — at the
 * studio or through a shop that sells her work) or a service (a kiln
 * firing). Product or free text, how many, the price (the product's unless
 * typed), where it was sold, and the payment — cash jar, today, unless
 * changed. Who bought it is optional, under More.
 */
const props = withDefaults(defineProps<{ kind?: SaleKind }>(), { kind: 'product' })

const emit = defineEmits<{ saved: [Sale] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useSales()
const toast = useToast()
const { products, salesPoints, programs, ensure, refresh } = useLookups()

const form = reactive({
  kind: 'product' as SaleKind,
  product_id: 'other' as string,
  program_id: '' as string,
  description: '',
  quantity: 1,
  unit_price: '',
  sales_point_id: '' as string,
  payment: emptyPayment(true),
  more: false,
  client: emptyClient(),
  date: todayIso(),
  note: ''
})

const activeProducts = computed(() => products.value.filter(p => !p.archived))
const activePoints = computed(() => salesPoints.value.filter(p => !p.archived))
const services = computed(() => programs.value.filter(p => p.kind === 'service' && !p.archived))

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  Object.assign(form, {
    kind: props.kind,
    product_id: 'other',
    program_id: '',
    description: '',
    quantity: 1,
    unit_price: '',
    sales_point_id: '',
    payment: emptyPayment(true),
    more: false,
    client: emptyClient(),
    date: todayIso(),
    note: ''
  })
  await ensure('products', 'salesPoints', 'programs')
  form.product_id = activeProducts.value[0]?.id ?? 'other'
  form.program_id = services.value[0]?.id ?? ''
  form.sales_point_id = activePoints.value.find(p => p.kind === 'studio')?.id ?? activePoints.value[0]?.id ?? ''
}, { immediate: true })

const product = computed(() => form.kind === 'product' ? products.value.find(p => p.id === form.product_id) ?? null : null)
const service = computed(() => form.kind === 'service' ? programs.value.find(p => p.id === form.program_id) ?? null : null)
const listPrice = computed(() => product.value?.price ?? service.value?.price ?? null)
const currency = computed(() => product.value?.currency ?? service.value?.currency ?? 'RSD')
const unitPrice = computed(() => form.unit_price.trim() ? parseQuickAmount(form.unit_price).amount : listPrice.value)
const total = computed(() => unitPrice.value === null ? null : unitPrice.value * form.quantity)

const problem = computed(() => {
  if (form.kind === 'service' && !form.program_id) {
    return 'Add a service program first (Programs)'
  }
  if (form.kind === 'product' && form.product_id === 'other' && !form.description.trim()) {
    return 'What was sold?'
  }
  if (unitPrice.value === null || unitPrice.value < 0) {
    return 'What does it cost?'
  }
  if (form.quantity < 1) {
    return 'How many?'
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
    const client = clientRefOf(form.client)
    const body: SaleCreate = {
      kind: form.kind,
      ...(form.kind === 'service' ? { program_id: form.program_id } : {}),
      ...(form.kind === 'product' && form.product_id !== 'other' ? { product_id: form.product_id } : {}),
      ...(form.description.trim() ? { description: form.description.trim() } : {}),
      quantity: form.quantity,
      unit_price: unitPrice.value,
      currency: currency.value,
      ...(form.kind === 'product' && form.sales_point_id ? { sales_point_id: form.sales_point_id } : {}),
      ...(form.date !== todayIso() ? { date: form.date } : {}),
      ...(client ? { client } : {}),
      note: form.note.trim() || null,
      payment: paymentOf(form.payment)
    }
    const result = await api.sell(body)
    if (client && !form.client.client_id) {
      refresh('clients')
    }
    toast.add({
      title: `${result.sale.description} sold`,
      description: result.warning ?? (result.entry ? `${formatMoney(result.entry.amount, result.entry.currency)} — in Money.` : 'Not paid yet.'),
      color: result.warning ? 'warning' : 'success',
      icon: 'i-lucide-shopping-bag'
    })
    emit('saved', result.sale)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not record the sale'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="form.kind === 'service' ? 'Sell Service' : 'Sell Product'"
    submit-label="Sell"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <div class="px-1">
      <SegmentedControl
        v-model="form.kind"
        label="What"
        :items="[{ label: 'Product', value: 'product' }, { label: 'Service', value: 'service' }]"
      />
    </div>

    <ListSection v-if="form.kind === 'product'">
      <FieldRow label="Product">
        <USelect
          v-model="form.product_id"
          :items="[...activeProducts.map(p => ({ label: p.name, value: p.id })), { label: 'Something else', value: 'other' }]"
          variant="none"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Product"
        />
      </FieldRow>
      <FieldRow
        v-if="form.product_id === 'other'"
        label="What"
      >
        <UInput
          v-model="form.description"
          variant="none"
          placeholder="Vase, bowl…"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow label="Sold at">
        <USelect
          v-model="form.sales_point_id"
          :items="activePoints.map(p => ({ label: p.name, value: p.id }))"
          variant="none"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Sales point"
        />
      </FieldRow>
    </ListSection>
    <ListSection
      v-else
      :footer="services.length ? undefined : 'No service yet — add one in Programs (kind Service).'"
    >
      <FieldRow label="Service">
        <USelect
          v-model="form.program_id"
          :items="services.map(p => ({ label: p.name, value: p.id }))"
          variant="none"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Service"
        />
      </FieldRow>
      <FieldRow label="What">
        <UInput
          v-model="form.description"
          variant="none"
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection :footer="total !== null && form.quantity > 1 ? `${form.quantity} × ${formatNumber(unitPrice ?? 0)} = ${formatMoney(total, currency)}` : undefined">
      <FieldRow label="How many">
        <UInputNumber
          v-model="form.quantity"
          :min="1"
          :max="999"
          size="sm"
          class="w-28"
        />
      </FieldRow>
      <FieldRow label="Price each">
        <UInput
          v-model="form.unit_price"
          variant="none"
          inputmode="decimal"
          :placeholder="listPrice !== null ? formatNumber(listPrice) : '—'"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums font-semibold' }"
          aria-label="Price each"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
    </ListSection>

    <MoneyPaymentFields
      v-model="form.payment"
      :due="total"
      :currency="currency"
    />

    <ListSection>
      <ListRow
        title="More"
        :subtitle="form.more ? undefined : 'Who bought it, day, note'"
        icon="i-lucide-ellipsis"
        :chevron="false"
        @click="form.more = !form.more"
      />
      <template v-if="form.more">
        <FieldRow label="Day">
          <UInput
            v-model="form.date"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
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
    <StudioClientPicker
      v-if="form.more"
      v-model="form.client"
      label="Bought by"
      placeholder="Optional"
      :contacts="false"
      companies
    />
  </FormSlideover>
</template>
