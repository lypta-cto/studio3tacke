<script setup lang="ts">
import type {
  Counterparty,
  Direction,
  EntryKind,
  EntryPayload,
  MoneyAccount,
  MoneyCategory,
  MoneyEntry
} from '~/composables/useMoney'
import { ADJUSTMENT_CATEGORY, ENTRY_KINDS, readQuickAddMemory, writeQuickAddMemory } from '~/composables/useMoney'

/**
 * The quick-add row — the most used thing on the page. Milica types dozens
 * of lines a month, often on her phone, the way her Notes read: "+8000
 * Lara", "-3100 ads", "40e". Enter saves the line and the form stays open
 * on the amount for the next one; kind, account, date and the last category
 * per direction stay as they were.
 */
const props = withDefaults(defineProps<{
  accounts: MoneyAccount[]
  categories: MoneyCategory[]
  counterparties: Counterparty[]
  /** The month on screen: a new line lands in it */
  month: string
  /** Start on this kind (the "+" sheet's Payment in / Expense / Transfer) instead of the remembered one */
  kind?: EntryKind
  /** The iOS form layout for a sheet; without it, the one-row strip for a wide screen */
  stacked?: boolean
}>(), {
  kind: undefined,
  stacked: false
})

const emit = defineEmits<{ added: [MoneyEntry] }>()

const api = useMoney()
const toast = useToast()

const memory = readQuickAddMemory()

const activeAccounts = computed(() => props.accounts.filter(a => !a.archived))

function defaultAccount() {
  const remembered = activeAccounts.value.find(a => a.id === memory.account_id)
  return (remembered ?? activeAccounts.value.find(a => a.kind === 'cash') ?? activeAccounts.value[0])?.id
}

/** Today when the month on screen is this one, else its first day */
function defaultDate() {
  return props.month === thisMonth() ? todayIso() : `${props.month}-01`
}

const form = reactive({
  kind: (props.kind ?? memory.kind ?? 'income') as EntryKind,
  amount: '',
  currency: memory.currency ?? 'RSD',
  counterparty: '',
  category_id: undefined as string | undefined,
  account_id: undefined as string | undefined,
  to_account_id: undefined as string | undefined,
  date: defaultDate(),
  note: '',
  needs_invoice: false
})

/** The category was picked by hand for this line — a name typed after does not change it */
const categoryTouched = ref(false)

const book = useBook()
const direction = computed<Direction | null>(() => form.kind === 'transfer' ? null : form.kind === 'refund' ? 'income' : form.kind)

const categoryItems = computed(() => props.categories
  .filter(c => c.direction === direction.value && c.name !== ADJUSTMENT_CATEGORY && (!c.archived || c.id === form.category_id))
  .map(c => ({ label: c.name, value: c.id, icon: c.icon ?? undefined }))
)

const accountItems = computed(() => activeAccounts.value
  .map(a => ({ label: a.name, value: a.id, icon: accountIcon(a.kind) }))
)

const toAccountItems = computed(() => accountItems.value.filter(a => a.value !== form.account_id))

function rememberedCategory(dir: Direction | null) {
  if (!dir) {
    return undefined
  }
  const id = memory.category?.[dir]
  return props.categories.some(c => c.id === id && !c.archived) ? id : undefined
}

function fillDefaults() {
  form.account_id ??= defaultAccount()
  if (form.kind === 'transfer') {
    form.category_id = undefined
    if (!form.to_account_id || form.to_account_id === form.account_id) {
      form.to_account_id = toAccountItems.value.find(a => a.value === memory.to_account_id)?.value
        ?? toAccountItems.value[0]?.value
    }
  } else {
    const category = props.categories.find(c => c.id === form.category_id)
    if (!category || category.direction !== direction.value) {
      form.category_id = rememberedCategory(direction.value)
      categoryTouched.value = false
    }
  }
}

// The lists arrive after the form is made
watch(() => [props.accounts, props.categories], fillDefaults, { immediate: true })
watch(() => form.kind, fillDefaults)
watch(() => form.account_id, fillDefaults)
watch(() => props.month, () => {
  form.date = defaultDate()
})
watch(() => props.kind, (value) => {
  if (value) {
    form.kind = value
  }
})

/** "+8000" / "-3100" / "40e" set the kind and currency as they are typed */
watch(() => form.amount, (value) => {
  const parsed = parseQuickAmount(value)
  if (parsed.sign === '+' && form.kind !== 'income') {
    form.kind = 'income'
  } else if (parsed.sign === '-' && form.kind !== 'expense') {
    form.kind = 'expense'
  }
  if (parsed.currency) {
    form.currency = parsed.currency
  }
})

