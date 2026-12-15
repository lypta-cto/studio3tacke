<script setup lang="ts">
import type { Book, Counterparty, Direction, EntryKind, EntryPayload, MoneyAccount, MoneyCategory, MoneyEntry } from '~/composables/useMoney'
import { ADJUSTMENT_CATEGORY } from '~/composables/useMoney'

/**
 * One line of the cash book, the whole record — opened from a ledger row to
 * correct or delete it. "Pays for" links to what the line belongs to: the
 * booking, course block, voucher or sale it was paid for, the event it was
 * spent on, the person it came from, the team member paid out, or the jar
 * count it evens out. New lines go through the quick-add row instead.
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
  needs_invoice: false,
  book: 'studio' as Book,
  team_member_id: undefined as string | undefined
})

const { team, clients, ensure } = useLookups()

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
    needs_invoice: entry.needs_invoice,
    book: entry.book ?? 'studio',
    team_member_id: entry.team_member_id ?? undefined
  })
  ensure('team', 'clients')
}, { immediate: true })

/** A refund is booked against an income category: the income it gives back */
const direction = computed<Direction | null>(() => form.kind === 'transfer' ? null : form.kind === 'refund' ? 'income' : form.kind)
const isRefund = computed(() => props.entry?.kind === 'refund')
const isCount = computed(() => !!props.entry?.count_id)
const category = computed(() => props.categories.find(c => c.id === form.category_id) ?? null)

/** What the line pays for or belongs to: one row each, tapping through */
const links = computed(() => {
  const e = props.entry
  if (!e) {
    return []
  }
  const client = e.client_id ? clients.value.find(c => c.id === e.client_id) : null
  const member = e.team_member_id ? team.value.find(t => t.id === e.team_member_id) : null
  return [
    e.booking_id ? { title: 'A booking', icon: 'i-lucide-ticket', color: 'red' as const, to: `/studio/bookings/${e.booking_id}` } : null,
    e.enrollment_id ? { title: 'A course block', icon: 'i-lucide-graduation-cap', color: 'teal' as const, to: `/studio/courses/${e.enrollment_id}` } : null,
    e.voucher_id ? { title: 'A gift voucher', icon: 'i-lucide-gift', color: 'purple' as const, to: `/studio/vouchers/${e.voucher_id}` } : null,
    e.sale_id ? { title: 'A sale', icon: 'i-lucide-shopping-bag', color: 'indigo' as const, to: `/studio/sales/${e.sale_id}` } : null,
    e.session_id ? { title: 'Spent on a session or event', icon: 'i-lucide-party-popper', color: 'pink' as const, to: `/studio/sessions/${e.session_id}` } : null,
    e.client_id ? { title: client?.name ?? 'Their profile', icon: client?.kind === 'company' ? 'i-lucide-building-2' : 'i-lucide-user', color: 'gray' as const, to: `/studio/clients/${e.client_id}` } : null,
    e.team_member_id && !(category.value?.group === 'payouts') ? { title: `Paid to ${member?.name ?? 'the team'}`, icon: 'i-lucide-hand-coins', color: 'teal' as const, to: undefined } : null,
    e.count_id ? { title: 'A jar count difference', icon: 'i-lucide-hand-coins', color: 'green' as const, to: undefined } : null
  ].filter(link => link !== null)
})

// An archived account or category the line already has stays pickable
const accountItems = computed(() => props.accounts
  .filter(a => !a.archived || a.id === props.entry?.account_id || a.id === props.entry?.to_account_id)
  .map(a => ({ label: a.archived ? `${a.name} (archived)` : a.name, value: a.id, icon: accountIcon(a.kind) }))
)

