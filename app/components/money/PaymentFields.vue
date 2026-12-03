<script setup lang="ts">
import type { PaymentDraft } from '~/utils/payment-draft'

/**
 * "Paid now?" in a form that sells something (a booking, a block, a voucher,
 * a sale, an event's advance): a switch, then how much (empty is what is
 * due), Cash · Bank as a segmented control starting on the cash jar, and
 * the day. One section; the parent turns it into a PaymentIn with
 * `paymentOf(draft)`.
 *
 *   <MoneyPaymentFields v-model="form.payment" :due="total" currency="RSD" />
 */
const props = withDefaults(defineProps<{
  /** What is still due: the amount's placeholder */
  due?: number | null
  currency?: string
  header?: string
  /** The switch's words */
  label?: string
  /** No switch: the payment is the point of the form */
  always?: boolean
  footer?: string
}>(), {
  due: null,
  currency: 'RSD',
  header: undefined,
  label: 'Paid now',
  always: false,
  footer: undefined
})

const model = defineModel<PaymentDraft>({ required: true })

watch(() => props.always, (always) => {
  if (always && !model.value.now) {
    model.value = { ...model.value, now: true }
  }
}, { immediate: true })

function set<K extends keyof PaymentDraft>(key: K, value: PaymentDraft[K]) {
  model.value = { ...model.value, [key]: value }
}

const placeholder = computed(() => props.due !== null && props.due !== undefined && props.due > 0 ? formatNumber(props.due) : '0')
</script>

<template>
  <ListSection
    :header="header"
    :footer="footer ?? (model.now ? (due && due > 0 ? `Empty is everything due: ${formatMoney(due, currency)}.` : undefined) : 'Pay later from its page.')"
  >
    <FieldRow
      v-if="!always"
      :label="label"
    >
      <USwitch
        :model-value="model.now"
        :aria-label="label"
        @update:model-value="set('now', !!$event)"
      />
    </FieldRow>
    <template v-if="model.now">
      <FieldRow label="Amount">
        <UInput
          :model-value="model.amount"
          variant="none"
          inputmode="decimal"
          autocomplete="off"
          :placeholder="placeholder"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums text-money-in placeholder:text-dimmed' }"
          aria-label="Amount paid"
          @update:model-value="set('amount', String($event))"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
      <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
        <MoneyAccountPicker
          :model-value="model.account_id"
          @update:model-value="set('account_id', $event)"
        />
      </div>
      <FieldRow label="Date">
        <UInput
          :model-value="model.date"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
          @update:model-value="set('date', String($event))"
        />
      </FieldRow>
    </template>
  </ListSection>
</template>