/** A name she has used before brings its category along */
watch(() => form.counterparty, (value) => {
  const known = props.counterparties.find(c => c.name.toLowerCase() === value.trim().toLowerCase())
  if (!known || categoryTouched.value || !known.last_category_id) {
    return
  }
  const category = props.categories.find(c => c.id === known.last_category_id)
  if (category && !category.archived && category.direction === direction.value) {
    form.category_id = category.id
  }
})

const amount = computed(() => parseQuickAmount(form.amount).amount)

const problem = computed(() => {
  if (amount.value === null || amount.value <= 0) {
    return 'Type an amount'
  }
  if (!form.account_id) {
    return 'Pick an account'
  }
  if (form.kind === 'transfer') {
    if (!form.to_account_id) {
      return 'Pick where the money went'
    }
    if (form.to_account_id === form.account_id) {
      return 'A transfer goes from one account to another'
    }
  } else if (!form.category_id) {
    return 'Pick a category'
  }
  return null
})

const saving = ref(false)
const amountInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>('amountInput')

async function submit() {
  if (saving.value) {
    return
  }
  if (problem.value) {
    toast.add({ title: problem.value, color: 'warning', icon: 'i-lucide-circle-alert' })
    return
  }
  saving.value = true
  const body: EntryPayload = {
    kind: form.kind,
    amount: amount.value!,
    currency: form.currency,
    date: form.date || undefined,
    account_id: form.account_id,
    to_account_id: form.kind === 'transfer' ? form.to_account_id : null,
    category_id: form.kind === 'transfer' ? null : form.category_id,
    counterparty: form.counterparty.trim() || null,
    note: form.note.trim() || null,
    needs_invoice: form.kind === 'income' && form.needs_invoice,
    // A new line goes to the book on screen (a transfer belongs to none)
    ...(form.kind !== 'transfer' ? { book: book.value } : {})
  }
  try {
    const entry = await api.add(body)
    if (entry.warning) {
      toast.add({ title: entry.warning, color: 'warning', icon: 'i-lucide-circle-alert' })
    }
    emit('added', entry)

    memory.kind = form.kind
    memory.account_id = form.account_id
    memory.currency = form.currency
    if (form.kind === 'transfer') {
      memory.to_account_id = form.to_account_id
    } else {
      memory.category = { ...memory.category, [form.kind]: form.category_id }
    }
    writeQuickAddMemory(memory)

    // Ready for the next line: what changes line to line is cleared
    form.amount = ''
    form.counterparty = ''
    form.note = ''
    form.needs_invoice = false
    categoryTouched.value = false
    amountInput.value?.inputRef?.focus()
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add that line'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

const datalistId = useId()

// In the sheet the amount is what is typed first: the keyboard comes up on it
onMounted(() => {
  if (props.stacked) {
    setTimeout(() => amountInput.value?.inputRef?.focus(), 350)
  }
})
</script>

<template>
  <!-- In a sheet: an iOS form, essentials first -->
  <form
    v-if="stacked"
    class="flex flex-col gap-6"
    @submit.prevent="submit"
  >
    <MoneyKindToggle v-model="form.kind" />

    <ListSection>
      <div class="flex items-center gap-2 px-4 py-3">
        <UInput
          ref="amountInput"
          v-model="form.amount"
          variant="none"
          class="min-w-0 flex-1"
          inputmode="decimal"
          enterkeyhint="done"
          autocomplete="off"
          placeholder="0"
          aria-label="Amount — +8000 is money in, -3100 money out, 40e is in euros"
          :ui="{ base: `px-0 text-end text-[34px]! leading-tight font-semibold tabular-nums placeholder:text-dimmed ${ENTRY_KINDS[form.kind].amount}` }"
        />
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          variant="none"
          aria-label="Currency"
          class="shrink-0"
          :ui="{ base: 'pe-6 ps-1 text-title-3 text-muted' }"
        />
      </div>
    </ListSection>

    <ListSection footer="Type “+8000”, “-3100” or “40e” — the sign picks In or Out, “e” euros, “8k” is 8,000.">
      <FieldRow :label="form.kind === 'income' ? 'From whom' : form.kind === 'expense' ? 'To whom' : 'Who'">
        <UInput
          v-model="form.counterparty"
          :list="datalistId"
          variant="none"
          autocomplete="off"
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow
        v-if="form.kind !== 'transfer'"
        label="Category"
      >
        <USelect
          v-model="form.category_id"
          :items="categoryItems"
          variant="none"
          placeholder="Pick one"
          class="w-full"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
          @update:model-value="categoryTouched = true"
        />
      </FieldRow>
      <FieldRow :label="form.kind === 'transfer' ? 'From' : 'Account'">
        <USelect
          v-model="form.account_id"
          :items="accountItems"
          variant="none"
          placeholder="Pick one"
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
          :items="toAccountItems"
          variant="none"
          placeholder="Pick one"
          class="w-full"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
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
      <FieldRow label="Note">
        <UInput
          v-model="form.note"
          variant="none"
          autocomplete="off"
          placeholder="Optional"
          class="w-full"
          :ui="{ base: 'px-0 text-end' }"
        />
      </FieldRow>
      <FieldRow
        v-if="form.kind === 'income'"
        label="Needs invoice"
        hint="A company paid"
      >
        <USwitch v-model="form.needs_invoice" />
      </FieldRow>
    </ListSection>

    <UButton
      type="submit"
      label="Add"
      size="xl"
      block
      :loading="saving"
    />
    <p class="-mt-3 text-center text-footnote text-muted">
      The sheet stays open for the next line.
    </p>
  </form>

  <!-- On a wide screen: one row, Enter adds and stays on the amount -->
  <ListSection
    v-else
    header="Quick Add"
    footer="+8000 is money in, -3100 money out, 40e is in euros, 8k is 8,000. Enter adds the line and stays here for the next one."
    padded
  >
    <form
      class="grid grid-cols-12 items-center gap-2"
      @submit.prevent="submit"
    >
      <MoneyKindToggle
        v-model="form.kind"
        class="col-span-3"
      />

      <UFieldGroup class="col-span-3 flex">
        <UInput
          ref="amountInput"
          v-model="form.amount"
          class="min-w-0 flex-1"
          inputmode="decimal"
          enterkeyhint="done"
          autocomplete="off"
          placeholder="Amount"
          aria-label="Amount — +8000 is money in, -3100 money out, 40e is in euros"
          title="+8000 is money in, -3100 money out, 40e is in euros, 8k is 8000"
          :ui="{ base: `text-right font-semibold tabular-nums ${ENTRY_KINDS[form.kind].amount}` }"
        />
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          aria-label="Currency"
          class="w-20 shrink-0"
        />
      </UFieldGroup>

      <UInput
        v-model="form.counterparty"
        class="col-span-2"
        :list="datalistId"
        autocomplete="off"
        icon="i-lucide-user-round"
        :placeholder="form.kind === 'income' ? 'From whom' : form.kind === 'expense' ? 'To whom' : 'Who (optional)'"
        aria-label="Counterparty"
      />

      <USelect
        v-if="form.kind !== 'transfer'"
        v-model="form.category_id"
        class="col-span-2"
        :items="categoryItems"
        placeholder="Category"
        aria-label="Category"
        @update:model-value="categoryTouched = true"
      />
      <USelect
        v-else
        v-model="form.to_account_id"
        class="col-span-2"
        :items="toAccountItems"
        placeholder="To"
        aria-label="To account"
        icon="i-lucide-arrow-right"
      />

      <USelect
        v-model="form.account_id"
        class="col-span-2"
        :items="accountItems"
        :placeholder="form.kind === 'transfer' ? 'From' : 'Account'"
        :aria-label="form.kind === 'transfer' ? 'From account' : 'Account'"
      />

      <UInput
        v-model="form.date"
        type="date"
        class="col-span-2"
        aria-label="Date"
      />

      <UInput
        v-model="form.note"
        class="col-span-6"
        autocomplete="off"
        icon="i-lucide-sticky-note"
        placeholder="Note (optional)"
        aria-label="Note"
      />

      <div class="col-span-2 flex h-8 items-center">
        <USwitch
          v-if="form.kind === 'income'"
          v-model="form.needs_invoice"
          size="sm"
          label="Invoice"
          title="Needs an invoice — a company paid (Fakturify)"
        />
      </div>

      <UButton
        type="submit"
        class="col-span-2 justify-center"
        icon="i-lucide-corner-down-left"
        label="Add"
        :loading="saving"
        :title="problem ?? 'Add the line (Enter)'"
      />
    </form>
  </ListSection>

  <datalist :id="datalistId">
    <option
      v-for="name in counterparties"
      :key="name.name"
      :value="name.name"
    />
  </datalist>
</template>
