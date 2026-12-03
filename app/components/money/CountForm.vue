<script setup lang="ts">
import type { Balance, MoneyCount } from '~/composables/useMoney'

/**
 * Count the jar: the book says what should be in it; she counts what is.
 * A difference is written as one line in "Count difference" on that day
 * (studio book), so the book matches the jar again — kept apart from the
 * month's real income and expenses. Any cash account: the jar or a wallet.
 */
const emit = defineEmits<{ saved: [MoneyCount] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useMoney()
const toast = useToast()
const { activeAccounts, ensure } = useLookups()

const cashAccounts = computed(() => activeAccounts.value.filter(a => a.kind === 'cash' || a.kind === 'wallet'))

const form = reactive({ account_id: '', currency: 'RSD', date: todayIso(), counted: '', note: '' })
const balance = ref<Balance | null>(null)
const loading = ref(false)

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  await ensure('accounts')
  Object.assign(form, { account_id: cashAccounts.value[0]?.id ?? '', currency: 'RSD', date: todayIso(), counted: '', note: '' })
  await loadBalance()
})

async function loadBalance() {
  loading.value = true
  try {
    balance.value = await api.balance(form.date)
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not read the balance'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    loading.value = false
  }
}

watch(() => form.date, () => {
  if (open.value) {
    loadBalance()
  }
})

const currencies = computed(() => {
  const list = (balance.value?.accounts ?? []).filter(a => a.account_id === form.account_id).map(a => a.currency)
  return list.length ? list : ['RSD']
})
watch(currencies, (list) => {
  if (!list.includes(form.currency)) {
    form.currency = list[0]!
  }
})

const expected = computed(() => balance.value?.accounts.find(a => a.account_id === form.account_id && a.currency === form.currency)?.balance ?? 0)
const counted = computed(() => parseQuickAmount(form.counted).amount)
const difference = computed(() => counted.value === null ? null : Math.round((counted.value - expected.value) * 100) / 100)

const problem = computed(() => {
  if (!form.account_id) {
    return 'Which jar?'
  }
  if (counted.value === null || counted.value < 0) {
    return 'How much is there?'
  }
  return null
})

const saving = ref(false)

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  try {
    const result = await api.addCount({
      account_id: form.account_id,
      counted: counted.value!,
      currency: form.currency,
      ...(form.date !== todayIso() ? { date: form.date } : {}),
      note: form.note.trim() || null
    })
    toast.add({
      title: result.difference ? `${formatSigned(result.difference, result.currency)} written` : 'The jar matches',
      description: result.difference ? 'One line in Count difference — the book matches the jar.' : undefined,
      color: 'success',
      icon: 'i-lucide-hand-coins'
    })
    emit('saved', result)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save the count'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <FormSlideover
    v-model:open="open"
    title="Count the Jar"
    :submit-label="difference ? 'Confirm' : 'Save'"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <ListSection>
      <FieldRow
        v-if="cashAccounts.length > 1"
        label="Jar"
      >
        <USelect
          v-model="form.account_id"
          :items="cashAccounts.map(a => ({ label: a.name, value: a.id }))"
          variant="none"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
          aria-label="Account"
        />
      </FieldRow>
      <FieldRow
        v-if="currencies.length > 1"
        label="Currency"
      >
        <SegmentedControl
          v-model="form.currency"
          label="Currency"
          class="w-40"
          :items="currencies.map(c => ({ label: c, value: c }))"
        />
      </FieldRow>
      <FieldRow label="Day">
        <UInput
          v-model="form.date"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end tabular-nums' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection :footer="`${difference ? 'Confirm writes the difference as one line in Count difference, so the book matches the jar. ' : ''}A count made today is the jar right now — payments you add later today still count. A count for an earlier day is the jar at the end of that day.`">
      <ListRow
        title="The book says"
        :value="loading ? '…' : formatMoney(expected, form.currency)"
        numeric
      />
      <FieldRow label="Counted">
        <UInput
          v-model="form.counted"
          variant="none"
          inputmode="decimal"
          placeholder="0"
          class="min-w-0 flex-1"
          :ui="{ base: 'px-0 text-end tabular-nums font-semibold' }"
          aria-label="Counted"
          autofocus
        />
        <span class="ps-1.5 text-body text-muted">{{ form.currency }}</span>
      </FieldRow>
      <ListRow
        v-if="difference !== null"
        title="Difference"
        numeric
      >
        <template #value>
          <span
            class="font-semibold"
            :class="difference === 0 ? 'text-money-in' : difference < 0 ? 'text-money-out' : 'text-highlighted'"
          >{{ difference === 0 ? 'Matches' : formatSigned(difference, form.currency) }}</span>
        </template>
      </ListRow>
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
