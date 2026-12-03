<script setup lang="ts">
import type { MoneyAccount, MoneyCategory, MoneyEntry } from '~/composables/useMoney'

/**
 * The month's lines as a ledger sheet (docs/style.md): date, kind, who and
 * what, category, account (→ the other account for a transfer), the amount
 * — green in, red out, plain for money that only moved — and a flag when a
 * company is owed an invoice. A row opens the line to correct or delete it.
 */
const props = defineProps<{
  entries: MoneyEntry[]
  accounts: MoneyAccount[]
  categories: MoneyCategory[]
  loading?: boolean
  /** Shown in the header: "12 of 40" when filtered */
  total: number
  empty: string
  /** Entry id → the number of the Fakturify invoice linked to it */
  invoiceLinks?: Record<string, string>
}>()

const emit = defineEmits<{ open: [MoneyEntry] }>()

const { can } = useAuth()

// Date · kind · who/what · category · account · amount · invoice. On a
// phone: date · kind icon · who/what (category and account under it) · amount.
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[2.25rem_1.75rem_minmax(0,1fr)_6.5rem] '
  + 'sm:grid-cols-[2.75rem_4.5rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem_1.25rem]'

const HEADERS = [
  { label: 'Day', align: 'center' as const },
  { label: 'Kind', align: 'center' as const },
  { label: 'Who · note' },
  { label: 'Category' },
  { label: 'Account' },
  { label: 'Amount', align: 'right' as const },
  { label: '' }
]

const accountName = (id: string | null) => props.accounts.find(a => a.id === id)?.name ?? '—'
const categoryOf = (id: string | null) => props.categories.find(c => c.id === id) ?? null

function where(entry: MoneyEntry) {
  return entry.kind === 'transfer'
    ? `${accountName(entry.account_id)} → ${accountName(entry.to_account_id)}`
    : accountName(entry.account_id)
}

function amountText(entry: MoneyEntry) {
  return `${ENTRY_KINDS[entry.kind].sign}${formatMoney(entry.amount, entry.currency)}`
}

/** The invoice column: linked (emerald), still owed (amber), or nothing */
function invoiceMark(entry: MoneyEntry) {
  const number = props.invoiceLinks?.[entry.id]
  if (number) {
    return { icon: 'i-lucide-receipt-text', class: 'text-emerald-500', title: `Invoice ${number} (Fakturify)` }
  }
  if (entry.needs_invoice) {
    return { icon: 'i-lucide-receipt-text', class: 'text-warning', title: 'Needs an invoice (company customer)' }
  }
  return null
}

const hint = computed(() =>
  props.entries.length === props.total ? undefined : `of ${props.total}`
)
</script>

<template>
  <SheetCard
    title="Entries"
    icon="i-lucide-notebook-pen"
    :count="entries.length"
    :hint="hint"
    :columns="COLUMNS"
    :headers="HEADERS"
    :loading="loading"
    :is-empty="!entries.length"
    :empty="empty"
  >
    <template #actions>
      <slot name="actions" />
    </template>

    <div
      v-for="entry in entries"
      :key="entry.id"
      class="px-4 py-2 sm:px-5"
      :class="[COLUMNS, can('member') ? 'cursor-pointer hover:bg-elevated/60' : '']"
      :role="can('member') ? 'button' : undefined"
      :tabindex="can('member') ? 0 : undefined"
      @click="can('member') && emit('open', entry)"
      @keydown.enter="can('member') && emit('open', entry)"
    >
      <span
        class="rounded-md bg-elevated px-1 py-1 text-center text-xs font-semibold tabular-nums text-highlighted"
        :title="longDate(entry.date) ?? undefined"
      >{{ dayOf(entry.date) }}<span class="hidden text-[10px] font-normal text-muted sm:inline"> {{ weekdayOf(entry.date) }}</span></span>

      <StatePill
        :icon="ENTRY_KINDS[entry.kind].icon"
        :label="ENTRY_KINDS[entry.kind].short"
        :color="ENTRY_KINDS[entry.kind].pill"
        :title="ENTRY_KINDS[entry.kind].label"
        compact
      />

      <span class="min-w-0">
        <span
          class="block truncate text-sm"
          :class="entry.counterparty ? 'text-highlighted' : 'text-muted'"
        >{{ entry.counterparty ?? entry.note ?? (entry.kind === 'transfer' ? 'Transfer' : categoryOf(entry.category_id)?.name ?? '—') }}</span>
        <span
          v-if="entry.counterparty && entry.note"
          class="block truncate text-xs text-muted"
        >{{ entry.note }}</span>
        <!-- Phone: category and account fold under the name -->
        <span class="flex min-w-0 items-center gap-1 truncate text-xs text-dimmed sm:hidden">
          <UIcon
            v-if="invoiceMark(entry)"
            :name="invoiceMark(entry)!.icon"
            class="size-3 shrink-0"
            :class="invoiceMark(entry)!.class"
          />
          <span class="truncate">{{ [entry.kind === 'transfer' ? null : categoryOf(entry.category_id)?.name, where(entry)].filter(Boolean).join(' · ') }}</span>
        </span>
      </span>

      <span class="hidden min-w-0 items-center gap-1.5 sm:flex">
        <template v-if="entry.kind !== 'transfer'">
          <UIcon
            :name="categoryOf(entry.category_id)?.icon ?? 'i-lucide-tag'"
            class="size-3.5 shrink-0 text-muted"
          />
          <span class="truncate text-xs text-default">{{ categoryOf(entry.category_id)?.name ?? '—' }}</span>
        </template>
        <span
          v-else
          class="text-xs text-dimmed"
        >—</span>
      </span>

      <span
        class="hidden truncate text-xs text-muted sm:block"
        :title="where(entry)"
      >{{ where(entry) }}</span>

      <span
        class="truncate text-right text-sm font-medium tabular-nums"
        :class="ENTRY_KINDS[entry.kind].amount"
      >{{ amountText(entry) }}</span>

      <span class="hidden justify-center sm:flex">
        <UIcon
          v-if="invoiceMark(entry)"
          :name="invoiceMark(entry)!.icon"
          class="size-4"
          :class="invoiceMark(entry)!.class"
          :title="invoiceMark(entry)!.title"
        />
      </span>
    </div>
  </SheetCard>
</template>
