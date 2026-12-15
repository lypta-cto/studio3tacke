<script setup lang="ts">
import type { AccountMonth, MonthSummary } from '~/composables/useMoney'

/**
 * Every account from where the month opened to where it closed: what came
 * in, went out and moved between accounts. Transfers cancel out in the
 * totals — they are not income. A row filters the ledger to that account.
 */
const props = defineProps<{
  summary: MonthSummary | null
  loading?: boolean
}>()

const emit = defineEmits<{ account: [string] }>()

// Account · opening · in · out · moved · closing (sm and up; a phone gets rows)
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[minmax(9rem,1.4fr)_repeat(5,minmax(0,1fr))]'

/** "+12,000 · −3,100 · ⇄ 5,000" — the month's movement, for the phone's subtitle */
function movement(row: AccountMonth) {
  return [
    row.income ? `+${formatNumber(row.income)}` : null,
    row.expense ? `−${formatNumber(row.expense)}` : null,
    moved(row) ? `moved ${formatSigned(moved(row))}` : null,
    row.adjustments ? `counted ${formatSigned(row.adjustments)}` : null
  ].filter(Boolean).join(' · ') || 'No movement'
}

const HEADERS = [
  { label: 'Account' },
  { label: 'Opening', align: 'right' as const },
  { label: 'In', align: 'right' as const },
  { label: 'Out', align: 'right' as const },
  { label: 'Moved', align: 'right' as const },
  { label: 'Closing', align: 'right' as const }
]

/** Transfers and other books; count differences are shown on their own on a phone and folded in here on the table */
const moved = (row: AccountMonth) => row.transfers_in - row.transfers_out + row.other_books
const movedAll = (row: AccountMonth) => moved(row) + (row.adjustments ?? 0)

const totals = computed(() => props.summary?.totals ?? [])
</script>

