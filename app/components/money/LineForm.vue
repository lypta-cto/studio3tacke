<script setup lang="ts">
import type { Book, EntryKind, EntryPayload, MoneyEntry } from '~/composables/useMoney'
import type { StudioEvent } from '~/composables/useStudio'
import { ADJUSTMENT_CATEGORY, ENTRY_KINDS, EXPENSE_GROUPS, readQuickAddMemory, writeQuickAddMemory } from '~/composables/useMoney'

/**
 * A new line in the book, the "+"'s Expense, Transfer and Payment in →
 * Other income: the amount first (big, "+8000" / "-3100" / "40e" read the
 * way her notes are written), the category (an expense's by group: Fixed,
 * Variable, Materials, Marketing, Payouts, Other), Cash · Bank. "More" holds
 * the rest: who, the day, the event it was spent on, the team member a
 * payout went to, the book (Studio or Radnja), a note.
 *
 * `sessionId` (an event's "Add Cost") and `teamMemberId` start it linked.
 */
const props = withDefaults(defineProps<{
  kind?: Exclude<EntryKind, 'refund'>
  /** Hide In / Out / Transfer (the "+" already asked) */
  lockKind?: boolean
  sessionId?: string
  teamMemberId?: string
  /** Shown under the title: what it is for ("Cost of 4U team building") */
  description?: string
  /** Whose money it is (opened from a profile): the counterparty, and the line is theirs */
  client?: { id: string, name: string } | null
}>(), {
  kind: 'expense',
  lockKind: false,
  sessionId: undefined,
  teamMemberId: undefined,
  description: undefined,
  client: null
})

const emit = defineEmits<{ added: [MoneyEntry] }>()

const open = defineModel<boolean>('open', { default: false })

const api = useMoney()
const studio = useStudio()
const toast = useToast()
const book = useBook()
const { categories, activeTeam, accounts, ensure } = useLookups()

const form = reactive({
  kind: 'expense' as Exclude<EntryKind, 'refund'>,
  amount: '',
  currency: 'RSD',
  category_id: undefined as string | undefined,
  account_id: undefined as string | undefined,
  to_account_id: undefined as string | undefined,
  counterparty: '',
  date: todayIso(),
  session_id: undefined as string | undefined,
  team_member_id: undefined as string | undefined,
  book: 'studio' as Book,
  note: '',
  needs_invoice: false,
  /** A card charge in another currency: what it was there (shown, never summed) */
  original_amount: '',
  original_currency: 'EUR'
})

const more = ref(false)
const events = ref<StudioEvent[]>([])

watch(open, async (isOpen) => {
  if (!isOpen) {
    return
  }
  await ensure('accounts', 'categories', 'team')
  const memory = readQuickAddMemory()
  Object.assign(form, {
    kind: props.kind,
    amount: '',
    currency: 'RSD',
    category_id: undefined,
    account_id: undefined,
    to_account_id: undefined,
    counterparty: props.client?.name ?? '',
    date: todayIso(),
    session_id: props.sessionId,
    team_member_id: props.teamMemberId,
    book: book.value,
    note: '',
    needs_invoice: false,
    original_amount: '',
    original_currency: 'EUR'
  })
  if (props.kind !== 'transfer') {
    const remembered = memory.category?.[props.kind]
    form.category_id = categories.value.some(c => c.id === remembered && !c.archived && c.direction === props.kind) ? remembered : undefined
  }
  more.value = !!props.sessionId || !!props.teamMemberId
  if (props.kind === 'expense') {
    studio.events({ from: addDays(todayIso(), -120), to: addDays(todayIso(), 120) }).then((list) => {
      events.value = list
    }).catch(() => null)
  }
}, { immediate: true })

/** "+8000" / "-3100" / "40e" set the kind and currency as they are typed */
watch(() => form.amount, (value) => {
  const parsed = parseQuickAmount(value)
  if (!props.lockKind && parsed.sign === '+') {
    form.kind = 'income'
  } else if (!props.lockKind && parsed.sign === '-') {
    form.kind = 'expense'
  }
  if (parsed.currency) {
    form.currency = parsed.currency
  }
})

