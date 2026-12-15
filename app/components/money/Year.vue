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

// Month · bars · in · out · net; the bars drop out on a phone
const COLUMNS = 'grid items-center gap-x-3 '
  + 'grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] '
  + 'sm:grid-cols-[3.5rem_minmax(0,1fr)_8rem_8rem_8rem]'

const HEADERS = [
  { label: 'Month' },
  { label: '' },
  { label: 'In', align: 'right' as const },
  { label: 'Out', align: 'right' as const },
  { label: 'Net', align: 'right' as const }
]

// A currency that only sat in an account all year (euros in the jar) has no sheet of its own
const currencies = computed(() => {
  const all = props.year?.totals ?? []
  const moved = all.filter(t => t.income || t.expense).map(t => t.currency)
  const found = moved.length ? moved : all.slice(0, 1).map(t => t.currency)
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
  <div
    class="grid gap-4 lg:gap-5"
    :class="currencies.length > 1 ? '2xl:grid-cols-2 2xl:items-start 2xl:gap-6' : ''"
  >
    <ListSection
      v-for="currency in currencies"
      :key="currency"
      :header="`${year?.year ?? ''} in ${currency}`"
      footer="A row opens that month."
    >
      <div
        class="border-b border-line bg-subtle px-4 py-1.5 text-[12px] font-medium text-ink-3"
        :class="COLUMNS"
      >
        <span
          v-for="(h, i) in HEADERS"
          :key="i"
          :class="[h.align === 'right' && 'text-right', i === 1 && 'hidden sm:block']"
        >{{ h.label }}</span>
      </div>
      <SkeletonRows
        v-if="loading && !year"
        :rows="6"
      />
      <button
        v-for="month in year?.months ?? []"
        :key="month.month"
        type="button"
        class="w-full border-b border-line px-4 py-2.5 text-left transition-colors duration-150 ease-clean hover:bg-subtle lg:py-2"
        :class="COLUMNS"
        :title="`Open ${monthLabel(month.month)}`"
        @click="emit('month', month.month)"
      >
        <span
          class="text-body"
          :class="month.month === current ? 'font-semibold text-data' : 'text-ink'"
        >{{ monthLabel(month.month, 'short') }}</span>

        <span class="hidden flex-col gap-1 sm:flex">
          <template v-if="flowOf(month.totals, currency)">
            <span class="block h-1 overflow-hidden rounded-full bg-line">
              <span
                class="block h-full rounded-full bg-money-in"
                :style="{ width: `${(flowOf(month.totals, currency)!.income / maxOf(currency)) * 100}%` }"
              />
            </span>
            <span class="block h-1 overflow-hidden rounded-full bg-line">
              <span
                class="block h-full rounded-full bg-money-out"
                :style="{ width: `${(flowOf(month.totals, currency)!.expense / maxOf(currency)) * 100}%` }"
              />
            </span>
          </template>
        </span>
        <template v-if="flowOf(month.totals, currency)">
          <span class="truncate text-right font-mono text-[12.5px] text-money-in">{{ formatNumber(flowOf(month.totals, currency)!.income) }}</span>
          <span class="truncate text-right font-mono text-[12.5px] text-money-out">{{ formatNumber(flowOf(month.totals, currency)!.expense) }}</span>
          <span
            class="truncate text-right font-mono text-[12.5px] font-medium"
            :class="flowOf(month.totals, currency)!.net < 0 ? 'text-money-out' : 'text-ink'"
          >{{ formatSigned(flowOf(month.totals, currency)!.net) }}</span>
        </template>
        <template v-else>
          <span class="text-right text-subhead text-ink-3">—</span>
          <span class="text-right text-subhead text-ink-3">—</span>
          <span class="text-right text-subhead text-ink-3">—</span>
        </template>
      </button>

      <div
        v-if="year && flowOf(year.totals, currency)"
        class="px-4 py-3"
        :class="COLUMNS"
      >
        <span class="text-[13px] font-semibold text-ink">Year</span>
        <span class="hidden sm:block" />
        <span class="truncate text-right font-mono text-[13px] font-semibold text-money-in">{{ formatNumber(flowOf(year.totals, currency)!.income) }}</span>
        <span class="truncate text-right font-mono text-[13px] font-semibold text-money-out">{{ formatNumber(flowOf(year.totals, currency)!.expense) }}</span>
        <span class="truncate text-right font-mono text-[13px] font-semibold text-ink">{{ formatSigned(flowOf(year.totals, currency)!.net) }}</span>
      </div>
    </ListSection>
  </div>
</template>
