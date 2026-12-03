<script setup lang="ts">
import type { MoneyAccount, MoneyCategory, MoneyEntry } from '~/composables/useMoney'

/**
 * The month's lines. On a phone, as iOS Wallet lists them: a section per
 * day, a row per line (kind tile, who / what, category · account, the amount
 * green in, red out, plain for money that only moved, an invoice glyph).
 * From `sm` up, a table in the Apple manner (SheetCard): day, kind, who ·
 * note, category, account, amount, invoice. A row opens the line to correct
 * or delete it.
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

// Date · kind · who/what · category · account · amount · invoice (sm and up)
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[2.75rem_4.5rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_7.5rem_1.25rem]'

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

/** The invoice glyph: linked (green), still owed (orange), or nothing */
function invoiceMark(entry: MoneyEntry) {
  const number = props.invoiceLinks?.[entry.id]
  if (number) {
    return { icon: 'i-lucide-receipt-text', class: 'text-money-in', title: `Invoice ${number} (Fakturify)` }
  }
  if (entry.needs_invoice) {
    return { icon: 'i-lucide-receipt-text', class: 'text-warning', title: 'Needs an invoice (company customer)' }
  }
  return null
}

const KIND_TILE = { income: 'green', expense: 'red', transfer: 'gray' } as const

function title(entry: MoneyEntry) {
  return entry.counterparty ?? entry.note ?? (entry.kind === 'transfer' ? 'Transfer' : categoryOf(entry.category_id)?.name ?? '—')
}

function subtitle(entry: MoneyEntry) {
  return [
    entry.counterparty && entry.note ? entry.note : null,
    entry.kind === 'transfer' ? null : categoryOf(entry.category_id)?.name,
    where(entry)
  ].filter(Boolean).join(' · ')
}

/** The phone's list: one section per day, newest first (the page keeps them sorted) */
const days = computed(() => {
  const groups: { date: string, entries: MoneyEntry[] }[] = []
  for (const entry of props.entries) {
    const last = groups.at(-1)
    if (last?.date === entry.date) {
      last.entries.push(entry)
    } else {
      groups.push({ date: entry.date, entries: [entry] })
    }
  }
  return groups
})

function dayLabel(date: string) {
  return relativeDay(date) ?? `${weekdayOf(date)} ${shortDate(date)}`
}

/** A row opens its line only for someone who may change it */
const onTap = (entry: MoneyEntry) => (can('member') ? { click: () => emit('open', entry) } : {})

const hint = computed(() =>
  props.entries.length === props.total ? undefined : `of ${props.total}`
)
</script>

<template>
  <!-- Phone: a section per day -->
  <div class="flex flex-col gap-5 sm:hidden">
    <p class="-mb-3 flex items-center gap-1.5 px-4 text-footnote text-muted uppercase">
      Entries
      <span class="tabular-nums normal-case">{{ entries.length }}<template v-if="hint"> {{ hint }}</template></span>
      <span class="ml-auto normal-case"><slot name="actions" /></span>
    </p>

    <ListSection v-if="loading && !entries.length">
      <div class="p-4">
        <USkeleton class="h-4 w-2/3" />
      </div>
    </ListSection>
    <ListSection v-else-if="!entries.length">
      <p class="px-4 py-3 text-subhead text-muted">
        {{ empty }}
      </p>
    </ListSection>

    <ListSection
      v-for="day in days"
      :key="day.date"
      :header="dayLabel(day.date)"
    >
      <ListRow
        v-for="entry in day.entries"
        :key="entry.id"
        :title="title(entry)"
        :subtitle="subtitle(entry)"
        :icon="ENTRY_KINDS[entry.kind].icon"
        :icon-color="KIND_TILE[entry.kind]"
        :chevron="false"
        numeric
        v-on="onTap(entry)"
      >
        <template #value>
          <span
            class="font-medium"
            :class="ENTRY_KINDS[entry.kind].amount"
          >{{ amountText(entry) }}</span>
        </template>
        <template
          v-if="invoiceMark(entry)"
          #trailing
        >
          <UIcon
            :name="invoiceMark(entry)!.icon"
            class="size-4 shrink-0"
            :class="invoiceMark(entry)!.class"
            :aria-label="invoiceMark(entry)!.title"
          />
        </template>
      </ListRow>
    </ListSection>
  </div>

  <!-- sm and up: the table -->
  <div class="hidden sm:block">
    <SheetCard
      title="Entries"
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
        class="px-4 py-2"
        :class="[COLUMNS, can('member') ? 's3t-pressable cursor-pointer' : '']"
        :role="can('member') ? 'button' : undefined"
        :tabindex="can('member') ? 0 : undefined"
        @click="can('member') && emit('open', entry)"
        @keydown.enter="can('member') && emit('open', entry)"
      >
        <span
          class="text-center text-subhead font-medium tabular-nums text-highlighted"
          :title="longDate(entry.date) ?? undefined"
        >{{ dayOf(entry.date) }} <span class="text-caption-1 font-normal text-muted">{{ weekdayOf(entry.date) }}</span></span>

        <StatePill
          :icon="ENTRY_KINDS[entry.kind].icon"
          :label="ENTRY_KINDS[entry.kind].short"
          :color="ENTRY_KINDS[entry.kind].pill"
          :title="ENTRY_KINDS[entry.kind].label"
        />

        <span class="min-w-0">
          <span
            class="block truncate text-body"
            :class="entry.counterparty ? 'text-highlighted' : 'text-muted'"
          >{{ title(entry) }}</span>
          <span
            v-if="entry.counterparty && entry.note"
            class="block truncate text-footnote text-muted"
          >{{ entry.note }}</span>
        </span>

        <span class="flex min-w-0 items-center gap-1.5">
          <template v-if="entry.kind !== 'transfer'">
            <UIcon
              :name="categoryOf(entry.category_id)?.icon ?? 'i-lucide-tag'"
              class="size-4 shrink-0 text-muted"
            />
            <span class="truncate text-subhead text-highlighted">{{ categoryOf(entry.category_id)?.name ?? '—' }}</span>
          </template>
          <span
            v-else
            class="text-subhead text-dimmed"
          >—</span>
        </span>

        <span
          class="truncate text-subhead text-muted"
          :title="where(entry)"
        >{{ where(entry) }}</span>

        <span
          class="truncate text-right text-body font-medium tabular-nums"
          :class="ENTRY_KINDS[entry.kind].amount"
        >{{ amountText(entry) }}</span>

        <span class="flex justify-center">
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
  </div>
</template>
