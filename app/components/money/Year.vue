<script setup lang="ts">
import type { FlowTotals, YearSummary } from '~/composables/useMoney'

/**
 * The year, a month a row: income, expenses and net, per currency (a sheet
 * for dinars, another for euros once there are any). The two thin bars are
 * the month's in and out against the year's biggest month. A row opens
 * that month.
 */
const props = defineProps<{
  year: YearSummary | null
  loading?: boolean
}>()

const emit = defineEmits<{ month: [string] }>()

const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[3rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] '
  + 'sm:grid-cols-[4rem_minmax(0,1fr)_8rem_8rem_8rem]'

const HEADERS = [
  { label: 'Month' },
  { label: '' },
  { label: 'In', align: 'right' as const },
  { label: 'Out', align: 'right' as const },
  { label: 'Net', align: 'right' as const }
]

const currencies = computed(() => {
  const found = props.year?.totals.map(t => t.currency) ?? []
  return found.length ? found : ['RSD']
})

function flowOf(totals: FlowTotals[], currency: string): FlowTotals | null {
  return totals.find(t => t.currency === currency) ?? null
}

function maxOf(currency: string) {
  return Math.max(1, ...(props.year?.months ?? []).map((m) => {
    const flow = flowOf(m.totals, currency)
    return flow ? Math.max(flow.income, flow.expense) : 0
  }))
}

const current = thisMonth()
</script>

<template>
  <div class="grid gap-4">
    <SheetCard
      v-for="currency in currencies"
      :key="currency"
      :title="`${year?.year ?? ''} in ${currency}`"
      icon="i-lucide-calendar-range"
      :columns="COLUMNS"
      :headers="HEADERS"
      :loading="loading"
      :is-empty="!year"
    >
      <button
        v-for="month in year?.months ?? []"
        :key="month.month"
        type="button"
        class="w-full px-4 py-1.5 text-left hover:bg-elevated/60 sm:px-5"
        :class="COLUMNS"
        :title="`Open ${monthLabel(month.month)}`"
        @click="emit('month', month.month)"
      >
        <span
          class="rounded-md px-1 py-0.5 text-center text-xs font-semibold"
          :class="month.month === current ? 'bg-primary/15 text-primary' : 'bg-elevated text-highlighted'"
        >{{ monthLabel(month.month, 'short') }}</span>

        <span class="hidden flex-col gap-0.5 sm:flex">
          <template v-if="flowOf(month.totals, currency)">
            <span
              class="block h-1.5 rounded-full bg-emerald-500/70"
              :style="{ width: `${(flowOf(month.totals, currency)!.income / maxOf(currency)) * 100}%` }"
            />
            <span
              class="block h-1.5 rounded-full bg-red-400/70"
              :style="{ width: `${(flowOf(month.totals, currency)!.expense / maxOf(currency)) * 100}%` }"
            />
          </template>
        </span>
        <template v-if="flowOf(month.totals, currency)">
          <span class="truncate text-right text-xs tabular-nums text-emerald-600 sm:text-sm dark:text-emerald-400">{{ formatNumber(flowOf(month.totals, currency)!.income) }}</span>
          <span class="truncate text-right text-xs tabular-nums text-red-500 sm:text-sm dark:text-red-400">{{ formatNumber(flowOf(month.totals, currency)!.expense) }}</span>
          <span
            class="truncate text-right text-xs font-medium tabular-nums sm:text-sm"
            :class="flowOf(month.totals, currency)!.net < 0 ? 'text-red-500 dark:text-red-400' : 'text-highlighted'"
          >{{ formatSigned(flowOf(month.totals, currency)!.net) }}</span>
        </template>
        <template v-else>
          <span class="text-right text-xs text-dimmed">—</span>
          <span class="text-right text-xs text-dimmed">—</span>
          <span class="text-right text-xs text-dimmed">—</span>
        </template>
      </button>

      <div
        v-if="year && flowOf(year.totals, currency)"
        class="bg-elevated/40 px-4 py-2 sm:px-5"
        :class="COLUMNS"
      >
        <span class="text-xs font-semibold uppercase tracking-wide text-dimmed">Year</span>
        <span class="hidden sm:block" />
        <span class="truncate text-right text-xs font-semibold tabular-nums text-emerald-600 sm:text-sm dark:text-emerald-400">{{ formatNumber(flowOf(year.totals, currency)!.income) }}</span>
        <span class="truncate text-right text-xs font-semibold tabular-nums text-red-500 sm:text-sm dark:text-red-400">{{ formatNumber(flowOf(year.totals, currency)!.expense) }}</span>
        <span class="truncate text-right text-xs font-semibold tabular-nums text-highlighted sm:text-sm">{{ formatSigned(flowOf(year.totals, currency)!.net) }}</span>
      </div>
    </SheetCard>
  </div>
</template>
