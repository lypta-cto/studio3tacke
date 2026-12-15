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

const GROUPS: { direction: Direction, title: string, bar: string, tile: 'green' | 'red', empty: string }[] = [
  { direction: 'income', title: 'Income by Category', bar: 'bg-money-in', tile: 'green', empty: 'No income this month.' },
  { direction: 'expense', title: 'Expenses by Category', bar: 'bg-money-out', tile: 'red', empty: 'No expenses this month.' }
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
  <div class="grid gap-7 xl:grid-cols-2 xl:gap-6">
    <ListSection
      v-for="group in GROUPS"
      :key="group.direction"
      :header="group.title"
      footer="Tap a category to see only its lines."
    >
      <template
        v-if="hintOf(group.direction)"
        #actions
      >
        <span class="text-footnote tabular-nums text-ink-2">{{ hintOf(group.direction) }}</span>
      </template>

      <div
        v-if="loading && !rowsOf(group.direction).length"
        class="p-4"
      >
        <USkeleton class="h-4 w-1/2" />
      </div>
      <p
        v-else-if="!rowsOf(group.direction).length"
        class="px-4 py-3 text-subhead text-ink-2"
      >
        {{ group.empty }}
      </p>

      <ListRow
        v-for="row in rowsOf(group.direction)"
        :key="`${row.category_id}-${row.currency}`"
        :icon="row.icon ?? 'i-lucide-tag'"
        :icon-color="row.color ? tileColorOf(row.color) : group.tile"
        :selected="active === row.category_id"
        numeric
        @click="emit('category', row.category_id)"
      >
        <span class="flex min-w-0 items-baseline gap-2">
          <span class="truncate text-body text-ink">{{ row.name }}</span>
          <span class="shrink-0 text-footnote tabular-nums text-ink-2">{{ row.count }}</span>
        </span>
        <!-- The share as a thin capsule -->
        <span class="mt-1.5 block h-1 overflow-hidden rounded-full bg-line">
          <span
            class="block h-full rounded-full"
            :class="group.bar"
            :style="{ width: `${Math.max(2, row.share * 100)}%` }"
          />
        </span>

        <template #value>
          <span class="text-ink">{{ formatMoney(row.amount, row.currency) }}</span>
          <span class="block text-footnote text-ink-2">{{ formatShare(row.share) }}</span>
        </template>
      </ListRow>
    </ListSection>
  </div>
</template>