watch(() => form.kind, () => {
  const category = categories.value.find(c => c.id === form.category_id)
  if (category && category.direction !== form.kind) {
    form.category_id = undefined
  }
})

const category = computed(() => categories.value.find(c => c.id === form.category_id) ?? null)
const isPayout = computed(() => category.value?.group === 'payouts')

/** An expense's categories under their group; income plain */
const categoryItems = computed(() => {
  if (form.kind === 'income') {
    return categories.value
      .filter(c => c.direction === 'income' && !c.archived && c.name !== ADJUSTMENT_CATEGORY)
      .map(c => ({ label: c.name, value: c.id }))
  }
  return EXPENSE_GROUPS
    .map(group => [
      { type: 'label' as const, label: group.label },
      ...categories.value
        .filter(c => c.direction === 'expense' && !c.archived && c.name !== ADJUSTMENT_CATEGORY && (c.group ?? 'other') === group.value)
        .map(c => ({ label: c.name, value: c.id }))
    ])
    .filter(list => list.length > 1)
})

const teamItems = computed(() => activeTeam.value.map(t => ({ label: t.name, value: t.id })))
const eventItems = computed(() => [
  { label: 'None', value: 'none' },
  ...events.value.map(e => ({ label: `${sessionName(e.session)} · ${e.session.starts_at ? shortDate(dayOfIso(e.session.starts_at)) : 'date to be set'}`, value: e.session.id }))
])

const amount = computed(() => parseQuickAmount(form.amount).amount)
const originalAmount = computed(() => parseQuickAmount(form.original_amount).amount)

const problem = computed(() => {
  if (amount.value === null || amount.value <= 0) {
    return 'Type an amount'
  }
  if (!form.account_id) {
    return 'Pick an account'
  }
  if (form.kind === 'transfer') {
    if (!form.to_account_id || form.to_account_id === form.account_id) {
      return 'A transfer goes from one account to another'
    }
  } else if (!form.category_id) {
    return 'Pick a category'
  }
  // A bank account holds only its own currency: the RSD that left it, the EUR under More
  const account = accounts.value.find(a => a.id === form.account_id)
  if (account && account.kind !== 'cash' && account.kind !== 'wallet' && form.currency !== account.currency) {
    return `${account.name} holds ${account.currency} — type the ${account.currency} that left it; the ${form.currency} goes under More`
  }
  if (form.original_amount.trim() && (originalAmount.value === null || originalAmount.value <= 0 || form.original_currency === form.currency)) {
    return 'The original amount is a number, in another currency'
  }
  return null
})

const saving = ref(false)

async function save() {
  if (problem.value || saving.value) {
    return
  }
  saving.value = true
  const team = activeTeam.value.find(t => t.id === form.team_member_id)
  const body: EntryPayload = {
    kind: form.kind,
    amount: amount.value!,
    currency: form.currency,
    date: form.date || undefined,
    account_id: form.account_id,
    to_account_id: form.kind === 'transfer' ? form.to_account_id : null,
    category_id: form.kind === 'transfer' ? null : form.category_id,
    counterparty: form.counterparty.trim() || (form.kind === 'expense' && team ? team.name : null),
    note: form.note.trim() || null,
    needs_invoice: form.kind === 'income' && form.needs_invoice,
    ...(form.kind !== 'transfer' ? { book: form.book } : {}),
    // Opened from a profile and still their name: the line is theirs
    ...(props.client && form.kind !== 'transfer' && form.counterparty.trim() === props.client.name ? { client_id: props.client.id } : {}),
    ...(form.kind === 'expense' && form.session_id ? { session_id: form.session_id } : {}),
    ...(form.kind === 'expense' && form.team_member_id ? { team_member_id: form.team_member_id } : {}),
    ...(form.original_amount.trim() && originalAmount.value ? { original_amount: originalAmount.value, original_currency: form.original_currency } : {})
  }
  try {
    const entry = await api.add(body)
    const memory = readQuickAddMemory()
    if (form.kind !== 'transfer') {
      memory.category = { ...memory.category, [form.kind]: form.category_id }
    }
    writeQuickAddMemory(memory)
    toast.add({
      title: `${ENTRY_KINDS[entry.kind].label} ${ENTRY_KINDS[entry.kind].sign}${formatMoney(entry.amount, entry.currency)}`,
      description: entry.warning ?? [category.value?.name, accounts.value.find(a => a.id === entry.account_id)?.name, entry.book === 'radnja' ? 'Radnja' : null].filter(Boolean).join(' · '),
      color: entry.warning ? 'warning' : 'success',
      icon: ENTRY_KINDS[entry.kind].icon
    })
    emit('added', entry)
    open.value = false
  } catch (error) {
    toast.add({ title: apiErrorMessage(error, 'Could not add that line'), color: 'error', icon: 'i-lucide-circle-alert' })
  } finally {
    saving.value = false
  }
}

