<script setup lang="ts">
import type { MonthSummary } from '~/composables/useMoney'

/**
 * The month's expenses by group — fixed, variable, materials, marketing,
 * payouts, other — so marketing has a line of its own; then who was paid
 * out. A group row filters the ledger to it.
 */
const props = defineProps<{
  summary: MonthSummary | null
  loading?: boolean
  active?: string | null
  /** One column at every width (it sits in a column of its own) */
  stack?: boolean
}>()

const emit = defineEmits<{ group: [string] }>()

const rows = computed(() => {
  const groups = props.summary?.groups ?? []
  // Marketing always shows, even at zero: she watches it
  const currencies = [...new Set([...(props.summary?.totals ?? []).filter(t => t.expense || t.income).map(t => t.currency), ...groups.map(g => g.currency)])]
  const withMarketing = [...groups]
  for (const currency of currencies.length ? currencies : ['RSD']) {
    if (!withMarketing.some(g => g.group === 'marketing' && g.currency === currency)) {
      withMarketing.push({ group: 'marketing', currency, amount: 0, count: 0, share: 0 })
    }
  }
  return withMarketing.sort((a, b) => b.amount - a.amount)
})

const payouts = computed(() => props.summary?.payouts ?? [])
</script>

<template>
  <div
    class="grid gap-7"
    :class="stack ? '' : 'xl:grid-cols-2 xl:gap-6'"
  >
    <ListSection
      header="Expenses by Group"
      footer="Tap a group to see only its lines."
    >
      <div
        v-if="loading && !summary"
        class="p-4"
      >
        <USkeleton class="h-4 w-1/2" />
      </div>
      <ListRow
        v-for="row in rows"
        :key="`${row.group}-${row.currency}`"
        :icon="groupMeta(row.group).icon"
        :icon-color="groupMeta(row.group).color"
        :selected="active === row.group"
        numeric
        @click="emit('group', row.group)"
      >
        <span class="flex min-w-0 items-baseline gap-2">
          <span class="truncate text-body text-highlighted">{{ groupMeta(row.group).label }}</span>
          <span
            v-if="row.count"
            class="shrink-0 text-footnote tabular-nums text-muted"
          >{{ row.count }}</span>
        </span>
        <span class="mt-1.5 block h-1 overflow-hidden rounded-full bg-elevated">
          <span
            class="block h-full rounded-full bg-sys-red"
            :style="{ width: `${row.amount ? Math.max(2, row.share * 100) : 0}%` }"
          />
        </span>
        <template #value>
          <span :class="row.amount ? 'text-highlighted' : 'text-muted'">{{ formatMoney(row.amount, row.currency) }}</span>
          <span class="block text-footnote text-muted">{{ formatShare(row.share) }}</span>
        </template>
      </ListRow>
    </ListSection>

    <ListSection
      v-if="payouts.length"
      header="Paid Out"
      footer="Payouts to the team this month."
    >
      <ListRow
        v-for="p in payouts"
        :key="`${p.team_member_id}-${p.currency}`"
        :title="p.name"
        :subtitle="`${p.count} ${p.count === 1 ? 'payout' : 'payouts'}`"
        icon="i-lucide-hand-coins"
        icon-color="teal"
        :value="formatMoney(p.amount, p.currency)"
        numeric
      />
    </ListSection>
  </div>
</template>