const categoryItems = computed(() => props.categories
  .filter(c => c.direction === direction.value && (!c.archived || c.id === props.entry?.category_id))
  .filter(c => c.name !== ADJUSTMENT_CATEGORY || c.id === props.entry?.category_id)
  .map(c => ({ label: `${c.archived ? `${c.name} (archived)` : c.name}${c.direction === 'expense' && c.group ? ` · ${groupMeta(c.group).label}` : ''}`, value: c.id, icon: c.icon ?? undefined }))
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
  const full: EntryPayload = {
    kind: form.kind,
    amount: parseAmount(form.amount)!,
    currency: form.currency,
    date: form.date,
    account_id: form.account_id,
    to_account_id: form.kind === 'transfer' ? form.to_account_id : null,
    category_id: form.kind === 'transfer' ? null : form.category_id,
    counterparty: form.counterparty.trim() || null,
    note: form.note.trim() || null,
    needs_invoice: form.kind === 'income' && form.needs_invoice,
    ...(form.kind !== 'transfer' ? { book: form.book } : {}),
    ...(form.kind === 'expense' ? { team_member_id: form.team_member_id ?? null } : {})
  }
  // A count's line is locked: only what it is called and its note change
  const body: EntryPayload = isCount.value
    ? { category_id: full.category_id, note: full.note, counterparty: full.counterparty }
    : full
  try {
    const saved = await api.update(props.entry.id, body)
    if (saved.warning) {
      toast.add({ title: saved.warning, color: 'warning', icon: 'i-lucide-circle-alert' })
    }
    emit('saved', saved)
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
    title: entry.count_id ? 'Delete the jar count?' : 'Delete this line?',
    description: entry.count_id
      ? `The count and its ${formatSigned(entry.kind === 'expense' ? -entry.amount : entry.amount, entry.currency)} line go; the book says what it said before the count.`
      : `${ENTRY_KINDS[entry.kind].label}, ${formatMoney(entry.amount, entry.currency)} on ${longDate(entry.date)}${entry.counterparty ? ` — ${entry.counterparty}` : ''}. Balances are worked out again without it.`,
    confirmLabel: 'Delete',
    color: 'error',
    icon: 'i-lucide-trash-2'
  })
  if (!ok) {
    return
  }
  try {
    // A count's line goes with its count
    await (entry.count_id ? api.removeCount(entry.count_id) : api.remove(entry.id))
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
    :delete-label="can('member') ? (isCount ? 'Delete the Count' : 'Delete Line') : undefined"
    @submit="save"
    @delete="remove"
  >
    <MoneyKindToggle
      v-if="!isRefund && !isCount"
      v-model="form.kind"
    />
    <p
      v-else
      class="px-4 text-subhead text-ink-2"
    >
      {{ isRefund ? 'A refund: money given back, out of the income it was paid in.' : 'Evens the book out after a jar count. Its amount stays; delete the count to undo it.' }}
    </p>

    <ListSection
      v-if="links.length"
      header="Pays for"
    >
      <ListRow
        v-for="link in links"
        :key="link.title"
        :title="link.title"
        :icon="link.icon"
        :icon-color="link.color"
        :to="link.to"
        :chevron="!!link.to"
        @click="link.to ? open = false : undefined"
      />
    </ListSection>

    <ListSection>
      <FieldRow label="Amount">
        <UInput
          v-model="form.amount"
          inputmode="decimal"
          variant="none"
          autocomplete="off"
          placeholder="0"
          class="min-w-0 flex-1"
          :ui="{ base: `px-0 text-end font-mono text-[17px] font-semibold ${ENTRY_KINDS[form.kind].amount}` }"
          :disabled="isCount"
        />
        <USelect
          v-model="form.currency"
          :items="CURRENCIES"
          variant="none"
          aria-label="Currency"
          class="shrink-0"
          :disabled="isCount"
          :ui="{ base: 'pe-6 ps-2 text-ink-2' }"
        />
      </FieldRow>
      <ListRow
        v-if="entry?.original_amount && entry.original_currency"
        title="Charged as"
        :value="formatMoney(entry.original_amount, entry.original_currency)"
        numeric
      />
      <FieldRow label="Date">
        <UInput
          v-model="form.date"
          type="date"
          variant="none"
          :disabled="isCount"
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
          :disabled="isCount"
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

    <ListSection v-if="form.kind === 'expense' && category?.group === 'payouts'">
      <FieldRow label="Paid to">
        <USelect
          :model-value="form.team_member_id ?? 'none'"
          :items="[{ label: 'Nobody', value: 'none' }, ...team.filter(t => t.active || t.id === form.team_member_id).map(t => ({ label: t.name, value: t.id }))]"
          variant="none"
          class="w-full"
          :ui="{ base: 'justify-end text-end', value: 'text-end' }"
          aria-label="Paid to"
          @update:model-value="(value: string) => form.team_member_id = value === 'none' ? undefined : value"
        />
      </FieldRow>
    </ListSection>

    <ListSection
      v-if="form.kind !== 'transfer'"
      footer="Radnja is Milica's own shop book; a transfer belongs to no book."
    >
      <FieldRow label="Book">
        <SegmentedControl
          v-if="!isCount"
          v-model="form.book"
          label="Book"
          class="w-48"
          :items="BOOKS.map(b => ({ label: b.label, value: b.value }))"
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
      class="-mt-2 px-4 text-footnote text-amber"
    >
      {{ problem }}
    </p>
  </FormSlideover>
</template>
