<script setup lang="ts">
import type { MonthSummary } from '~/composables/useMoney'

/**
 * The month at a glance, at the top of the page: what came in, went out and
 * what is left over, a row per currency; each account from where the month
 * opened to where it closes; and what is owed an invoice.
 */
const props = defineProps<{
  summary: MonthSummary | null
  loading?: boolean
}>()

const emit = defineEmits<{ account: [string] }>()

// A currency only carried over (euros sitting in the jar) has no row of its own
const totals = computed(() => {
  const all = props.summary?.totals ?? []
  const moved = all.filter(t => t.income || t.expense)
  return moved.length ? moved : all.slice(0, 1)
})
const toInvoice = computed(() => props.summary?.to_invoice ?? [])
</script>

<template>
  <!-- In / out / net, a row per currency -->
  <div class="app-card divide-y divide-default">
    <div
      v-if="!totals.length"
      class="grid grid-cols-3 px-4 py-3 sm:px-5"
    >
      <USkeleton
        v-if="loading"
        class="h-8 w-2/3"
      />
      <p
        v-else
        class="col-span-3 text-xs text-muted"
      >
        Nothing this month yet.
      </p>
    </div>
    <div
      v-for="total in totals"
      :key="total.currency"
      class="grid grid-cols-3 gap-3 px-4 py-3 sm:px-5"
    >
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
          In
        </p>
        <p class="truncate text-sm font-semibold tabular-nums text-emerald-600 sm:text-lg dark:text-emerald-400">
          {{ formatMoney(total.income, total.currency) }}
        </p>
      </div>
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
          Out
        </p>
        <p class="truncate text-sm font-semibold tabular-nums text-red-500 sm:text-lg dark:text-red-400">
          {{ formatMoney(total.expense, total.currency) }}
        </p>
      </div>
      <div>
        <p class="text-[10px] font-semibold uppercase tracking-wide text-dimmed">
          Net
        </p>
        <p
          class="truncate text-sm font-semibold tabular-nums sm:text-lg"
          :class="total.net < 0 ? 'text-red-500 dark:text-red-400' : 'text-highlighted'"
        >
          {{ formatSigned(total.net, total.currency) }}
        </p>
      </div>
    </div>
    <!-- Each account, opening → closing -->
    <div
      v-if="summary?.accounts.length"
      class="flex flex-wrap gap-1.5 px-4 py-2 sm:px-5"
    >
      <button
        v-for="row in summary.accounts"
        :key="`${row.account_id}-${row.currency}`"
        type="button"
        class="flex items-center gap-1.5 rounded-md bg-elevated/70 px-2 py-1 text-xs tabular-nums hover:bg-elevated"
        :title="`${row.name}: opened the month at ${formatMoney(row.opening, row.currency)}, closes at ${formatMoney(row.closing, row.currency)} — show only its lines`"
        @click="emit('account', row.account_id)"
      >
        <UIcon
          :name="accountIcon(row.kind)"
          class="size-3.5 text-muted"
        />
        <span class="text-default">{{ row.name }}</span>
        <span class="text-dimmed">{{ formatNumber(row.opening) }}</span>
        <UIcon
          name="i-lucide-arrow-right"
          class="size-3 text-dimmed"
        />
        <span
          class="font-semibold"
          :class="row.closing < 0 ? 'text-red-500 dark:text-red-400' : 'text-highlighted'"
        >{{ formatMoney(row.closing, row.currency) }}</span>
      </button>
    </div>
    <div
      v-if="toInvoice.length"
      class="flex items-center gap-2 px-4 py-2 text-xs text-warning sm:px-5"
    >
      <UIcon
        name="i-lucide-receipt-text"
        class="size-3.5 shrink-0"
      />
      <span>
        To invoice:
        {{ toInvoice.map(t => `${formatMoney(t.amount, t.currency)} (${t.count} ${t.count === 1 ? 'line' : 'lines'})`).join(' · ') }}
      </span>
    </div>
  </div>
</template>