<template>
  <!-- Phone: a row per account, the month's movement under its name -->
  <ListSection
    class="sm:hidden"
    header="Balances"
    :footer="summary ? `${longDate(summary.start)} – ${longDate(summary.end)}` : undefined"
  >
    <SkeletonRows
      v-if="loading && !summary"
      :rows="3"
      avatar
      lined
    />
    <p
      v-else-if="!summary?.accounts.length"
      class="px-4 py-3 text-subhead text-ink-2"
    >
      No accounts yet — add one in Money settings.
    </p>
    <ListRow
      v-for="row in summary?.accounts ?? []"
      :key="`${row.account_id}-${row.currency}`"
      :title="row.name"
      :subtitle="`From ${formatMoney(row.opening, row.currency)} · ${movement(row)}`"
      :icon="accountIcon(row.kind)"
      :icon-color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
      numeric
      @click="emit('account', row.account_id)"
    >
      <template #value>
        <span
          class="font-mono font-medium"
          :class="row.closing < 0 ? 'text-money-out' : 'text-ink'"
        >{{ formatNumber(row.closing) }}</span>
        <span class="ms-1 text-[11px] text-ink-3">{{ row.currency }}</span>
      </template>
    </ListRow>
    <div
      v-for="total in totals"
      :key="total.currency"
      class="flex items-center justify-between gap-3 border-t border-line px-4 py-3"
    >
      <span class="text-[15px] font-semibold text-ink">Total<span
        v-if="totals.length > 1"
        class="font-normal text-ink-2"
      > · {{ total.currency }}</span></span>
      <span>
        <span class="font-mono text-[15px] font-semibold text-ink">{{ formatNumber(total.closing) }}</span>
        <span class="ms-1 text-[11px] text-ink-3">{{ total.currency }}</span>
      </span>
    </div>
  </ListSection>

  <!-- sm and up: the table, in one card -->
  <ListSection
    class="hidden sm:block"
    header="Balances"
    :count="summary?.accounts.length ?? null"
    :footer="summary ? `${longDate(summary.start)} – ${longDate(summary.end)} · a row shows only that account` : undefined"
  >
    <div
      class="border-b border-line bg-subtle px-4 py-1.5 text-[12px] font-medium text-ink-3"
      :class="COLUMNS"
    >
      <span
        v-for="h in HEADERS"
        :key="h.label"
        :class="h.align === 'right' && 'text-right'"
      >{{ h.label }}</span>
    </div>
    <SkeletonRows
      v-if="loading && !summary"
      :rows="3"
      avatar
    />
    <p
      v-else-if="!summary?.accounts.length"
      class="px-4 py-3 text-[13px] text-ink-2"
    >
      No accounts yet — add one in Money settings.
    </p>
    <button
      v-for="row in summary?.accounts ?? []"
      :key="`${row.account_id}-${row.currency}`"
      type="button"
      class="w-full border-b border-line px-4 py-2 text-left transition-colors duration-150 ease-clean hover:bg-subtle"
      :class="COLUMNS"
      :title="`Show only ${row.name}`"
      @click="emit('account', row.account_id)"
    >
      <span class="flex min-w-0 items-center gap-2.5">
        <IconTile
          :icon="accountIcon(row.kind)"
          :color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
          size="sm"
        />
        <span
          class="truncate text-[13px] font-medium"
          :class="row.archived ? 'text-ink-2' : 'text-ink'"
        >{{ row.name }}</span>
      </span>
      <span class="truncate text-right font-mono text-[12.5px] text-ink-2">{{ formatNumber(row.opening) }}</span>
      <span
        class="truncate text-right font-mono text-[12.5px]"
        :class="row.income ? 'text-money-in' : 'text-ink-3'"
      >{{ row.income ? `+${formatNumber(row.income)}` : '—' }}</span>
      <span
        class="truncate text-right font-mono text-[12.5px]"
        :class="row.expense ? 'text-money-out' : 'text-ink-3'"
      >{{ row.expense ? `−${formatNumber(row.expense)}` : '—' }}</span>
      <span
        class="truncate text-right font-mono text-[12.5px]"
        :class="movedAll(row) ? 'text-ink' : 'text-ink-3'"
        :title="movedAll(row) ? `${formatMoney(row.transfers_in, row.currency)} in, ${formatMoney(row.transfers_out, row.currency)} out${row.adjustments ? `, counted ${formatSigned(row.adjustments, row.currency)}` : ''}` : undefined"
      >{{ movedAll(row) ? formatSigned(movedAll(row)) : '—' }}</span>
      <span class="truncate text-right">
        <span
          class="font-mono text-[13px] font-semibold"
          :class="row.closing < 0 ? 'text-money-out' : 'text-ink'"
        >{{ formatNumber(row.closing) }}</span>
        <span class="ms-1 text-[11px] text-ink-3">{{ row.currency }}</span>
      </span>
    </button>

    <!-- All accounts, per currency -->
    <div
      v-for="total in totals"
      :key="total.currency"
      class="px-4 py-2.5"
      :class="COLUMNS"
    >
      <span class="text-[13px] font-semibold text-ink">Total<span
        v-if="totals.length > 1"
        class="font-normal text-ink-2"
      > · {{ total.currency }}</span></span>
      <span class="text-right font-mono text-[12.5px] text-ink-2">{{ formatNumber(total.opening) }}</span>
      <span class="text-right font-mono text-[12.5px] text-money-in">{{ total.income ? `+${formatNumber(total.income)}` : '—' }}</span>
      <span class="text-right font-mono text-[12.5px] text-money-out">{{ total.expense ? `−${formatNumber(total.expense)}` : '—' }}</span>
      <span class="text-right font-mono text-[12.5px] text-ink-3">—</span>
      <span class="text-right">
        <span class="font-mono text-[13px] font-semibold text-ink">{{ formatNumber(total.closing) }}</span>
        <span class="ms-1 text-[11px] text-ink-3">{{ total.currency }}</span>
      </span>
    </div>
  </ListSection>
</template>
