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
    title="Edit line"
    :description="entry ? `Added ${longDate(entry.created_at.slice(0, 10))}` : undefined"
    :loading="saving"
    :disabled="!!problem || !can('member')"
    @submit="save"
  >
    <UFormField label="Kind">
      <MoneyKindToggle v-model="form.kind" />
    </UFormField>

    <div class="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
      <UFormField label="Amount">
        <UInput
          v-model="form.amount"
          inputmode="decimal"
          class="w-full"
          :ui="{ base: 'text-right tabular-nums' }"
        />
      </UFormField>
      <UFormField label="Currency">
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField label="Date">
      <UInput
        v-model="form.date"
        type="date"
        class="w-full"
      />
    </UFormField>

    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField :label="form.kind === 'transfer' ? 'From' : 'Account'">
        <USelect
          v-model="form.account_id"
          :items="accountItems"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-if="form.kind === 'transfer'"
        label="To"
      >
        <USelect
          v-model="form.to_account_id"
          :items="accountItems.filter(a => a.value !== form.account_id)"
          placeholder="Pick an account"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-else
        label="Category"
      >
        <USelect
          v-model="form.category_id"
          :items="categoryItems"
          placeholder="Pick a category"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      label="Counterparty"
      help="The customer, supplier or person — as you would write it."
    >
      <UInput
        v-model="form.counterparty"
        :list="datalistId"
        autocomplete="off"
        class="w-full"
      />
      <datalist :id="datalistId">
        <option
          v-for="name in counterparties"
          :key="name.name"
          :value="name.name"
        />
      </datalist>
    </UFormField>

    <UFormField label="Note">
      <UTextarea
        v-model="form.note"
        :rows="2"
        autoresize
        class="w-full"
      />
    </UFormField>

    <UCheckbox
      v-if="form.kind === 'income'"
      v-model="form.needs_invoice"
      label="Needs invoice"
      description="A company paid — an invoice is owed from Fakturify."
    />

    <p
      v-if="problem"
      class="text-xs text-warning"
    >
      {{ problem }}
    </p>

    <template #footer>
      <div class="flex w-full items-center gap-2">
        <UButton
          v-if="can('member')"
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Delete"
          :disabled="saving"
          @click="remove"
        />
        <span class="ml-auto" />
        <UButton
          label="Cancel"
          color="neutral"
          variant="outline"
          :disabled="saving"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="form-slideover"
          label="Save"
          :loading="saving"
          :disabled="!!problem || !can('member')"
        />
      </div>
    </template>
  </FormSlideover>
</template>
