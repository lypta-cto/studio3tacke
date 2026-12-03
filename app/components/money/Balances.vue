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
  + 'grid-cols-[minmax(7rem,1.3fr)_repeat(5,minmax(0,1fr))]'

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
    <div
      v-if="loading && !summary"
      class="p-4"
    >
      <USkeleton class="h-4 w-2/3" />
    </div>
    <p
      v-else-if="!summary?.accounts.length"
      class="px-4 py-3 text-subhead text-muted"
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
          class="font-medium"
          :class="row.closing < 0 ? 'text-money-out' : 'text-highlighted'"
        >{{ formatMoney(row.closing, row.currency) }}</span>
      </template>
    </ListRow>
    <div
      v-for="total in totals"
      :key="total.currency"
      class="flex items-center justify-between gap-3 px-4 py-3 shadow-[inset_0_0.5px_0_var(--ui-border)]"
    >
      <span class="text-headline text-highlighted">Total<span
        v-if="totals.length > 1"
        class="font-normal text-muted"
      > · {{ total.currency }}</span></span>
      <span class="text-headline tabular-nums text-highlighted">{{ formatMoney(total.closing, total.currency) }}</span>
    </div>
  </ListSection>

  <!-- sm and up: the table -->
  <div class="hidden sm:block">
    <SheetCard
      title="Balances"
      :hint="summary ? `${longDate(summary.start)} – ${longDate(summary.end)}` : undefined"
      :columns="COLUMNS"
      :headers="HEADERS"
      :loading="loading"
      :is-empty="!summary?.accounts.length"
      empty="No accounts yet — add one in Money settings."
    >
      <button
        v-for="row in summary?.accounts ?? []"
        :key="`${row.account_id}-${row.currency}`"
        type="button"
        class="s3t-pressable w-full px-4 py-2 text-left"
        :class="COLUMNS"
        :title="`Show only ${row.name}`"
        @click="emit('account', row.account_id)"
      >
        <span class="flex min-w-0 items-center gap-2.5">
          <IconTile
            :icon="accountIcon(row.kind)"
            :color="row.archived ? 'gray' : ACCOUNT_TILE[row.kind]"
          />
          <span
            class="truncate text-body"
            :class="row.archived ? 'text-muted' : 'text-highlighted'"
          >{{ row.name }}</span>
        </span>
        <span class="truncate text-right text-subhead tabular-nums text-muted">{{ formatMoney(row.opening, row.currency) }}</span>
        <span
          class="truncate text-right text-subhead tabular-nums"
          :class="row.income ? 'text-money-in' : 'text-dimmed'"
        >{{ row.income ? `+${formatMoney(row.income, row.currency)}` : '—' }}</span>
        <span
          class="truncate text-right text-subhead tabular-nums"
          :class="row.expense ? 'text-money-out' : 'text-dimmed'"
        >{{ row.expense ? `−${formatMoney(row.expense, row.currency)}` : '—' }}</span>
        <span
          class="truncate text-right text-subhead tabular-nums"
          :class="movedAll(row) ? 'text-highlighted' : 'text-dimmed'"
          :title="movedAll(row) ? `${formatMoney(row.transfers_in, row.currency)} in, ${formatMoney(row.transfers_out, row.currency)} out${row.adjustments ? `, counted ${formatSigned(row.adjustments, row.currency)}` : ''}` : undefined"
        >{{ movedAll(row) ? formatSigned(movedAll(row), row.currency) : '—' }}</span>
        <span
          class="truncate text-right text-body font-semibold tabular-nums"
          :class="row.closing < 0 ? 'text-money-out' : 'text-highlighted'"
        >{{ formatMoney(row.closing, row.currency) }}</span>
      </button>

      <!-- All accounts, per currency -->
      <div
        v-for="total in totals"
        :key="total.currency"
        class="px-4 py-2.5"
        :class="COLUMNS"
      >
        <span class="text-headline text-highlighted">Total<span
          v-if="totals.length > 1"
          class="font-normal text-muted"
        > · {{ total.currency }}</span></span>
        <span class="text-right text-subhead tabular-nums text-muted">{{ formatMoney(total.opening, total.currency) }}</span>
        <span class="text-right text-subhead tabular-nums text-money-in">{{ total.income ? `+${formatMoney(total.income, total.currency)}` : '—' }}</span>
        <span class="text-right text-subhead tabular-nums text-money-out">{{ total.expense ? `−${formatMoney(total.expense, total.currency)}` : '—' }}</span>
        <span class="text-right text-subhead tabular-nums text-dimmed">—</span>
        <span class="text-right text-headline tabular-nums text-highlighted">{{ formatMoney(total.closing, total.currency) }}</span>
      </div>
    </SheetCard>
  </div>
</template>
