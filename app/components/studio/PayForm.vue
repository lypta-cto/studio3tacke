<script setup lang="ts">
import type { PaymentResult, PaymentTarget } from '~/composables/useStudio'

/**
 * Take a payment for something already in the book — a booking, a course
 * block, an event's rest, a voucher, a sale: how much (what is due unless
 * changed), cash or bank, the day. Writes the income line in Money pointing
 * at it (`POST /studio/payments`).
 */
const props = withDefaults(defineProps<{
  target: PaymentTarget | null
  /** What it pays for: "Jovana · Wheel throwing" */
  description?: string
  due?: number | null
  currency?: string
  title?: string
}>(), {
  description: undefined,
  due: null,
  currency: 'RSD',
  title: 'Take Payment'
})

const emit = defineEmits<{ saved: [PaymentResult] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()

const payment = ref(emptyPayment(true))

watch(open, (isOpen) => {
  if (isOpen) {
    payment.value = emptyPayment(true)
  }
})

const problem = computed(() => {
  if (!payment.value.amount.trim() && !(props.due && props.due > 0)) {
    return 'Nothing is due — type the amount'
  }
  return paymentProblem(payment.value)
})

const saving = ref(false)

async function save() {
  if (!props.target || problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const result = await api.pay(props.target, paymentOf(payment.value) ?? {})
    toast.add({
      title: `${formatMoney(result.entry.amount, result.entry.currency)} paid`,
      description: result.warning ?? 'Added to Money.',
      color: result.warning ? 'warning' : 'success',
      icon: 'i-lucide-banknote'
    })
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not record the payment'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="title"
    :description="description"
    submit-label="Pay"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <MoneyPaymentFields
      v-model="payment"
      always
      :due="due"
      :currency="currency"
      :footer="due && due > 0 ? `Empty is everything due: ${formatMoney(due, currency)}. Less is a part payment.` : 'Nothing is due — an extra payment.'"
    />
    <ListSection>
      <FieldRow
        label="Note"
        stacked
      >
        <UTextarea
          v-model="payment.note"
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
