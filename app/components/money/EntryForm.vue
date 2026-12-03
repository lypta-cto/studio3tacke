<script setup lang="ts">
import type { Counterparty, Direction, EntryKind, EntryPayload, MoneyAccount, MoneyCategory, MoneyEntry } from '~/composables/useMoney'

/**
 * One line of the cash book, the whole record — opened from a ledger row to
 * correct or delete it. New lines go through the quick-add row instead.
 */
const props = defineProps<{
  entry: MoneyEntry | null
  accounts: MoneyAccount[]
  categories: MoneyCategory[]
  counterparties: Counterparty[]
}>()

const emit = defineEmits<{
  saved: [MoneyEntry]
  removed: [MoneyEntry]
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useMoney()
const { can } = useAuth()
const { confirm } = useConfirm()
const toast = useToast()

const form = reactive({
  kind: 'income' as EntryKind,
  amount: '',
  currency: 'RSD',
  date: '',
  account_id: undefined as string | undefined,
  to_account_id: undefined as string | undefined,
  category_id: undefined as string | undefined,
  counterparty: '',
  note: '',
  needs_invoice: false
})

watch(() => [open.value, props.entry] as const, ([isOpen, entry]) => {
  if (!isOpen || !entry) {
    return
  }
  Object.assign(form, {
    kind: entry.kind,
    amount: numberInput(entry.amount),
    currency: entry.currency,
    date: entry.date,
    account_id: entry.account_id,
    to_account_id: entry.to_account_id ?? undefined,
    category_id: entry.category_id ?? undefined,
    counterparty: entry.counterparty ?? '',
    note: entry.note ?? '',
    needs_invoice: entry.needs_invoice
  })
}, { immediate: true })

const direction = computed<Direction | null>(() => form.kind === 'transfer' ? null : form.kind)

// An archived account or category the line already has stays pickable
const accountItems = computed(() => props.accounts
  .filter(a => !a.archived || a.id === props.entry?.account_id || a.id === props.entry?.to_account_id)
  .map(a => ({ label: a.archived ? `${a.name} (archived)` : a.name, value: a.id, icon: accountIcon(a.kind) }))
)

const categoryItems = computed(() => props.categories
  .filter(c => c.direction === direction.value && (!c.archived || c.id === props.entry?.category_id))
  .map(c => ({ label: c.archived ? `${c.name} (archived)` : c.name, value: c.id, icon: c.icon ?? undefined }))
)

watch(() => form.kind, () => {
  const category = props.categories.find(c => c.id === form.category_id)
  if (category && category.direction !== direction.value) {
    form.category_id = undefined
  }
})

const problem = computed(() => {
  const amount = parseAmount(form.amount)
  if (amount === null || amount <= 0) {
    return 'The amount must be more than zero'
  }
  if (!form.date) {
    return 'Pick a date'
  }
  if (form.kind === 'transfer') {
    if (!form.to_account_id || form.to_account_id === form.account_id) {
      return 'A transfer goes from one account to another'
    }
  } else if (!form.category_id) {
    return 'Pick a category'
  }
  return null
})

const saving = ref(false)

async function save() {
  if (!props.entry || problem.value) {
    return
  }
  saving.value = true
  const body: EntryPayload = {
    kind: form.kind,
    amount: parseAmount(form.amount)!,
    currency: form.currency,
    date: form.date,
    account_id: form.account_id,
    to_account_id: form.kind === 'transfer' ? form.to_account_id : null,
    category_id: form.kind === 'transfer' ? null : form.category_id,
    counterparty: form.counterparty.trim() || null,
    note: form.note.trim() || null,
    needs_invoice: form.kind === 'income' && form.needs_invoice
  }
  try {
    emit('saved', await api.update(props.entry.id, body))
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not save that line'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  const entry = props.entry
  if (!entry) {
    return
  }
  const ok = await confirm({
    title: 'Delete this line?',
    description: `${ENTRY_KINDS[entry.kind].label}, ${formatMoney(entry.amount, entry.currency)} on ${longDate(entry.date)}${entry.counterparty ? ` — ${entry.counterparty}` : ''}. Balances are worked out again without it.`,
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    await api.remove(entry.id)
    emit('removed', entry)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not delete that line'), color: 'error', icon: 'i-lucide-circle-alert' })
  }
}

const datalistId = useId()
</script>

<template>
  <FormSlideover
    v-model:open="open"
    title="Edit Line"
    :description="entry ? `Added ${longDate(entry.created_at.slice(0, 10))}` : undefined"
    submit-label="Save"
    :loading="saving"
    :disabled="!!problem || !can('member')"
    :delete-label="can('member') ? 'Delete Line' : undefined"
    @submit="save"
    @delete="remove"
  >
    <MoneyKindToggle v-model="form.kind" />

    <ListSection>
      <FieldRow label="Amount">
        <UInput
          v-model="form.amount"
          inputmode="decimal"
          variant="none"
          autocomplete="off"
          placeholder="0"
          class="min-w-0 flex-1"
          :ui="{ base: `px-0 text-end text-headline tabular-nums ${ENTRY_KINDS[form.kind].amount}` }"
        />
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          variant="none"
          aria-label="Currency"
          class="shrink-0"
          :ui="{ base: 'pe-6 ps-2 text-muted' }"
        />
      </FieldRow>
      <FieldRow label="Date">
        <UInput
          v-model="form.date"
          type="date"
          variant="none"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection>
      <FieldRow :label="form.kind === 'transfer' ? 'From' : 'Account'">
        <USelect
          v-model="form.account_id"
          :items="accountItems"
          variant="none"
          class="w-full"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
        />
      </FieldRow>
      <FieldRow
        v-if="form.kind === 'transfer'"
        label="To"
      >
        <USelect
          v-model="form.to_account_id"
          :items="accountItems.filter(a => a.value !== form.account_id)"
          placeholder="Pick an account"
          variant="none"
          class="w-full"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
        />
      </FieldRow>
      <FieldRow
        v-else
        label="Category"
      >
        <USelect
          v-model="form.category_id"
          :items="categoryItems"
          placeholder="Pick a category"
          variant="none"
          class="w-full"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection footer="The customer, supplier or person — as you would write it.">
      <FieldRow :label="form.kind === 'expense' ? 'To whom' : 'From whom'">
        <UInput
          v-model="form.counterparty"
          :list="datalistId"
          autocomplete="off"
          variant="none"
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
        <datalist :id="datalistId">
          <option
            v-for="name in counterparties"
            :key="name.name"
            :value="name.name"
          />
        </datalist>
      </FieldRow>
      <FieldRow
        label="Note"
        stacked
      >
        <UTextarea
          v-model="form.note"
          :rows="1"
          autoresize
          variant="none"
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0' }"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      v-if="form.kind === 'income'"
      footer="A company paid — an invoice is owed from Fakturify."
    >
      <FieldRow label="Needs invoice">
        <USwitch v-model="form.needs_invoice" />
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
