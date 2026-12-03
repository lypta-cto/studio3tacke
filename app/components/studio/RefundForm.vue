<script setup lang="ts">
import type { PaymentTarget } from '~/composables/useStudio'

/**
 * Money given back without cancelling anything — an overpayment, a goodwill
 * refund: how much (at most what was paid), from cash or bank, the day. A
 * refund line in Money, in the income category it was paid in, so the
 * month's income drops where it was earned.
 */
const props = withDefaults(defineProps<{
  target: PaymentTarget | null
  paid: number
  currency?: string
  description?: string
}>(), {
  currency: 'RSD',
  description: undefined
})

const emit = defineEmits<{ saved: [] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useStudio()
const toast = useToast()

const form = reactive({ amount: '', account_id: undefined as string | undefined, date: todayIso(), note: '' })

watch(open, (isOpen) => {
  if (isOpen) {
    Object.assign(form, { amount: '', account_id: undefined, date: todayIso(), note: '' })
  }
})

const amount = computed(() => parseQuickAmount(form.amount).amount)

const problem = computed(() => {
  if (amount.value === null || amount.value <= 0) {
    return 'How much goes back?'
  }
  if (amount.value > props.paid) {
    return `${formatMoney(props.paid, props.currency)} was paid — at most that can go back`
  }
  return null
})

const saving = ref(false)

async function save() {
  if (!props.target || problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    await api.refund(props.target, {
      amount: amount.value!,
      ...(form.account_id ? { account_id: form.account_id } : {}),
      ...(form.date !== todayIso() ? { date: form.date } : {}),
      note: form.note.trim() || null
    })
    toast.add({ title: `${formatMoney(amount.value!, props.currency)} refunded`, description: 'A refund line in Money.', color: 'success', icon: 'i-lucide-undo-2' })
    emit('saved')
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not record the refund'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    title="Refund"
    :description="description"
    submit-label="Refund"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <ListSection :footer="`${formatMoney(paid, currency)} was paid.`">
      <FieldRow label="Amount">
        <UInput
          v-model="form.amount"
          variant="none"
          inputmode="decimal"
          placeholder="0"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums text-money-out' }"
          aria-label="Refund amount"
        />
        <span class="ps-1.5 text-body text-muted">{{ currency }}</span>
      </FieldRow>
      <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--ui-border)]">
        <MoneyAccountPicker v-model="form.account_id" />
      </div>
      <FieldRow label="Date">
        <UInput
          v-model="form.date"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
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
  </FormSlideover>
</template>
