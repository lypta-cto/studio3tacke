<script setup lang="ts">
import type { CategoryMonth, Direction, MonthSummary } from '~/composables/useMoney'

/**
 * Where the month's money came from and went: every category with its
 * amount and its share of the month's income (or expenses) in that
 * currency, biggest first. A row filters the ledger to that category.
 */
const props = defineProps<{
  summary: MonthSummary | null
  loading?: boolean
  /** The category the ledger is filtered to, highlighted */
  active?: string | null
}>()

const emit = defineEmits<{ category: [string] }>()

// Category · bar · amount · share. On a phone the bar sits under the name.
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[minmax(0,1fr)_6.5rem_2.5rem] '
  + 'sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7.5rem_3rem]'

const HEADERS = [
  { label: 'Category' },
  { label: '' },
  { label: 'Amount', align: 'right' as const },
  { label: 'Share', align: 'right' as const }
]

const GROUPS: { direction: Direction, title: string, icon: string, bar: string }[] = [
  { direction: 'income', title: 'Income by category', icon: 'i-lucide-arrow-down-left', bar: 'bg-emerald-500/70' },
  { direction: 'expense', title: 'Expenses by category', icon: 'i-lucide-arrow-up-right', bar: 'bg-red-400/70' }
]

function rowsOf(direction: Direction): CategoryMonth[] {
  return props.summary?.categories.filter(c => c.direction === direction) ?? []
}

function hintOf(direction: Direction) {
  const totals = props.summary?.totals ?? []
  const amountOf = (t: { income: number, expense: number }) => direction === 'income' ? t.income : t.expense
  return totals
    .filter(t => amountOf(t))
    .map(t => formatMoney(amountOf(t), t.currency))
    .join(' · ') || undefined
}
</script>

<template>
  <div class="grid gap-4 xl:grid-cols-2">
    <SheetCard
      v-for="group in GROUPS"
      :key="group.direction"
      :title="group.title"
      :icon="group.icon"
      :hint="hintOf(group.direction)"
      :columns="COLUMNS"
      :headers="HEADERS"
      :loading="loading"
      :is-empty="!rowsOf(group.direction).length"
      :empty="group.direction === 'income' ? 'No income this month.' : 'No expenses this month.'"
    >
      <button
        v-for="row in rowsOf(group.direction)"
        :key="`${row.category_id}-${row.currency}`"
        type="button"
        class="w-full px-4 py-2 text-left hover:bg-elevated/60 sm:px-5"
        :class="[COLUMNS, active === row.category_id ? 'bg-elevated/60' : '']"
        :title="`${row.count} ${row.count === 1 ? 'line' : 'lines'} — show only these`"
        @click="emit('category', row.category_id)"
      >
        <span class="min-w-0">
          <span class="flex min-w-0 items-center gap-2">
            <UIcon
              :name="row.icon ?? 'i-lucide-tag'"
              class="size-4 shrink-0 text-muted"
            />
            <span class="truncate text-sm text-highlighted">{{ row.name }}</span>
            <span class="shrink-0 text-[11px] tabular-nums text-dimmed">{{ row.count }}</span>
          </span>
          <!-- Phone: the bar under the name -->
          <span class="mt-1 block h-1.5 overflow-hidden rounded-full bg-elevated sm:hidden">
            <span
              class="block h-full rounded-full"
              :class="group.bar"
              :style="{ width: `${Math.max(2, row.share * 100)}%` }"
            />
          </span>
        </span>
        <span class="hidden h-2 overflow-hidden rounded-full bg-elevated sm:block">
          <span
            class="block h-full rounded-full"
            :class="group.bar"
            :style="{ width: `${Math.max(2, row.share * 100)}%` }"
          />
        </span>
        <span class="truncate text-right text-sm tabular-nums text-default">{{ formatMoney(row.amount, row.currency) }}</span>
        <span class="text-right text-xs tabular-nums text-muted">{{ formatShare(row.share) }}</span>
      </button>
    </SheetCard>
  </div>
</template>
