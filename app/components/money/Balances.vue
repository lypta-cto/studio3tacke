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

// Account · opening · in · out · moved · closing. On a phone: account
// (opening and the month's movement under it) · closing.
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[minmax(0,1fr)_7rem] '
  + 'sm:grid-cols-[minmax(7rem,1.3fr)_repeat(5,minmax(0,1fr))]'

const HEADERS = [
  { label: 'Account' },
  { label: 'Opening', align: 'right' as const },
  { label: 'In', align: 'right' as const },
  { label: 'Out', align: 'right' as const },
  { label: 'Moved', align: 'right' as const },
  { label: 'Closing', align: 'right' as const }
]

const moved = (row: AccountMonth) => row.transfers_in - row.transfers_out

const totals = computed(() => props.summary?.totals ?? [])
</script>

<template>
  <SheetCard
    title="Balances"
    icon="i-lucide-scale"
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
      class="w-full px-4 py-2 text-left hover:bg-elevated/60 sm:px-5"
      :class="COLUMNS"
      :title="`Show only ${row.name}`"
      @click="emit('account', row.account_id)"
    >
      <span class="flex min-w-0 items-center gap-2">
        <UIcon
          :name="accountIcon(row.kind)"
          class="size-4 shrink-0 text-muted"
        />
        <span class="min-w-0">
          <span
            class="block truncate text-sm"
            :class="row.archived ? 'text-muted' : 'text-highlighted'"
          >{{ row.name }}</span>
          <span class="block truncate text-xs tabular-nums text-dimmed sm:hidden">
            {{ formatMoney(row.opening, row.currency) }}
            <template v-if="row.closing !== row.opening"> · {{ formatSigned(row.closing - row.opening, row.currency) }}</template>
          </span>
        </span>
      </span>
      <span class="hidden truncate text-right text-sm tabular-nums text-muted sm:block">{{ formatMoney(row.opening, row.currency) }}</span>
      <span
        class="hidden truncate text-right text-sm tabular-nums sm:block"
        :class="row.income ? 'text-emerald-600 dark:text-emerald-400' : 'text-dimmed'"
      >{{ row.income ? `+${formatMoney(row.income, row.currency)}` : '—' }}</span>
      <span
        class="hidden truncate text-right text-sm tabular-nums sm:block"
        :class="row.expense ? 'text-red-500 dark:text-red-400' : 'text-dimmed'"
      >{{ row.expense ? `−${formatMoney(row.expense, row.currency)}` : '—' }}</span>
      <span
        class="hidden truncate text-right text-sm tabular-nums sm:block"
        :class="moved(row) ? 'text-default' : 'text-dimmed'"
        :title="moved(row) ? `${formatMoney(row.transfers_in, row.currency)} in, ${formatMoney(row.transfers_out, row.currency)} out` : undefined"
      >{{ moved(row) ? formatSigned(moved(row), row.currency) : '—' }}</span>
      <span
        class="truncate text-right text-sm font-semibold tabular-nums"
        :class="row.closing < 0 ? 'text-red-500 dark:text-red-400' : 'text-highlighted'"
      >{{ formatMoney(row.closing, row.currency) }}</span>
    </button>

    <!-- All accounts, per currency -->
    <div
      v-for="total in totals"
      :key="total.currency"
      class="bg-elevated/40 px-4 py-2 sm:px-5"
      :class="COLUMNS"
    >
      <span class="text-xs font-semibold uppercase tracking-wide text-dimmed">
        Total<span class="sm:hidden"> · from {{ formatMoney(total.opening, total.currency) }}</span>
      </span>
      <span class="hidden text-right text-sm tabular-nums text-muted sm:block">{{ formatMoney(total.opening, total.currency) }}</span>
      <span class="hidden text-right text-sm tabular-nums text-emerald-600 sm:block dark:text-emerald-400">{{ total.income ? `+${formatMoney(total.income, total.currency)}` : '—' }}</span>
      <span class="hidden text-right text-sm tabular-nums text-red-500 sm:block dark:text-red-400">{{ total.expense ? `−${formatMoney(total.expense, total.currency)}` : '—' }}</span>
      <span class="hidden text-right text-sm tabular-nums text-dimmed sm:block">—</span>
      <span class="text-right text-sm font-semibold tabular-nums text-highlighted">{{ formatMoney(total.closing, total.currency) }}</span>
    </div>
  </SheetCard>
</template>