const title = computed(() => form.kind === 'income' ? 'Payment In' : form.kind === 'expense' ? 'Expense' : 'Transfer')
const amountInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>('amountInput')
watch(open, (isOpen) => {
  if (isOpen) {
    setTimeout(() => amountInput.value?.inputRef?.focus(), 350)
  }
})

const moreSummary = computed(() => [
  form.date === todayIso() ? 'Today' : shortDate(form.date),
  form.counterparty.trim() || null,
  form.book === 'radnja' ? 'Radnja' : null,
  form.session_id ? 'event' : null
].filter(Boolean).join(' · '))
</script>

<template>
  <FormSlideover
    v-model:open="open"
    :title="title"
    :description="description"
    submit-label="Add"
    :loading="saving"
    :disabled="!!problem"
    @submit="save"
  >
    <MoneyKindToggle
      v-if="!lockKind"
      :model-value="form.kind"
      @update:model-value="form.kind = $event as typeof form.kind"
    />

    <ListSection>
      <div class="flex items-center gap-2 px-4 py-3">
        <UInput
          ref="amountInput"
          v-model="form.amount"
          variant="none"
          class="min-w-0 flex-1"
          inputmode="decimal"
          autocomplete="off"
          placeholder="0"
          aria-label="Amount"
          :ui="{ base: `px-0 text-end text-[34px]! leading-tight font-semibold tabular-nums placeholder:text-ink-3 ${ENTRY_KINDS[form.kind].amount}` }"
        />
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          variant="none"
          aria-label="Currency"
          class="shrink-0"
          :ui="{ base: 'pe-6 ps-1 text-title-3 text-ink-2' }"
        />
      </div>
    </ListSection>

    <ListSection>
      <FieldRow
        v-if="form.kind !== 'transfer'"
        label="Category"
      >
        <USelect
          v-model="form.category_id"
          :items="categoryItems"
          variant="none"
          placeholder="Pick one"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
          aria-label="Category"
        />
      </FieldRow>
      <FieldRow
        v-if="isPayout && form.kind === 'expense'"
        label="Paid to"
      >
        <USelect
          v-model="form.team_member_id"
          :items="teamItems"
          variant="none"
          placeholder="Who"
          class="w-full min-w-0"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
          aria-label="Paid to"
        />
      </FieldRow>
      <div class="px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--wb-line)] last:shadow-none">
        <p
          v-if="form.kind === 'transfer'"
          class="mb-1.5 text-footnote text-ink-2"
        >
          From
        </p>
        <MoneyAccountPicker v-model="form.account_id" />
      </div>
      <div
        v-if="form.kind === 'transfer'"
        class="px-4 py-2.5"
      >
        <p class="mb-1.5 text-footnote text-ink-2">
          To
        </p>
        <MoneyAccountPicker
          v-model="form.to_account_id"
          :exclude="form.account_id"
        />
      </div>
    </ListSection>

    <ListSection>
      <ListRow
        title="More"
        :subtitle="more ? undefined : moreSummary"
        icon="i-lucide-ellipsis"
        :chevron="false"
        @click="more = !more"
      >
        <template #trailing>
          <UIcon
            name="i-lucide-chevron-down"
            class="size-4 text-ink-3 transition-transform"
            :class="more ? 'rotate-180' : ''"
          />
        </template>
      </ListRow>
      <template v-if="more">
        <FieldRow
          v-if="form.kind !== 'transfer'"
          label="Charged as"
          hint="A card charge in another currency"
        >
          <UInput
            v-model="form.original_amount"
            variant="none"
            inputmode="decimal"
            placeholder="Optional"
            class="min-w-0 flex-1"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
            aria-label="Original amount"
          />
          <USelect
            v-model="form.original_currency"
            :items="CURRENCIES.filter(c => c !== form.currency)"
            variant="none"
            aria-label="Original currency"
            class="shrink-0"
            :ui="{ base: 'pe-6 ps-1.5 text-ink-2', trailingIcon: 'text-ink-3' }"
          />
        </FieldRow>
        <FieldRow :label="form.kind === 'income' ? 'From whom' : form.kind === 'expense' ? 'To whom' : 'Who'">
          <UInput
            v-model="form.counterparty"
            variant="none"
            autocomplete="off"
            placeholder="Optional"
            class="w-full"
            :ui="{ base: 'px-0 text-end' }"
          />
        </FieldRow>
        <FieldRow label="Date">
          <UInput
            v-model="form.date"
            type="date"
            variant="none"
            class="w-full"
            :ui="{ base: 'px-0 text-end tabular-nums' }"
          />
        </FieldRow>
        <FieldRow
          v-if="form.kind === 'expense'"
          label="For an event"
        >
          <USelect
            :model-value="form.session_id ?? 'none'"
            :items="eventItems"
            variant="none"
            class="w-full min-w-0"
            :ui="{ base: 'justify-end text-end', value: 'text-end truncate' }"
            aria-label="For an event"
            @update:model-value="form.session_id = $event === 'none' ? undefined : String($event)"
          />
        </FieldRow>
        <FieldRow
          v-if="form.kind === 'expense' && !isPayout"
          label="Team member"
        >
          <USelect
            :model-value="form.team_member_id ?? 'none'"
            :items="[{ label: 'None', value: 'none' }, ...teamItems]"
            variant="none"
            class="w-full min-w-0"
            :ui="{ base: 'justify-end text-end', value: 'text-end' }"
            aria-label="Team member"
            @update:model-value="form.team_member_id = $event === 'none' ? undefined : String($event)"
          />
        </FieldRow>
        <div
          v-if="form.kind !== 'transfer'"
          class="flex items-center gap-3 px-4 py-2.5 shadow-[inset_0_-0.5px_0_var(--wb-line)]"
        >
          <span class="shrink-0 text-body text-ink">Book</span>
          <SegmentedControl
            v-model="form.book"
            label="Book"
            :items="BOOKS.map(b => ({ label: b.long, value: b.value }))"
          />
        </div>
        <FieldRow
          v-if="form.kind === 'income'"
          label="Needs invoice"
          hint="A company paid"
        >
          <USwitch v-model="form.needs_invoice" />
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
            placeholder="Optional"
            class="w-full"
            :ui="{ base: 'px-0' }"
          />
        </FieldRow>
      </template>
    </ListSection>
    <p
      v-if="form.book === 'radnja' && form.kind !== 'transfer'"
      class="-mt-3 px-4 text-footnote text-ink-2"
    >
      In the Radnja’s book — it does not change the studio’s result.
    </p>
    <p
      v-if="problem && amount !== null"
      class="-mt-2 px-4 text-footnote text-amber"
    >
      {{ problem }}
    </p>
  </FormSlideover>
</template>
